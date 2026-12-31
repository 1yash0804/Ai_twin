import logging
import os
import httpx

logger = logging.getLogger("ai_twin.transcription")

GROQ_TRANSCRIPTION_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
DEFAULT_WHISPER_MODEL = "whisper-large-v3-turbo"


async def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str = "voice.ogg",
    mime_type: str = "audio/ogg",
) -> str | None:
    """Transcribe raw audio bytes using Groq's Whisper API."""
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        logger.warning("GROQ_API_KEY missing; cannot transcribe audio")
        return None

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                GROQ_TRANSCRIPTION_URL,
                headers={"Authorization": f"Bearer {api_key}"},
                data={"model": DEFAULT_WHISPER_MODEL, "response_format": "json"},
                files={"file": (filename, audio_bytes, mime_type)},
            )
            if resp.status_code != 200:
                logger.warning("Groq Whisper error %s: %s", resp.status_code, resp.text[:200])
                return None
            return (resp.json().get("text") or "").strip() or None
    except Exception as exc:
        logger.exception("Audio transcription failed: %s", exc)
        return None


async def transcribe_telegram_voice(file_id: str) -> str | None:
    """Download a Telegram voice/audio file by file_id and transcribe it via Groq Whisper."""
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not bot_token or not file_id:
        return None

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            meta_resp = await client.get(
                f"https://api.telegram.org/bot{bot_token}/getFile",
                params={"file_id": file_id},
            )
            if meta_resp.status_code != 200:
                return None
            file_path = meta_resp.json().get("result", {}).get("file_path")
            if not file_path:
                return None

            file_resp = await client.get(
                f"https://api.telegram.org/file/bot{bot_token}/{file_path}"
            )
            if file_resp.status_code != 200:
                return None

            filename = os.path.basename(file_path) or "voice.ogg"
            return await transcribe_audio_bytes(file_resp.content, filename=filename)
    except Exception as exc:
        logger.exception("Telegram voice download/transcription failed: %s", exc)
        return None


async def transcribe_whatsapp_media(media_id: str) -> str | None:
    """Download a WhatsApp Cloud API audio/voice media item and transcribe it via Groq Whisper."""
    access_token = os.getenv("WHATSAPP_ACCESS_TOKEN")
    if not access_token or not media_id:
        return None

    headers = {"Authorization": f"Bearer {access_token}"}
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            meta_resp = await client.get(
                f"https://graph.facebook.com/v20.0/{media_id}",
                headers=headers,
            )
            if meta_resp.status_code != 200:
                return None
            media_url = meta_resp.json().get("url")
            mime_type = meta_resp.json().get("mime_type", "audio/ogg")
            if not media_url:
                return None

            file_resp = await client.get(media_url, headers=headers)
            if file_resp.status_code != 200:
                return None

            ext = "ogg" if "ogg" in mime_type else "m4a"
            return await transcribe_audio_bytes(
                file_resp.content,
                filename=f"whatsapp_voice.{ext}",
                mime_type=mime_type,
            )
    except Exception as exc:
        logger.exception("WhatsApp voice download/transcription failed: %s", exc)
        return None
