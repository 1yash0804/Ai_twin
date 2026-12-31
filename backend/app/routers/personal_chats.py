from datetime import datetime
import hmac
import logging
import os

from fastapi import APIRouter, Depends, Header, HTTPException, Query
import httpx
from pydantic import BaseModel
from sqlmodel import Session, select

from app.core.deps import get_current_user
from app.database import get_session
from app.ingestion.whatsapp_gateway import normalize_phone
from app.models import User, UserMonitoredChat
from app.services.telegram_processing import process_telegram_message
from app.services.telethon_manager import telethon_manager

router = APIRouter(tags=["personal_chats"])
logger = logging.getLogger("ai_twin.personal_chats")

WHATSAPP_PROVIDER = "whatsapp_bridge"
TELEGRAM_PROVIDER = "telegram_mtproto"


def _bridge_url() -> str:
    return os.getenv("WHATSAPP_BRIDGE_URL", "http://127.0.0.1:8010").rstrip("/")


def _bridge_secret() -> str:
    return os.getenv("WHATSAPP_BRIDGE_SECRET") or os.getenv("SECRET_KEY", "")


def _verify_bridge_secret(provided: str | None) -> None:
    expected = _bridge_secret()
    if not expected:
        raise HTTPException(status_code=503, detail="Bridge secret not configured")
    if not provided or not hmac.compare_digest(expected, provided):
        raise HTTPException(status_code=403, detail="Invalid bridge secret")


def _upsert_monitored_chat(
    session: Session,
    user_id: str,
    provider: str,
    chat_id: str,
    chat_title: str | None,
    chat_type: str,
) -> UserMonitoredChat:
    existing = session.exec(
        select(UserMonitoredChat).where(
            UserMonitoredChat.user_id == user_id,
            UserMonitoredChat.provider == provider,
            UserMonitoredChat.chat_id == chat_id,
        )
    ).first()
    if existing:
        if chat_title:
            existing.chat_title = chat_title
        existing.chat_type = chat_type or existing.chat_type
        existing.updated_at = datetime.utcnow()
        session.add(existing)
        return existing

    row = UserMonitoredChat(
        user_id=user_id,
        provider=provider,
        chat_id=chat_id,
        chat_title=chat_title or chat_id,
        chat_type=chat_type or "private",
        enabled=False,  # Strict opt-in!
    )
    session.add(row)
    return row


class ChatTogglePayload(BaseModel):
    enabled: bool


class ManualChatCreatePayload(BaseModel):
    provider: str = WHATSAPP_PROVIDER
    phone: str
    chat_title: str | None = None


class TelegramQrStartPayload(BaseModel):
    api_id: int | None = None
    api_hash: str | None = None


class Telegram2faPayload(BaseModel):
    password: str


class TelegramPhoneStartPayload(BaseModel):
    phone: str
    api_id: int | None = None
    api_hash: str | None = None


class TelegramPhoneVerifyPayload(BaseModel):
    code: str
    password: str | None = None


class BridgeChatItem(BaseModel):
    chat_id: str
    chat_title: str | None = None
    chat_type: str = "private"


class BridgeChatsSyncPayload(BaseModel):
    user_id: str
    chats: list[BridgeChatItem]


class BridgeMessagePayload(BaseModel):
    user_id: str
    chat_id: str
    chat_title: str | None = None
    chat_type: str = "private"
    sender_name: str = "Contact"
    text: str
    message_id: str


# ─── Unified Personal Chat Allowlist ──────────────────────────────────────────

