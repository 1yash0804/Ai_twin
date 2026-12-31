import asyncio
from datetime import datetime
import logging
import os

from sqlmodel import Session, select
from telethon import TelegramClient, events
from telethon.errors import SessionPasswordNeededError
from telethon.sessions import StringSession

from app.core.session_crypto import decrypt_secret_blob, encrypt_secret_blob
from app.database import engine
from app.models import UserMonitoredChat, UserPersonalConnector
from app.services.telegram_processing import process_telegram_message

logger = logging.getLogger("ai_twin.telethon")

PROVIDER = "telegram_mtproto"


def _resolve_api_creds(api_id: int | None = None, api_hash: str | None = None) -> tuple[int, str]:
    raw_id = api_id if api_id else os.getenv("TELEGRAM_API_ID")
    raw_hash = (api_hash or os.getenv("TELEGRAM_API_HASH") or "").strip()
    if not raw_id or not raw_hash:
        raise ValueError(
            "Telegram API ID and API Hash are required. Get them free at https://my.telegram.org "
            "or set TELEGRAM_API_ID / TELEGRAM_API_HASH in backend/.env."
        )
    return int(raw_id), raw_hash


def _upsert_connector(
    session: Session,
    user_id: str,
    status: str,
    account_label: str | None = None,
    encrypted_session: str | None = None,
    clear_session: bool = False,
) -> UserPersonalConnector:
    row = session.exec(
        select(UserPersonalConnector).where(
            UserPersonalConnector.user_id == user_id,
            UserPersonalConnector.provider == PROVIDER,
        )
    ).first()
    if not row:
        row = UserPersonalConnector(user_id=user_id, provider=PROVIDER, status=status)
    row.status = status
    if account_label is not None:
        row.account_label = account_label
    if clear_session:
        row.encrypted_session = None
    elif encrypted_session is not None:
        row.encrypted_session = encrypted_session
    row.updated_at = datetime.utcnow()
    session.add(row)
    session.commit()
    session.refresh(row)
    return row


