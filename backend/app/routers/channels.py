import asyncio
from datetime import datetime
import json
import logging
import os
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import PlainTextResponse
import httpx
from pydantic import BaseModel
from sqlmodel import Session, delete as sql_delete, select

from app.core.deps import get_current_user, send_telegram_message
from app.core.transcription import transcribe_telegram_voice
from app.database import engine, get_session
from app.ingestion.gateway import normalize_telegram_messages
from app.ingestion.whatsapp_gateway import (
    normalize_whatsapp_payload,
    send_whatsapp_message,
    verify_whatsapp_signature,
)
from app.models import (
    InboundMessage,
    Memory,
    Task,
    User,
    UserChannelConfig,
    UserPrivacyLog,
    UserTelegramChat,
)
from app.pipeline.runner import process_pipeline_message
from app.services.telegram_processing import process_telegram_message

logger = logging.getLogger("ai_twin.channels")

router = APIRouter(tags=["channels"])


class TelegramChatUpdate(BaseModel):
    muted: bool


async def _handle_my_chat_member(payload: dict, session: Session) -> dict | None:
    """
    Auto-register or mute a Telegram group the instant the user adds or removes
    the bot via Telegram's native 1-click group picker (?startgroup=true).
    """
    member_update = payload.get("my_chat_member")
    if not isinstance(member_update, dict):
        return None

    chat = member_update.get("chat") or {}
    actor = member_update.get("from") or {}
    new_member = member_update.get("new_chat_member") or {}

    chat_type = chat.get("type", "")
    chat_id_raw = chat.get("id")
    if chat_type not in ("group", "supergroup") or chat_id_raw is None:
        return {"status": "ignored"}

    chat_id_str = str(chat_id_raw)
    chat_title = chat.get("title") or None
    actor_id_str = str(actor.get("id", ""))
    new_status = new_member.get("status", "")

    user = session.exec(
        select(User).where(User.telegram_chat_id == actor_id_str)
    ).first()
    if not user:
        return {"status": "ignored_unlinked_actor"}

    existing = session.exec(
        select(UserTelegramChat).where(
            UserTelegramChat.user_id == user.username,
            UserTelegramChat.chat_id == chat_id_str,
        )
    ).first()

    if new_status in ("member", "administrator"):
        if existing:
            existing.muted = False
            if chat_title:
                existing.chat_title = chat_title
            existing.chat_type = chat_type
            session.add(existing)
        else:
            session.add(
                UserTelegramChat(
                    user_id=user.username,
                    chat_id=chat_id_str,
                    chat_title=chat_title,
                    chat_type=chat_type,
                    muted=False,
                )
            )
        session.commit()

        if user.telegram_chat_id:
            label = chat_title or f"Group {chat_id_str}"
            await send_telegram_message(
                int(user.telegram_chat_id),
                f"✅ Linked '{label}'. Extraction is now active — toggle it anytime in your TwinLabs dashboard.",
            )
        return {"status": "group_linked", "chat_id": chat_id_str}

    if new_status in ("left", "kicked") and existing:
        existing.muted = True
        session.add(existing)
        session.commit()
        return {"status": "group_muted", "chat_id": chat_id_str}

    return {"status": "ignored"}


