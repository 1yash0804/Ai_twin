from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
from sqlmodel import Session, select

from app.core.deps import get_current_user, send_telegram_message
from app.database import get_session
from app.ingestion.whatsapp_gateway import send_whatsapp_message
from app.models import (
    PendingDraftReply,
    User,
    UserChannelConfig,
    UserLoraAdapter,
    UserStyleSample,
)
from app.services.personalization import (
    export_user_lora_jsonl,
    record_style_sample,
    trigger_lora_training_job,
)

router = APIRouter(tags=["personalization"])


class LoraStatus(BaseModel):
    status: str
    adapter_name: str | None = None
    last_trained_at: datetime | None = None
    examples_used: int = 0
    notes: str | None = None


class StyleSampleCreate(BaseModel):
    channel: str = "telegram"
    context_prompt: str
    user_reply: str


class DraftApprovePayload(BaseModel):
    reply_text: str | None = None


class ChannelConfigUpdate(BaseModel):
    channel: str
    auto_reply_enabled: bool
    draft_mode_enabled: bool = True
    confidence_threshold: float = 0.0


@router.get("/me/lora", response_model=LoraStatus)
def get_me_lora_status(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    record = session.exec(
        select(UserLoraAdapter).where(UserLoraAdapter.user_id == current_user.username)
    ).first()
    if not record:
        return LoraStatus(status="none")
    return LoraStatus(
        status=record.status,
        adapter_name=record.adapter_name,
        last_trained_at=record.last_trained_at,
        examples_used=record.examples_used,
        notes=record.notes,
    )


@router.post("/me/lora/schedule", response_model=LoraStatus)
def schedule_lora_training(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    record = trigger_lora_training_job(session, current_user.username)
    return LoraStatus(
        status=record.status,
        adapter_name=record.adapter_name,
        last_trained_at=record.last_trained_at,
        examples_used=record.examples_used,
        notes=record.notes,
    )


@router.get("/me/lora/dataset")
def download_lora_dataset(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    jsonl_content, _ = export_user_lora_jsonl(session, current_user.username)
    return PlainTextResponse(
        content=jsonl_content,
        media_type="application/x-ndjson",
        headers={
            "Content-Disposition": f'attachment; filename="{current_user.username}_lora_chatml.jsonl"'
        },
    )


@router.get("/me/style-samples")
def list_style_samples(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    return session.exec(
        select(UserStyleSample)
        .where(UserStyleSample.user_id == current_user.username)
        .order_by(UserStyleSample.created_at.desc())
        .limit(100)
    ).all()


@router.post("/me/style-samples")
def create_style_sample(
    payload: StyleSampleCreate,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    return record_style_sample(
        session=session,
        user_id=current_user.username,
        channel=payload.channel,
        context_prompt=payload.context_prompt,
        user_reply=payload.user_reply,
    )


@router.delete("/me/style-samples/{sample_id}")
def delete_style_sample(
    sample_id: int,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    sample = session.exec(
        select(UserStyleSample).where(
            UserStyleSample.id == sample_id,
            UserStyleSample.user_id == current_user.username,
        )
    ).first()
    if not sample:
        raise HTTPException(status_code=404, detail="Style sample not found")
    session.delete(sample)
    session.commit()
    return {"status": "deleted", "id": sample_id}


@router.get("/me/drafts")
def list_pending_drafts(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    return session.exec(
        select(PendingDraftReply)
        .where(PendingDraftReply.user_id == current_user.username)
        .order_by(PendingDraftReply.created_at.desc())
        .limit(50)
    ).all()


@router.post("/me/drafts/{draft_id}/approve")
async def approve_and_send_draft(
    draft_id: int,
    payload: DraftApprovePayload,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    draft = session.exec(
        select(PendingDraftReply).where(
            PendingDraftReply.id == draft_id,
            PendingDraftReply.user_id == current_user.username,
        )
    ).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")
    if draft.status != "pending":
        raise HTTPException(status_code=409, detail="This draft has already been resolved.")

    final_text = (payload.reply_text or draft.draft_reply).strip()
    if not final_text:
        raise HTTPException(status_code=400, detail="Reply text cannot be empty")

    if draft.channel == "telegram":
        delivered = await send_telegram_message(int(draft.external_chat_id), final_text)
    elif draft.channel == "whatsapp":
        delivered = await send_whatsapp_message(draft.external_chat_id, final_text)
    else:
        raise HTTPException(status_code=400, detail="Unsupported draft channel.")
    if not delivered:
        raise HTTPException(
            status_code=502,
            detail="Delivery could not be confirmed. Check the chat before retrying. Your draft is still pending.",
        )

    draft.draft_reply = final_text
    draft.status = "sent"
    draft.resolved_at = datetime.utcnow()
    session.add(draft)
    session.commit()
    session.refresh(draft)

    record_style_sample(
        session=session,
        user_id=current_user.username,
        channel=draft.channel,
        context_prompt=draft.inbound_text,
        user_reply=final_text,
    )
    return draft


@router.post("/me/drafts/{draft_id}/reject")
def reject_draft(
    draft_id: int,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    draft = session.exec(
        select(PendingDraftReply).where(
            PendingDraftReply.id == draft_id,
            PendingDraftReply.user_id == current_user.username,
        )
    ).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found")
    if draft.status != "pending":
        raise HTTPException(status_code=409, detail="This draft has already been resolved.")
    draft.status = "rejected"
    draft.resolved_at = datetime.utcnow()
    session.add(draft)
    session.commit()
    session.refresh(draft)
    return draft


@router.get("/me/auto-reply")
def get_me_auto_reply_config(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    records = session.exec(
        select(UserChannelConfig).where(
            UserChannelConfig.user_id == current_user.username
        )
    ).all()
    if not records:
        return {
            "channels": [
                {
                    "channel": "telegram",
                    "auto_reply_enabled": True,
                    "draft_mode_enabled": True,
                    "confidence_threshold": 0.0,
                },
                {
                    "channel": "whatsapp",
                    "auto_reply_enabled": True,
                    "draft_mode_enabled": True,
                    "confidence_threshold": 0.0,
                },
            ]
        }
    return {
        "channels": [
            {
                "channel": r.channel,
                "auto_reply_enabled": r.auto_reply_enabled,
                "draft_mode_enabled": r.draft_mode_enabled,
                "confidence_threshold": r.confidence_threshold,
            }
            for r in records
        ]
    }


@router.post("/me/auto-reply")
def update_auto_reply_config(
    payload: ChannelConfigUpdate,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    record = session.exec(
        select(UserChannelConfig).where(
            UserChannelConfig.user_id == current_user.username,
            UserChannelConfig.channel == payload.channel,
        )
    ).first()
    now = datetime.utcnow()
    if not record:
        record = UserChannelConfig(
            user_id=current_user.username,
            channel=payload.channel,
            auto_reply_enabled=payload.auto_reply_enabled,
            draft_mode_enabled=payload.draft_mode_enabled,
            confidence_threshold=payload.confidence_threshold,
            created_at=now,
            updated_at=now,
        )
        session.add(record)
    else:
        record.auto_reply_enabled = payload.auto_reply_enabled
        record.draft_mode_enabled = payload.draft_mode_enabled
        record.confidence_threshold = payload.confidence_threshold
        record.updated_at = now
    session.commit()
    return {
        "channel": record.channel,
        "auto_reply_enabled": record.auto_reply_enabled,
        "draft_mode_enabled": record.draft_mode_enabled,
        "confidence_threshold": record.confidence_threshold,
    }
