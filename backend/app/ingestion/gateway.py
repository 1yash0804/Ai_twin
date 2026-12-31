import os
from datetime import datetime, timezone

from app.pipeline.contracts import NormalizedMessage

# Set this in your .env to your bot's Telegram username e.g. "my_aitwin_bot"
TELEGRAM_BOT_USERNAME = os.getenv("TELEGRAM_BOT_USERNAME", "")


def normalize_telegram_messages(payload: dict) -> list[NormalizedMessage]:
    """
    Normalize a Telegram update into one or more NormalizedMessages.
    - In private chats: routes to the registered user matching sender.id (or passes through /start for pairing).
    - In group/supergroup chats: routes to ALL registered TwinLabs users linked to that chat_id
      so messages from professors, co-founders, or clients are captured!
    """
    message = payload.get("message")
    if not message:
        return []

    voice_obj = message.get("voice") or message.get("audio")
    voice_file_id = voice_obj.get("file_id") if isinstance(voice_obj, dict) else None
    text = message.get("text") or message.get("caption")
    if not text and not voice_file_id:
        return []
    text = text or ""

    chat = message.get("chat", {})
    sender = message.get("from", {})
    chat_type = chat.get("type", "private")
    chat_id_str = str(chat.get("id")) if chat.get("id") is not None else ""
    chat_title = chat.get("title", "")
    is_group = chat_type in ("group", "supergroup")
    organization_id = os.getenv("DEFAULT_ORGANIZATION_ID", "default-org")

    sender_telegram_id = str(sender.get("id", ""))

    from app.database import engine
    from app.models import User, UserTelegramChat
    from sqlmodel import Session, select

    target_user_ids: list[str] = []

    with Session(engine) as session:
        sender_user = session.exec(
            select(User).where(User.telegram_chat_id == sender_telegram_id)
        ).first()

        if is_group and chat_id_str:
            # If the sender is a registered TwinLabs user, auto-link this group for them
            if sender_user:
                existing_link = session.exec(
                    select(UserTelegramChat).where(
                        UserTelegramChat.user_id == sender_user.username,
                        UserTelegramChat.chat_id == chat_id_str,
                    )
                ).first()
                if not existing_link:
                    session.add(
                        UserTelegramChat(
                            user_id=sender_user.username,
                            chat_id=chat_id_str,
                            chat_title=chat_title or None,
                            chat_type=chat_type,
                        )
                    )
                    session.commit()
                elif chat_title and existing_link.chat_title != chat_title:
                    existing_link.chat_title = chat_title
                    session.add(existing_link)
                    session.commit()

            # Fan out to every non-muted TwinLabs user linked to this group
            linked_chats = session.exec(
                select(UserTelegramChat).where(
                    UserTelegramChat.chat_id == chat_id_str,
                    UserTelegramChat.muted == False,
                )
            ).all()
            target_user_ids = [lc.user_id for lc in linked_chats]
        else:
            if sender_user:
                target_user_ids = [sender_user.username]
            elif text.strip().startswith("/start"):
                # Allow unlinked users to complete /start <token> account pairing
                target_user_ids = ["__unlinked__"]

    if not target_user_ids:
        return []

    # Detect if the bot was @mentioned
    is_mention = False
    if TELEGRAM_BOT_USERNAME:
        is_mention = f"@{TELEGRAM_BOT_USERNAME}".lower() in text.lower()

    clean_text = text
    if is_mention and TELEGRAM_BOT_USERNAME:
        clean_text = text.replace(f"@{TELEGRAM_BOT_USERNAME}", "").strip()

    first_name = sender.get("first_name", "")
    last_name = sender.get("last_name", "")
    sender_username = sender.get("username", "")
    sender_name = f"{first_name} {last_name}".strip() or sender_username or "Friend"

    results: list[NormalizedMessage] = []
    for uid in target_user_ids:
        results.append(
            NormalizedMessage(
                organization_id=organization_id,
                user_id=uid,
                source="telegram",
                external_message_id=str(message.get("message_id", "")),
                external_user_id=sender_telegram_id,
                external_chat_id=chat_id_str or None,
                text=clean_text,
                timestamp=datetime.now(timezone.utc),
                metadata={
                    "sender_name": sender_name,
                    "sender_username": sender_username,
                    "chat_type": chat_type,
                    "is_group": is_group,
                    "is_mention": is_mention,
                    "chat_title": chat_title,
                    "voice_file_id": voice_file_id,
                    "raw_payload": payload,
                },
            )
        )
    return results


def normalize_telegram_message(payload: dict) -> NormalizedMessage | None:
    """Backward-compatible helper returning the first normalized message."""
    messages = normalize_telegram_messages(payload)
    return messages[0] if messages else None
