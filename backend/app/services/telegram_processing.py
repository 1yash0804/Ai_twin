import asyncio
from datetime import datetime
import json
import logging

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field, ValidationError
from sqlmodel import Session, select

from app.core.llm import generate_answer, get_llm
from app.core.memory_manager import MemoryManager
from app.core.redis_client import delete_ephemeral_json
from app.core.vault_crypto import encrypt_for_user_vault
from app.models import EncryptedRelayItem, ExtractedTaskRecord, Memory, PendingDraftReply, Task, User
from app.services.personalization import retrieve_style_examples

logger = logging.getLogger(__name__)


class StructuredTask(BaseModel):
    title: str
    description: str
    deadline: str | None = None
    priority: str = Field(default="medium", pattern="^(low|medium|high)$")
    confidence_score: float = Field(default=0.0, ge=0.0, le=1.0)


class StructuredMemory(BaseModel):
    text: str
    memory_type: str = Field(pattern="^(preference|goal|personal_fact|commitment)$")
    confidence_score: float = Field(default=0.0, ge=0.0, le=1.0)


class ExtractionEnvelope(BaseModel):
    tasks: list[StructuredTask] = []
    memories: list[StructuredMemory] = []


async def _extract_structured_data(
    text: str,
    sender_name: str = "Friend",
) -> ExtractionEnvelope:
    llm = get_llm(model_type="general", purpose="structured")
    prompt = (
        f"Extract actionable tasks and long-term memory from this message sent by {sender_name}. "
        "Return only valid JSON with this exact schema: "
        "{\"tasks\":[{\"title\":str,\"description\":str,\"deadline\":str|null,\"priority\":\"low|medium|high\",\"confidence_score\":float}],"
        "\"memories\":[{\"text\":str,\"memory_type\":\"preference|goal|personal_fact|commitment\",\"confidence_score\":float}]}. "
        "Return only the JSON object with no extra text, markdown, or explanation."
    )

    response = await llm.ainvoke([SystemMessage(content=prompt), HumanMessage(content=text)])

    try:
        content = response.content.strip()
        if content.startswith("```"):
            content = content.split("```")[1]
            if content.startswith("json"):
                content = content[4:]
            content = content.strip()

        payload = json.loads(content)
        return ExtractionEnvelope.model_validate(payload)
    except (json.JSONDecodeError, ValidationError) as exc:
        logger.warning("Structured extraction fallback triggered: %s", exc)
        return ExtractionEnvelope()


async def process_telegram_message(
    session: Session,
    user_id: str,
    text: str,
    external_message_id: str,
    source: str = "telegram",
    silent: bool = False,
    sender_name: str = "Friend",
    chat_title: str = "",
    draft_mode: bool = False,
    external_chat_id: str | None = None,
) -> str | None:
    """
    Process a Telegram message.
    - Always extracts tasks and memories.
    - If the user has Local-First Vault enabled, seals extracted items with their RSA-OAEP public key
      into EncryptedRelayItem and avoids storing plaintext Tasks/Memories on the server.
    - Only generates a reply if silent=False.
    """
    user = session.exec(select(User).where(User.username == user_id)).first()
    use_vault = bool(user and user.vault_enabled and user.vault_public_key_pem)

    memory_manager = MemoryManager(user_id=user_id, session=session)
    if not use_vault:
        in_mem_id = memory_manager.add_message("user", text, source=source, skip_vector=True)
        if in_mem_id is not None and len(text.split()) > 3:
            await asyncio.to_thread(memory_manager._save_to_vector_store, text, in_mem_id)

    if chat_title:
        context_label = f"[From {sender_name} in {chat_title}]"
    else:
        context_label = f"[From {sender_name}]"

    extracted = await _extract_structured_data(text, sender_name=sender_name)
    now_iso = datetime.utcnow().isoformat()

    for task in extracted.tasks:
        if task.confidence_score < 0.45:
            continue

        enriched_title = (
            f"{task.title} ({sender_name})" if sender_name != "Friend" else task.title
        )
        task_status = "needs_review" if task.confidence_score < 0.65 else "pending"

        if use_vault and user and user.vault_public_key_pem:
            sealed = encrypt_for_user_vault(
                user.vault_public_key_pem,
                {
                    "title": enriched_title,
                    "description": f"{context_label} {task.description}",
                    "due_date": task.deadline,
                    "priority": task.priority,
                    "confidence_score": task.confidence_score,
                    "status": task_status,
                    "source": source,
                    "created_at": now_iso,
                },
            )
            session.add(
                EncryptedRelayItem(
                    user_id=user_id,
                    item_type="task",
                    source=source,
                    **sealed,
                )
            )
        else:
            session.add(
                Task(
                    user_id=user_id,
                    title=enriched_title,
                    description=f"{context_label} {task.description}",
                    due_date=task.deadline,
                    priority=task.priority,
                    confidence_score=task.confidence_score,
                    status=task_status,
                    source=source,
                )
            )
            session.add(
                ExtractedTaskRecord(
                    organization_id="default-org",
                    user_id=user_id,
                    message_id=f"{source}:{external_message_id}",
                    description=task.description,
                    confidence_score=task.confidence_score,
                )
            )

    for memory in extracted.memories:
        if memory.confidence_score < 0.55:
            continue

        formatted_mem = f"[{memory.memory_type.upper()}] {context_label} {memory.text}"
        if use_vault and user and user.vault_public_key_pem:
            sealed = encrypt_for_user_vault(
                user.vault_public_key_pem,
                {
                    "text": formatted_mem,
                    "source": source,
                    "created_at": now_iso,
                },
            )
            session.add(
                EncryptedRelayItem(
                    user_id=user_id,
                    item_type="memory",
                    source=source,
                    **sealed,
                )
            )
        else:
            session.add(
                Memory(
                    user_id=user_id,
                    source=source,
                    text=formatted_mem,
                )
            )

    session.commit()
    delete_ephemeral_json("stats", user_id)

    if silent:
        logger.info(
            "Silent extraction complete for message_id=%s from %s (vault=%s)",
            external_message_id,
            sender_name,
            use_vault,
        )
        return None

    context_block = "" if use_vault else await asyncio.to_thread(memory_manager.build_context, text)
    style_examples = retrieve_style_examples(session, user_id, text, limit=5)
    owner_name = (user.display_name or user.username) if user else user_id
    persona_bio = user.persona_bio if user else None

    response_text = await asyncio.to_thread(
        generate_answer,
        query=text,
        context=[],
        history=[],
        model_type="general",
        adapter_name=None,
        system_context=context_block,
        owner_name=owner_name,
        persona_bio=persona_bio,
        style_examples=style_examples,
        user_id=user_id,
    )

    if draft_mode and external_chat_id:
        session.add(
            PendingDraftReply(
                user_id=user_id,
                channel=source,
                external_chat_id=str(external_chat_id),
                sender_name=sender_name,
                chat_title=chat_title or None,
                inbound_text=text[:1500],
                draft_reply=response_text,
                status="pending",
            )
        )
        session.commit()
        return None

    if not use_vault:
        out_mem_id = memory_manager.add_message("assistant", response_text, source=source, skip_vector=True)
        if out_mem_id is not None and len(response_text.split()) > 3:
            await asyncio.to_thread(memory_manager._save_to_vector_store, response_text, out_mem_id)
        delete_ephemeral_json("stats", user_id)
    return response_text