async def handle_bot_command(
    text: str,
    chat_id: int,
    user: User | None,
    session: Session,
    chat_title: str = "",
    chat_type: str = "private",
) -> bool:
    """Returns True if it was a recognized Telegram bot command and was handled."""
    # Normalise "/cmd@BotName args" -> "/cmd args"
    if text.startswith("/") and "@" in text.split(" ", 1)[0]:
        head, _, rest = text.partition(" ")
        text = head.split("@", 1)[0] + (" " + rest if rest else "")

    if text.startswith("/start") and chat_type in ("group", "supergroup"):
        # Native group pairing is handled by the membership update.
        if text.split()[1:] == ["true"]:
            return True
        await send_telegram_message(
            chat_id,
            "👋 To connect: open me in a private chat and press Start from your dashboard link.\n"
            "Then send /link here in this group to link it to your account.",
        )
        return True

    if text.startswith("/start"):
        parts = text.split(" ", 1)
        token = parts[1].strip() if len(parts) > 1 else None

        if token:
            linked_user = session.exec(
                select(User).where(User.telegram_connect_token == token)
            ).first()
            if linked_user:
                token_age = datetime.utcnow() - (
                    linked_user.telegram_connect_token_at or datetime.utcnow()
                )
                if token_age.total_seconds() < 600:
                    previous_owners = session.exec(
                        select(User).where(
                            User.telegram_chat_id == str(chat_id),
                            User.username != linked_user.username,
                        )
                    ).all()
                    for prev in previous_owners:
                        prev.telegram_chat_id = None
                        session.add(prev)

                    linked_user.telegram_chat_id = str(chat_id)
                    linked_user.telegram_connect_token = None
                    linked_user.telegram_connect_token_at = None
                    session.add(linked_user)
                    session.commit()
                    await send_telegram_message(
                        chat_id,
                        f"✅ Connected to TwinLabs account '{linked_user.username}'! TwinLabs is now active.\n\n"
                        "Choose Select Groups in TwinLabs and add me to a group. Use /link only if the group does not appear.\n\n"
                        "Commands:\n"
                        "/status — see your data\n"
                        "/pause — stop processing\n"
                        "/resume — restart processing\n"
                        "/delete — wipe all server data",
                    )
                else:
                    await send_telegram_message(
                        chat_id,
                        "⚠️ This link expired. Go back to your dashboard and generate a new one.",
                    )
            else:
                await send_telegram_message(
                    chat_id,
                    "⚠️ Invalid link. Please generate a fresh one from your dashboard.",
                )
        else:
            await send_telegram_message(
                chat_id,
                "👋 Hi! I'm your TwinLabs bot.\n"
                "Connect me from your TwinLabs dashboard to get started.",
            )
        return True

    if not user:
        return False

    if text.startswith("/link") and chat_type in ("group", "supergroup"):
        existing = session.exec(
            select(UserTelegramChat).where(
                UserTelegramChat.user_id == user.username,
                UserTelegramChat.chat_id == str(chat_id),
            )
        ).first()
        if not existing:
            session.add(
                UserTelegramChat(
                    user_id=user.username,
                    chat_id=str(chat_id),
                    chat_title=chat_title or None,
                    chat_type=chat_type,
                )
            )
            session.commit()
        await send_telegram_message(
            chat_id,
            f"✅ Linked group '{chat_title or chat_id}' to {user.display_name or user.username}'s TwinLabs account.",
        )
        return True

    if text in ("/delete", "/deleteall"):
        session.exec(sql_delete(Task).where(Task.user_id == user.username))
        session.exec(sql_delete(Memory).where(Memory.user_id == user.username))
        messages = session.exec(
            select(InboundMessage).where(InboundMessage.user_id == user.username)
        ).all()
        for msg in messages:
            msg.raw_payload = "[deleted by user]"
            msg.raw_payload_purged = True
            msg.purged_at = datetime.utcnow()
            session.add(msg)
        session.add(UserPrivacyLog(user_id=user.username, action="delete_all"))
        session.commit()
        await send_telegram_message(
            chat_id,
            "✓ Done. All your tasks, memories, and message data have been permanently deleted.",
        )
        return True

    if text == "/pause":
        user.bot_paused = True
        session.add(user)
        session.add(UserPrivacyLog(user_id=user.username, action="pause"))
        session.commit()
        await send_telegram_message(
            chat_id,
            "⏸ Paused. Send /resume whenever you want me back.",
        )
        return True

    if text == "/resume":
        user.bot_paused = False
        session.add(user)
        session.add(UserPrivacyLog(user_id=user.username, action="resume"))
        session.commit()
        await send_telegram_message(
            chat_id,
            "▶ Resumed. I'm back to extracting tasks and memories.",
        )
        return True

    if text == "/status":
        task_count = len(session.exec(select(Task).where(Task.user_id == user.username)).all())
        memory_count = len(session.exec(select(Memory).where(Memory.user_id == user.username)).all())
        await send_telegram_message(
            chat_id,
            f"📊 Your TwinLabs data:\n"
            f"• Tasks: {task_count}\n"
            f"• Memories: {memory_count}\n"
            f"• Bot: {'⏸ Paused' if user.bot_paused else '▶ Active'}\n\n"
            f"Commands:\n"
            f"/pause — stop processing\n"
            f"/resume — restart processing\n"
            f"/delete — wipe all your data\n"
            f"/status — this message",
        )
        return True

    return False