@router.get("/me/personal/chats")
def list_monitored_chats(
    provider: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    stmt = select(UserMonitoredChat).where(UserMonitoredChat.user_id == current_user.username)
    if provider:
        stmt = stmt.where(UserMonitoredChat.provider == provider)
    rows = session.exec(
        stmt.order_by(UserMonitoredChat.enabled.desc(), UserMonitoredChat.updated_at.desc())
    ).all()
    return rows


@router.patch("/me/personal/chats/{chat_record_id}")
def toggle_monitored_chat(
    chat_record_id: int,
    payload: ChatTogglePayload,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    row = session.exec(
        select(UserMonitoredChat).where(
            UserMonitoredChat.id == chat_record_id,
            UserMonitoredChat.user_id == current_user.username,
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Chat record not found")
    row.enabled = payload.enabled
    row.updated_at = datetime.utcnow()
    session.add(row)
    session.commit()
    session.refresh(row)
    return row


@router.post("/me/personal/chats/manual")
def add_manual_personal_chat(
    payload: ManualChatCreatePayload,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    digits = normalize_phone(payload.phone)
    if len(digits) < 7:
        raise HTTPException(status_code=400, detail="Enter a valid phone number with country code.")
    chat_id = f"{digits}@s.whatsapp.net"
    title = (payload.chat_title or "").strip() or f"+{digits}"
    row = _upsert_monitored_chat(
        session=session,
        user_id=current_user.username,
        provider=payload.provider,
        chat_id=chat_id,
        chat_title=title,
        chat_type="private",
    )
    row.enabled = True
    row.updated_at = datetime.utcnow()
    session.add(row)
    session.commit()
    session.refresh(row)
    return row


# ─── Telegram Personal Chats (Telethon MTProto) ───────────────────────────────

@router.get("/me/personal/telegram/status")
def get_personal_telegram_status(current_user: User = Depends(get_current_user)):
    return telethon_manager.get_status(current_user.username)


@router.post("/me/personal/telegram/qr/start")
async def start_personal_telegram_qr(
    payload: TelegramQrStartPayload,
    current_user: User = Depends(get_current_user),
):
    try:
        return await telethon_manager.start_qr_login(
            current_user.username,
            api_id=payload.api_id,
            api_hash=payload.api_hash,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        logger.exception("Telethon QR start failed")
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/me/personal/telegram/qr/status")
def poll_personal_telegram_qr(current_user: User = Depends(get_current_user)):
    return telethon_manager.get_qr_status(current_user.username)


@router.post("/me/personal/telegram/2fa")
async def submit_personal_telegram_2fa(
    payload: Telegram2faPayload,
    current_user: User = Depends(get_current_user),
):
    try:
        return await telethon_manager.submit_2fa_password(current_user.username, payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"2FA verification failed: {exc}")


@router.post("/me/personal/telegram/phone/start")
async def start_personal_telegram_phone(
    payload: TelegramPhoneStartPayload,
    current_user: User = Depends(get_current_user),
):
    try:
        return await telethon_manager.start_phone_login(
            current_user.username,
            phone=payload.phone,
            api_id=payload.api_id,
            api_hash=payload.api_hash,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not send OTP: {exc}")


@router.post("/me/personal/telegram/phone/verify")
async def verify_personal_telegram_phone(
    payload: TelegramPhoneVerifyPayload,
    current_user: User = Depends(get_current_user),
):
    try:
        return await telethon_manager.verify_phone_login(
            current_user.username,
            code=payload.code,
            password=payload.password,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Verification failed: {exc}")


@router.post("/me/personal/telegram/sync-chats")
async def sync_personal_telegram_chats(current_user: User = Depends(get_current_user)):
    try:
        chats = await telethon_manager.sync_dialogs(current_user.username)
        return {"synced": len(chats), "chats": chats}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/me/personal/telegram/disconnect")
async def disconnect_personal_telegram(current_user: User = Depends(get_current_user)):
    await telethon_manager.disconnect(current_user.username)
    return {"status": "disconnected"}


# ─── WhatsApp Personal Chats (Local Baileys Linked-Device Bridge) ─────────────

@router.get("/me/personal/whatsapp/status")
async def get_personal_whatsapp_status(current_user: User = Depends(get_current_user)):
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(5.0, connect=2.0)) as client:
            resp = await client.get(
                f"{_bridge_url()}/status",
                params={"user_id": current_user.username},
                headers={"X-Bridge-Secret": _bridge_secret()},
            )
            if resp.status_code != 200:
                return {"bridge_online": False, "status": "bridge_error", "error": resp.text}
            return resp.json()
    except Exception:
        return {
            "bridge_online": False,
            "status": "bridge_offline",
            "qr": None,
            "account_label": None,
            "discovered_chats": 0,
            "error": "Start whatsapp_bridge (node index.mjs) on port 8010 to link WhatsApp.",
        }


@router.post("/me/personal/whatsapp/connect")
async def connect_personal_whatsapp(current_user: User = Depends(get_current_user)):
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=3.0)) as client:
            resp = await client.post(
                f"{_bridge_url()}/connect",
                json={"user_id": current_user.username},
                headers={"X-Bridge-Secret": _bridge_secret()},
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"WhatsApp bridge unavailable at {_bridge_url()}: {exc}",
        )


@router.post("/me/personal/whatsapp/sync-chats")
async def sync_personal_whatsapp_chats(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=3.0)) as client:
            resp = await client.post(
                f"{_bridge_url()}/sync-chats",
                json={"user_id": current_user.username},
                headers={"X-Bridge-Secret": _bridge_secret()},
            )
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"WhatsApp bridge unavailable: {exc}",
        )

    for c in data.get("chats", []):
        _upsert_monitored_chat(
            session=session,
            user_id=current_user.username,
            provider=WHATSAPP_PROVIDER,
            chat_id=c["chat_id"],
            chat_title=c.get("chat_title"),
            chat_type=c.get("chat_type", "private"),
        )
    session.commit()
    rows = session.exec(
        select(UserMonitoredChat).where(
            UserMonitoredChat.user_id == current_user.username,
            UserMonitoredChat.provider == WHATSAPP_PROVIDER,
        )
    ).all()
    return {"synced": len(rows), "chats": rows}


@router.post("/me/personal/whatsapp/disconnect")
async def disconnect_personal_whatsapp(current_user: User = Depends(get_current_user)):
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=3.0)) as client:
            resp = await client.post(
                f"{_bridge_url()}/disconnect",
                json={"user_id": current_user.username},
                headers={"X-Bridge-Secret": _bridge_secret()},
            )
            resp.raise_for_status()
            return resp.json()
    except Exception:
        return {"status": "disconnected"}


# ─── Internal Bridge -> Backend Webhooks ──────────────────────────────────────

@router.post("/internal/whatsapp-bridge/chats")
def ingest_bridge_chats(
    payload: BridgeChatsSyncPayload,
    x_bridge_secret: str | None = Header(default=None, alias="X-Bridge-Secret"),
    session: Session = Depends(get_session),
):
    _verify_bridge_secret(x_bridge_secret)
    for item in payload.chats:
        _upsert_monitored_chat(
            session=session,
            user_id=payload.user_id,
            provider=WHATSAPP_PROVIDER,
            chat_id=item.chat_id,
            chat_title=item.chat_title,
            chat_type=item.chat_type,
        )
    session.commit()
    return {"status": "ok", "count": len(payload.chats)}


@router.post("/internal/whatsapp-bridge/message")
async def ingest_bridge_message(
    payload: BridgeMessagePayload,
    x_bridge_secret: str | None = Header(default=None, alias="X-Bridge-Secret"),
    session: Session = Depends(get_session),
):
    _verify_bridge_secret(x_bridge_secret)

    # Always record discovered chat (default disabled — strict opt-in)
    row = _upsert_monitored_chat(
        session=session,
        user_id=payload.user_id,
        provider=WHATSAPP_PROVIDER,
        chat_id=payload.chat_id,
        chat_title=payload.chat_title,
        chat_type=payload.chat_type,
    )
    row.last_message_at = datetime.utcnow()
    session.add(row)
    session.commit()
    session.refresh(row)

    if not row.enabled:
        return {"status": "ignored_unmonitored", "chat_id": payload.chat_id}

    await process_telegram_message(
        session=session,
        user_id=payload.user_id,
        text=payload.text,
        external_message_id=f"wa_bridge:{payload.chat_id}:{payload.message_id}",
        source="whatsapp",
        silent=True,
        sender_name=payload.sender_name,
        chat_title=row.chat_title or "WhatsApp",
        draft_mode=True,
        external_chat_id=payload.chat_id,
    )
    return {"status": "processed", "chat_id": payload.chat_id}