class TelethonManager:
    """Manages encrypted per-user Telegram MTProto sessions for personal 1-on-1 DMs & groups."""

    def __init__(self):
        self._clients: dict[str, TelegramClient] = {}
        self._pending_qr: dict[str, dict] = {}
        self._pending_phone: dict[str, dict] = {}
        self._runtime_creds: dict[str, tuple[int, str]] = {}

    def is_configured(self, user_id: str | None = None) -> bool:
        if os.getenv("TELEGRAM_API_ID") and os.getenv("TELEGRAM_API_HASH"):
            return True
        if user_id and user_id in self._runtime_creds:
            return True
        return False

    def _get_creds(self, user_id: str, api_id: int | None = None, api_hash: str | None = None) -> tuple[int, str]:
        if api_id and api_hash:
            creds = (int(api_id), api_hash.strip())
            self._runtime_creds[user_id] = creds
            return creds
        if user_id in self._runtime_creds:
            return self._runtime_creds[user_id]
        return _resolve_api_creds(api_id, api_hash)

    def _attach_listener(self, user_id: str, client: TelegramClient) -> None:
        @client.on(events.NewMessage)
        async def _on_new_message(event):
            try:
                text = (event.raw_text or "").strip()
                if not text:
                    return
                chat_id = str(event.chat_id)
                with Session(engine) as session:
                    monitored = session.exec(
                        select(UserMonitoredChat).where(
                            UserMonitoredChat.user_id == user_id,
                            UserMonitoredChat.provider == PROVIDER,
                            UserMonitoredChat.chat_id == chat_id,
                        )
                    ).first()
                    if not monitored or not monitored.enabled:
                        return
                    monitored.last_message_at = datetime.utcnow()
                    session.add(monitored)
                    session.commit()
                    chat_title = monitored.chat_title or ""

                    sender = await event.get_sender()
                    if event.out:
                        sender_name = "You"
                    else:
                        first = getattr(sender, "first_name", "") or ""
                        last = getattr(sender, "last_name", "") or ""
                        sender_name = (
                            f"{first} {last}".strip()
                            or getattr(sender, "username", None)
                            or getattr(sender, "title", None)
                            or "Contact"
                        )

                    await process_telegram_message(
                        session=session,
                        user_id=user_id,
                        text=text,
                        external_message_id=f"mtproto:{chat_id}:{event.id}",
                        source="telegram",
                        silent=True,
                        sender_name=sender_name,
                        chat_title=chat_title,
                        draft_mode=True,
                        external_chat_id=chat_id,
                    )
            except Exception as exc:
                logger.warning("Telethon listener error for %s: %s", user_id, exc)

    async def _finalize_connection(self, user_id: str, client: TelegramClient) -> str:
        me = await client.get_me()
        label = (
            f"{getattr(me, 'first_name', '') or ''} {getattr(me, 'last_name', '') or ''}".strip()
            or getattr(me, "username", None)
            or getattr(me, "phone", None)
            or "Telegram Account"
        )
        if getattr(me, "username", None):
            label = f"{label} (@{me.username})"

        session_str = client.session.save()
        encrypted = encrypt_secret_blob(session_str)
        with Session(engine) as session:
            _upsert_connector(
                session,
                user_id=user_id,
                status="connected",
                account_label=label,
                encrypted_session=encrypted,
            )

        old = self._clients.get(user_id)
        if old and old is not client:
            await old.disconnect()
        self._clients[user_id] = client
        self._attach_listener(user_id, client)
        try:
            await self.sync_dialogs(user_id)
        except Exception:
            logger.warning("Telegram linked but chat sync needs retry for %s", user_id)
        return label

    async def _cancel_pending(self, user_id: str) -> None:
        prev = self._pending_qr.pop(user_id, None)
        if prev:
            task = prev.get("task")
            if task and not task.done():
                task.cancel()
            prev_client = prev.get("client")
            if prev_client:
                try:
                    await prev_client.disconnect()
                except Exception:
                    pass

        phone = self._pending_phone.pop(user_id, None)
        if phone:
            await phone["client"].disconnect()

    async def start_qr_login(
        self,
        user_id: str,
        api_id: int | None = None,
        api_hash: str | None = None,
    ) -> dict:
        resolved_id, resolved_hash = self._get_creds(user_id, api_id, api_hash)

        await self._cancel_pending(user_id)
        client = TelegramClient(StringSession(), resolved_id, resolved_hash)
        await client.connect()
        qr_login = await client.qr_login()

        state = {
            "client": client,
            "qr_login": qr_login,
            "status": "qr_pending",
            "qr_url": qr_login.url,
            "account_label": None,
            "error": None,
            "task": None,
        }
        self._pending_qr[user_id] = state

        with Session(engine) as session:
            _upsert_connector(session, user_id=user_id, status="qr_pending")

        async def _watch_qr():
            try:
                # Telethon derives the timeout from the actual token expiration.
                for attempt in range(4):
                    try:
                        await qr_login.wait()
                        break
                    except asyncio.TimeoutError:
                        if attempt == 3:
                            raise
                        await qr_login.recreate()
                        state["qr_url"] = qr_login.url
                label = await self._finalize_connection(user_id, client)
                state["status"] = "connected"
                state["qr_url"] = None
                state["account_label"] = label
                self._pending_qr.pop(user_id, None)
            except SessionPasswordNeededError:
                state["status"] = "2fa_required"
                state["qr_url"] = None
                with Session(engine) as session:
                    _upsert_connector(session, user_id=user_id, status="2fa_required")
            except asyncio.CancelledError:
                pass
            except Exception as exc:
                state["status"] = "error"
                state["qr_url"] = None
                state["error"] = ("QR expired. Generate a new code to continue."
                                  if isinstance(exc, asyncio.TimeoutError)
                                  else "Telegram could not finish linking. Try again or use phone login.")
                if self._clients.get(user_id) is not client:
                    await client.disconnect()
                with Session(engine) as session:
                    _upsert_connector(session, user_id=user_id, status="error")

        state["task"] = asyncio.create_task(_watch_qr())
        return {
            "status": state["status"],
            "qr_url": state["qr_url"],
            "account_label": None,
            "error": None,
        }

    def get_qr_status(self, user_id: str) -> dict:
        status = self.get_status(user_id)
        status.pop("configured")
        return status

    async def submit_2fa_password(self, user_id: str, password: str) -> dict:
        pending = self._pending_qr.get(user_id) or self._pending_phone.get(user_id)
        if not pending or not pending.get("client"):
            raise ValueError("No pending 2FA login found. Please restart Telegram login.")
        client: TelegramClient = pending["client"]
        await client.sign_in(password=password)
        label = await self._finalize_connection(user_id, client)
        pending["status"] = "connected"
        pending["account_label"] = label
        self._pending_qr.pop(user_id, None)
        self._pending_phone.pop(user_id, None)
        return {"status": "connected", "account_label": label}

    async def start_phone_login(
        self,
        user_id: str,
        phone: str,
        api_id: int | None = None,
        api_hash: str | None = None,
    ) -> dict:
        resolved_id, resolved_hash = self._get_creds(user_id, api_id, api_hash)
        await self._cancel_pending(user_id)
        client = TelegramClient(StringSession(), resolved_id, resolved_hash)
        await client.connect()
        sent = await client.send_code_request(phone.strip())
        self._pending_phone[user_id] = {
            "client": client,
            "phone": phone.strip(),
            "phone_code_hash": sent.phone_code_hash,
            "status": "code_sent",
        }
        return {"status": "code_sent"}

    async def verify_phone_login(
        self,
        user_id: str,
        code: str,
        password: str | None = None,
    ) -> dict:
        pending = self._pending_phone.get(user_id)
        if not pending:
            raise ValueError("No pending phone verification found. Request a code first.")
        client: TelegramClient = pending["client"]
        try:
            await client.sign_in(
                phone=pending["phone"],
                code=code.strip(),
                phone_code_hash=pending["phone_code_hash"],
            )
        except SessionPasswordNeededError:
            if not password:
                pending["status"] = "2fa_required"
                with Session(engine) as session:
                    _upsert_connector(session, user_id=user_id, status="2fa_required")
                return {"status": "2fa_required", "account_label": None}
            await client.sign_in(password=password)

        label = await self._finalize_connection(user_id, client)
        self._pending_phone.pop(user_id, None)
        return {"status": "connected", "account_label": label}

    async def sync_dialogs(self, user_id: str, limit: int = 60) -> list[dict]:
        client = self._clients.get(user_id)
        if not client or not client.is_connected():
            raise ValueError("Telegram personal session is not connected.")

        dialogs = await client.get_dialogs(limit=limit)
        synced: list[dict] = []
        with Session(engine) as session:
            for d in dialogs:
                chat_id = str(d.id)
                title = (d.name or "").strip() or chat_id
                if d.is_user:
                    chat_type = "private"
                elif d.is_group:
                    chat_type = "group"
                elif d.is_channel:
                    chat_type = "channel"
                else:
                    chat_type = "private"

                existing = session.exec(
                    select(UserMonitoredChat).where(
                        UserMonitoredChat.user_id == user_id,
                        UserMonitoredChat.provider == PROVIDER,
                        UserMonitoredChat.chat_id == chat_id,
                    )
                ).first()
                if existing:
                    existing.chat_title = title
                    existing.chat_type = chat_type
                    existing.updated_at = datetime.utcnow()
                    session.add(existing)
                    synced.append(existing.model_dump(mode="json"))
                else:
                    row = UserMonitoredChat(
                        user_id=user_id,
                        provider=PROVIDER,
                        chat_id=chat_id,
                        chat_title=title,
                        chat_type=chat_type,
                        enabled=False,
                    )
                    session.add(row)
                    session.commit()
                    session.refresh(row)
                    synced.append(row.model_dump(mode="json"))
            session.commit()
        return synced

    async def disconnect(self, user_id: str) -> None:
        pending = self._pending_qr.pop(user_id, None)
        if pending:
            t = pending.get("task")
            if t and not t.done():
                t.cancel()
            c = pending.get("client")
            if c:
                try:
                    await c.disconnect()
                except Exception:
                    pass
        phone_pending = self._pending_phone.pop(user_id, None)
        if phone_pending and phone_pending.get("client"):
            try:
                await phone_pending["client"].disconnect()
            except Exception:
                pass
        client = self._clients.pop(user_id, None)
        if client:
            try:
                await client.log_out()
            except Exception:
                try:
                    await client.disconnect()
                except Exception:
                    pass
        with Session(engine) as session:
            _upsert_connector(
                session,
                user_id=user_id,
                status="disconnected",
                account_label=None,
                clear_session=True,
            )

    def get_status(self, user_id: str) -> dict:
        pending = self._pending_qr.get(user_id)
        with Session(engine) as session:
            row = session.exec(
                select(UserPersonalConnector).where(
                    UserPersonalConnector.user_id == user_id,
                    UserPersonalConnector.provider == PROVIDER,
                )
            ).first()
            live = user_id in self._clients and self._clients[user_id].is_connected()
            phone = self._pending_phone.get(user_id)
            if live:
                status = "connected"
            elif pending:
                status = pending["status"]
            elif phone and phone["status"] == "2fa_required":
                status = "2fa_required"
            elif user_id in self._clients:
                status = "reconnecting"
            else:
                # A database record alone cannot receive new messages.
                status = "disconnected"
            return {
                "configured": self.is_configured(user_id),
                "status": status,
                "account_label": row.account_label if row else None,
                "qr_url": pending["qr_url"] if pending else None,
                "error": pending["error"] if pending else None,
            }

    async def restore_all_sessions(self) -> None:
        if not (os.getenv("TELEGRAM_API_ID") and os.getenv("TELEGRAM_API_HASH")):
            return
        api_id = int(os.getenv("TELEGRAM_API_ID", "0"))
        api_hash = os.getenv("TELEGRAM_API_HASH", "")
        with Session(engine) as session:
            rows = session.exec(
                select(UserPersonalConnector).where(
                    UserPersonalConnector.provider == PROVIDER,
                    UserPersonalConnector.status == "connected",
                    UserPersonalConnector.encrypted_session.is_not(None),
                )
            ).all()
        for row in rows:
            if not row.encrypted_session:
                continue
            try:
                session_str = decrypt_secret_blob(row.encrypted_session)
                client = TelegramClient(StringSession(session_str), api_id, api_hash)
                await client.connect()
                if await client.is_user_authorized():
                    self._clients[row.user_id] = client
                    self._attach_listener(row.user_id, client)
                    logger.info("Restored Telethon session for %s", row.user_id)
                else:
                    await client.disconnect()
                    with Session(engine) as session:
                        _upsert_connector(session, row.user_id, status="disconnected", clear_session=True)
            except Exception as exc:
                logger.warning("Failed to restore Telethon session for %s: %s", row.user_id, exc)

    async def shutdown_all(self) -> None:
        for client in list(self._clients.values()):
            try:
                await client.disconnect()
            except Exception:
                pass
        self._clients.clear()


telethon_manager = TelethonManager()