async def process_telegram_update(payload: dict, session: Session) -> dict:
    """Unified handler for both Telegram webhook POSTs and local polling updates."""
    member_result = await _handle_my_chat_member(payload, session)
    if member_result is not None:
        return member_result

    # Support Telegram Business Bot updates (Premium) via the same extraction pipeline
    if "business_message" in payload and "message" not in payload:
        payload = {**payload, "message": payload["business_message"]}

    normalized_list = normalize_telegram_messages(payload)
    if not normalized_list:
        return {"status": "ignored"}

    processed_count = 0
    for normalized in normalized_list:
        user = (
            None
            if normalized.user_id == "__unlinked__"
            else session.exec(select(User).where(User.username == normalized.user_id)).first()
        )

        if normalized.text and normalized.text.strip().startswith("/") and normalized.external_chat_id:
            handled = await handle_bot_command(
                text=normalized.text.strip(),
                chat_id=int(normalized.external_chat_id),
                user=user,
                session=session,
                chat_title=(normalized.metadata or {}).get("chat_title", ""),
                chat_type=(normalized.metadata or {}).get("chat_type", "private"),
            )
            if handled:
                return {"status": "command_handled"}

        if not user:
            continue

        config = session.exec(
            select(UserChannelConfig).where(
                UserChannelConfig.user_id == normalized.user_id,
                UserChannelConfig.channel == "telegram",
            )
        ).first()
        if config and not config.auto_reply_enabled:
            continue
        if user.bot_paused:
            continue

        metadata = normalized.metadata or {}
        voice_file_id = metadata.get("voice_file_id")
        if voice_file_id and not normalized.text:
            transcript = await transcribe_telegram_voice(voice_file_id)
            if not transcript:
                continue
            normalized.text = f"[Voice Note] {transcript}"

        process_pipeline_message(normalized, session)

        is_group = metadata.get("is_group", False)
        is_mention = metadata.get("is_mention", False)
        sender_name = metadata.get("sender_name", "Friend")
        chat_title = metadata.get("chat_title", "")

        silent = is_group and not is_mention
        draft_mode = bool(config.draft_mode_enabled) if config else True

        response_text = await process_telegram_message(
            session=session,
            user_id=normalized.user_id,
            text=normalized.text,
            external_message_id=normalized.external_message_id,
            source="telegram",
            silent=silent,
            sender_name=sender_name,
            chat_title=chat_title,
            draft_mode=draft_mode,
            external_chat_id=normalized.external_chat_id,
        )

        if not silent and not draft_mode and response_text and normalized.external_chat_id:
            await send_telegram_message(int(normalized.external_chat_id), response_text)
        processed_count += 1

    return {"status": "processed", "users": processed_count}


