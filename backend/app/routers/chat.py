import asyncio
import json

from fastapi import APIRouter, Depends, Header, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlmodel import Session

from app.core.cache import ResponseCache
from app.core.classifier import IntentClassifier
from app.core.deps import (
    get_current_user,
    get_idempotent_response,
    save_idempotent_response,
)
from app.core.llm import generate_answer, stream_answer
from app.core.memory_manager import MemoryManager
from app.database import engine, get_session
from app.models import User
from app.services.personalization import retrieve_style_examples

router = APIRouter(tags=["chat"])

intent_classifier = IntentClassifier()
response_cache = ResponseCache()


class ChatRequest(BaseModel):
    query: str
    model_type: str = "general"
    adapter_name: str | None = None
    local_context: list[str] | None = None


def _build_chat_context(
    current_user: User,
    request: ChatRequest,
    memory: MemoryManager,
) -> str:
    if current_user.vault_enabled and request.local_context:
        return "[RELEVANT PAST MEMORIES]\n" + "\n".join(
            f"- {item}" for item in request.local_context[:15]
        )
    if current_user.vault_enabled:
        return ""
    return memory.build_context(request.query)


@router.post("/chat/")
def chat_with_ai(
    request: ChatRequest,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    user_id = current_user.username
    cached_idem = get_idempotent_response(user_id, "chat", idempotency_key)
    if cached_idem:
        response.headers["X-Idempotent-Replay"] = "true"
        return cached_idem

    memory = MemoryManager(user_id=user_id, session=session)
    intent = intent_classifier.classify(request.query)

    if intent in ["factual", "coding", "casual"] and not current_user.vault_enabled:
        cached_result = response_cache.get_cached_response(user_id, request.query, intent)
        if cached_result:
            payload = {
                "response": cached_result["response"],
                "intent": intent,
                "used_model": "cache ⚡",
            }
            save_idempotent_response(user_id, "chat", idempotency_key, payload)
            return payload

    selected_model = "general"
    context_block = _build_chat_context(current_user, request, memory)
    style_examples = retrieve_style_examples(session, user_id, request.query, limit=5)

    response_text = generate_answer(
        query=request.query,
        context=[],
        history=[],
        model_type=selected_model,
        adapter_name=None,
        system_context=context_block,
        owner_name=current_user.display_name or current_user.username,
        persona_bio=current_user.persona_bio,
        style_examples=style_examples,
        user_id=user_id,
    )

    if not current_user.vault_enabled:
        if intent in ["factual", "coding", "casual"]:
            response_cache.save_response(user_id, request.query, intent, response_text)
        memory.add_message("user", request.query)
        memory.add_message("assistant", response_text)

    payload = {
        "response": response_text,
        "intent": intent,
        "used_model": selected_model,
    }
    save_idempotent_response(user_id, "chat", idempotency_key, payload)
    return payload


@router.post("/chat/stream")
async def stream_chat_with_ai(
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    """Low-latency SSE streaming endpoint for the AI Twin chat interface."""
    user_id = current_user.username
    vault_enabled = current_user.vault_enabled
    owner_name = current_user.display_name or current_user.username
    persona_bio = current_user.persona_bio
    memory = MemoryManager(user_id=user_id, session=session)
    intent = intent_classifier.classify(request.query)

    cached_result = (
        response_cache.get_cached_response(user_id, request.query, intent)
        if intent in ["factual", "coding", "casual"] and not vault_enabled
        else None
    )
    context_block = (
        ""
        if vault_enabled and not request.local_context
        else (
            _build_chat_context(current_user, request, memory)
            if vault_enabled
            else await asyncio.to_thread(memory.build_context, request.query)
        )
    )
    style_examples = retrieve_style_examples(session, user_id, request.query, limit=5)

    async def event_stream():
        if cached_result:
            text = str(cached_result["response"])
            yield f"data: {json.dumps({'delta': text})}\n\n"
            yield f"data: {json.dumps({'done': True, 'intent': intent, 'used_model': 'cache ⚡'})}\n\n"
            return

        parts: list[str] = []
        try:
            async for delta in stream_answer(
                query=request.query,
                context=[],
                history=[],
                system_context=context_block,
                owner_name=owner_name,
                persona_bio=persona_bio,
                style_examples=style_examples,
            ):
                parts.append(delta)
                yield f"data: {json.dumps({'delta': delta})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"
            return

        full_text = "".join(parts).strip()
        if full_text and not vault_enabled:
            if intent in ["factual", "coding", "casual"]:
                response_cache.save_response(user_id, request.query, intent, full_text)
            with Session(engine) as write_session:
                writer = MemoryManager(user_id=user_id, session=write_session)
                writer.add_message("user", request.query)
                writer.add_message("assistant", full_text)

        yield f"data: {json.dumps({'done': True, 'intent': intent, 'used_model': 'general'})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
