import hashlib
import hmac
import logging
import os
import re
from datetime import datetime, timezone

import httpx
from sqlmodel import Session, select

from app.core.transcription import transcribe_whatsapp_media
from app.database import engine
from app.models import User
from app.pipeline.contracts import NormalizedMessage

logger = logging.getLogger("ai_twin.whatsapp")


def normalize_phone(phone: str) -> str:
    """Strip non-digits so +91 98765-43210 and 919876543210 match reliably."""
    return re.sub(r"\D+", "", phone or "")


def verify_whatsapp_signature(raw_body: bytes, signature_header: str | None) -> bool:
    """Verify Meta X-Hub-Signature-256 HMAC header; fails closed in production when unset."""
    app_secret = os.getenv("WHATSAPP_APP_SECRET")
    if not app_secret:
        env = os.getenv("ENVIRONMENT", "development").lower()
        if env == "production":
            logger.error("WHATSAPP_APP_SECRET missing in production; rejecting webhook")
            return False
        return True
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = hmac.new(app_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    provided = signature_header.split("=", 1)[1].strip()
    return hmac.compare_digest(expected, provided)


async def send_whatsapp_message(to_phone: str, text: str) -> bool:
    """Send a reply via Meta WhatsApp Business Cloud API."""
    access_token = os.getenv("WHATSAPP_ACCESS_TOKEN")
    phone_number_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID")
    if not access_token or not phone_number_id:
        logger.warning("WhatsApp Cloud API credentials missing; cannot send message")
        return False

    url = f"https://graph.facebook.com/v20.0/{phone_number_id}/messages"
    payload = {
        "messaging_product": "whatsapp",
        "to": normalize_phone(to_phone),
        "type": "text",
        "text": {"body": text[:4096]},
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=5.0)) as client:
            resp = await client.post(
                url,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            if resp.status_code not in (200, 201):
                logger.warning("WhatsApp send failed %s: %s", resp.status_code, resp.text[:200])
                return False
            return True
    except Exception as exc:
        logger.exception("WhatsApp send exception: %s", exc)
        return False


async def normalize_whatsapp_payload(payload: dict) -> list[NormalizedMessage]:
    """
    Parse a Meta WhatsApp Cloud API webhook payload into NormalizedMessages.
    Supports text messages AND voice/audio notes (transcribed via Groq Whisper).
    """
    organization_id = os.getenv("DEFAULT_ORGANIZATION_ID", "default-org")
    results: list[NormalizedMessage] = []

    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            contacts = {
                normalize_phone(c.get("wa_id", "")): c.get("profile", {}).get("name", "Contact")
                for c in value.get("contacts", [])
            }

            for msg in value.get("messages", []):
                sender_phone = normalize_phone(msg.get("from", ""))
                if not sender_phone:
                    continue

                msg_type = msg.get("type")
                text: str | None = None
                is_voice = False

                if msg_type == "text":
                    text = (msg.get("text") or {}).get("body")
                elif msg_type == "audio":
                    media_id = (msg.get("audio") or {}).get("id")
                    if media_id:
                        transcript = await transcribe_whatsapp_media(media_id)
                        if transcript:
                            text = f"[Voice Note] {transcript}"
                            is_voice = True

                if not text:
                    continue

                with Session(engine) as session:
                    linked_user = session.exec(
                        select(User).where(User.whatsapp_phone == sender_phone)
                    ).first()

                if not linked_user:
                    continue

                sender_name = contacts.get(sender_phone, linked_user.display_name or linked_user.username)
                results.append(
                    NormalizedMessage(
                        organization_id=organization_id,
                        user_id=linked_user.username,
                        source="whatsapp",
                        external_message_id=str(msg.get("id", "")),
                        external_user_id=sender_phone,
                        external_chat_id=sender_phone,
                        text=text,
                        timestamp=datetime.now(timezone.utc),
                        metadata={
                            "sender_name": sender_name,
                            "is_group": False,
                            "is_mention": True,
                            "is_voice": is_voice,
                            "chat_title": "WhatsApp",
                            "raw_payload": msg,
                        },
                    )
                )

    return results