async def telegram_polling_loop():
    """Full-featured local polling loop (no ngrok required in development)."""
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not bot_token:
        logger.warning("Telegram polling disabled: missing TELEGRAM_BOT_TOKEN")
        return

    api_url = f"https://api.telegram.org/bot{bot_token}"
    offset = 0
    try:
        async with httpx.AsyncClient() as client:
            await client.post(
                f"{api_url}/deleteWebhook",
                json={"drop_pending_updates": False},
                timeout=15.0,
            )
    except Exception as exc:
        logger.warning("Could not clear existing Telegram webhook before polling: %s", exc)

    logger.info("Telegram polling started (listening for messages + my_chat_member)")
    allowed_updates = json.dumps(["message", "my_chat_member"])

    while True:
        try:
            async with httpx.AsyncClient(timeout=40.0) as client:
                resp = await client.get(
                    f"{api_url}/getUpdates",
                    params={
                        "offset": offset,
                        "timeout": 25,
                        "allowed_updates": allowed_updates,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    for update in data.get("result", []):
                        offset = update["update_id"] + 1
                        with Session(engine) as poll_session:
                            try:
                                await process_telegram_update(update, poll_session)
                            except Exception as exc:
                                logger.exception("Telegram polling update failed: %s", exc)
                elif resp.status_code == 401:
                    logger.error("Telegram token invalid. Polling stopped")
                    break
        except Exception as exc:
            logger.warning("Telegram polling error: %s", exc)

        await asyncio.sleep(1.5)


@router.get("/me/telegram/chats")
def get_telegram_chats(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    return session.exec(
        select(UserTelegramChat)
        .where(UserTelegramChat.user_id == current_user.username)
        .order_by(UserTelegramChat.created_at.desc())
    ).all()


@router.patch("/me/telegram/chats/{chat_record_id}")
def update_telegram_chat(
    chat_record_id: int,
    payload: TelegramChatUpdate,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    record = session.exec(
        select(UserTelegramChat).where(
            UserTelegramChat.id == chat_record_id,
            UserTelegramChat.user_id == current_user.username,
        )
    ).first()
    if not record:
        raise HTTPException(status_code=404, detail="Telegram chat not found")
    record.muted = payload.muted
    session.add(record)
    session.commit()
    session.refresh(record)
    return record


@router.get("/me/telegram/overview")
def get_me_telegram_overview(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    user_key = current_user.username
    return {
        "messages": session.exec(
            select(InboundMessage)
            .where(InboundMessage.user_id == user_key, InboundMessage.source == "telegram")
            .order_by(InboundMessage.created_at.desc())
            .limit(30)
        ).all(),
        "tasks": session.exec(
            select(Task)
            .where(Task.user_id == user_key, Task.source == "telegram")
            .order_by(Task.created_at.desc())
            .limit(30)
        ).all(),
        "memories": session.exec(
            select(Memory)
            .where(Memory.user_id == user_key, Memory.source == "telegram")
            .order_by(Memory.created_at.desc())
            .limit(30)
        ).all(),
    }


@router.get("/me/telegram/connect-link")
def get_telegram_connect_link(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    bot_username = (os.getenv("TELEGRAM_BOT_USERNAME") or "").strip().lstrip("@")
    if not bot_username:
        raise HTTPException(
            status_code=503,
            detail="TELEGRAM_BOT_USERNAME is not configured on the server",
        )

    token = secrets.token_urlsafe(16)
    current_user.telegram_connect_token = token
    current_user.telegram_connect_token_at = datetime.utcnow()
    session.add(current_user)
    session.commit()

    return {
        "link": f"https://t.me/{bot_username}?start={token}",
        "group_picker_link": f"https://t.me/{bot_username}?startgroup=true",
        "bot_username": bot_username,
        "expires_in": "10 minutes",
    }


@router.post("/webhook/telegram")
async def telegram_webhook(
    request: Request,
    session: Session = Depends(get_session),
):
    expected_secret = os.getenv("TELEGRAM_WEBHOOK_SECRET")
    received_secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token")
    if not expected_secret or received_secret != expected_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid webhook secret",
        )

    try:
        payload = await request.json()
    except Exception as exc:
        logger.warning("Invalid Telegram webhook payload: %s", exc)
        return {"status": "ignored"}

    try:
        return await process_telegram_update(payload, session)
    except Exception as exc:
        logger.exception("Telegram webhook processing failed: %s", exc)
        raise HTTPException(status_code=500, detail="Telegram processing failed") from exc


@router.get("/webhook/whatsapp")
def verify_whatsapp_webhook(request: Request):
    mode = request.query_params.get("hub.mode")
    token = request.query_params.get("hub.verify_token")
    challenge = request.query_params.get("hub.challenge")
    expected_token = os.getenv("WHATSAPP_VERIFY_TOKEN")
    if mode == "subscribe" and expected_token and token == expected_token and challenge:
        return PlainTextResponse(content=challenge)
    raise HTTPException(status_code=403, detail="WhatsApp webhook verification failed")


@router.post("/webhook/whatsapp")
async def whatsapp_webhook(
    request: Request,
    session: Session = Depends(get_session),
):
    raw_body = await request.body()
    sig = request.headers.get("X-Hub-Signature-256")
    if not verify_whatsapp_signature(raw_body, sig):
        raise HTTPException(status_code=401, detail="Invalid WhatsApp webhook signature")

    try:
        payload = await request.json()
    except Exception:
        return {"status": "ignored"}

    normalized_list = await normalize_whatsapp_payload(payload)
    if not normalized_list:
        return {"status": "ignored"}

    processed_count = 0
    for normalized in normalized_list:
        user = session.exec(select(User).where(User.username == normalized.user_id)).first()
        if not user or user.bot_paused:
            continue

        config = session.exec(
            select(UserChannelConfig).where(
                UserChannelConfig.user_id == normalized.user_id,
                UserChannelConfig.channel == "whatsapp",
            )
        ).first()

        if config and not config.auto_reply_enabled:
            process_pipeline_message(normalized, session)
            await process_telegram_message(
                session=session,
                user_id=normalized.user_id,
                text=normalized.text,
                external_message_id=normalized.external_message_id,
                source="whatsapp",
                silent=True,
                sender_name=(normalized.metadata or {}).get("sender_name", "Contact"),
                chat_title="WhatsApp",
            )
            processed_count += 1
            continue

        process_pipeline_message(normalized, session)
        draft_mode = bool(config.draft_mode_enabled) if config else True
        response_text = await process_telegram_message(
            session=session,
            user_id=normalized.user_id,
            text=normalized.text,
            external_message_id=normalized.external_message_id,
            source="whatsapp",
            silent=False,
            sender_name=(normalized.metadata or {}).get("sender_name", "Contact"),
            chat_title="WhatsApp",
            draft_mode=draft_mode,
            external_chat_id=normalized.external_chat_id,
        )
        if not draft_mode and response_text and normalized.external_chat_id:
            await send_whatsapp_message(normalized.external_chat_id, response_text)
        processed_count += 1

    return {"status": "processed", "messages": processed_count}
