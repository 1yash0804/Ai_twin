from datetime import datetime
import json
import os
from pathlib import Path
import re
import httpx
from sqlmodel import Session, select

from app.models import User, UserLoraAdapter, UserStyleSample


def _tokenize(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]{3,}", (text or "").lower())}


def retrieve_style_examples(
    session: Session,
    user_id: str,
    query: str,
    limit: int = 5,
) -> str:
    """
    Style-RAG: retrieves the user's most relevant past writing samples
    and formats them as a few-shot block so the AI Twin mirrors their real voice.
    """
    samples = session.exec(
        select(UserStyleSample)
        .where(UserStyleSample.user_id == user_id)
        .order_by(UserStyleSample.created_at.desc())
        .limit(100)
    ).all()

    if not samples:
        return ""

    query_tokens = _tokenize(query)

    def _score(sample: UserStyleSample) -> tuple[int, datetime]:
        overlap = len(query_tokens & _tokenize(sample.context_prompt + " " + sample.user_reply))
        return (overlap, sample.created_at)

    ranked = sorted(samples, key=_score, reverse=True)[:limit]
    lines = ["[YOUR OWNER'S WRITING STYLE EXAMPLES — MIRROR THIS TONE & BREVITY]"]
    for idx, s in enumerate(ranked, start=1):
        lines.append(f"Example {idx}:")
        lines.append(f"  Incoming: {s.context_prompt[:240]}")
        lines.append(f"  Owner's reply: {s.user_reply[:300]}")
    return "\n".join(lines)


def record_style_sample(
    session: Session,
    user_id: str,
    channel: str,
    context_prompt: str,
    user_reply: str,
) -> UserStyleSample:
    sample = UserStyleSample(
        user_id=user_id,
        channel=channel,
        context_prompt=context_prompt.strip()[:1000],
        user_reply=user_reply.strip()[:1500],
    )
    session.add(sample)
    session.commit()
    session.refresh(sample)
    return sample


def export_user_lora_jsonl(session: Session, user_id: str) -> tuple[str, int]:
    """
    Export the user's style samples into standard ChatML JSONL format
    compatible with Unsloth, Together AI, Fireworks, and HuggingFace SFTTrainer.
    """
    user = session.exec(select(User).where(User.username == user_id)).first()
    owner_name = (user.display_name or user.username) if user else user_id
    bio_suffix = f" Bio: {user.persona_bio}" if (user and user.persona_bio) else ""
    system_prompt = (
        f"You are the personal AI Twin of {owner_name}. Reply naturally in their exact tone and style.{bio_suffix}"
    )

    samples = session.exec(
        select(UserStyleSample)
        .where(UserStyleSample.user_id == user_id)
        .order_by(UserStyleSample.created_at.asc())
    ).all()

    lines: list[str] = []
    for s in samples:
        record = {
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": s.context_prompt},
                {"role": "assistant", "content": s.user_reply},
            ]
        }
        lines.append(json.dumps(record, ensure_ascii=False))

    return ("\n".join(lines) + ("\n" if lines else "")), len(lines)


def trigger_lora_training_job(session: Session, user_id: str) -> UserLoraAdapter:
    """
    Export the user's ChatML JSONL dataset, optionally dispatch to an external GPU trainer
    webhook (LORA_TRAINER_WEBHOOK_URL), and update UserLoraAdapter metadata.
    """
    jsonl_content, count = export_user_lora_jsonl(session, user_id)

    export_dir = Path(__file__).resolve().parents[3] / "training_pipeline" / "exports"
    export_dir.mkdir(parents=True, exist_ok=True)
    export_path = export_dir / f"{user_id}_lora.jsonl"
    export_path.write_text(jsonl_content, encoding="utf-8")

    record = session.exec(
        select(UserLoraAdapter).where(UserLoraAdapter.user_id == user_id)
    ).first()
    if not record:
        record = UserLoraAdapter(user_id=user_id)

    adapter_name = f"twinlabs-{user_id}-lora-v1"
    record.adapter_name = adapter_name
    record.examples_used = count

    webhook_url = os.getenv("LORA_TRAINER_WEBHOOK_URL")
    if count < 5:
        record.status = "scheduled"
        record.notes = (
            f"Dataset exported ({count} examples). Collect at least 20+ approved replies "
            "or style samples for strong LoRA fine-tuning; Style-RAG is active immediately."
        )
    elif webhook_url:
        try:
            resp = httpx.post(
                webhook_url,
                json={
                    "user_id": user_id,
                    "adapter_name": adapter_name,
                    "examples_used": count,
                    "dataset_path": str(export_path),
                },
                timeout=10.0,
            )
            if resp.status_code in (200, 201, 202):
                record.status = "training"
                record.notes = f"Dispatched {count} examples to LoRA trainer webhook."
            else:
                record.status = "scheduled"
                record.notes = f"Dataset exported ({count} examples). Trainer returned HTTP {resp.status_code}."
        except Exception as exc:
            record.status = "scheduled"
            record.notes = f"Dataset exported ({count} examples). Trainer dispatch deferred: {exc}"
    else:
        record.status = "scheduled"
        record.notes = (
            f"Exported {count} ChatML examples to {export_path.name}. "
            "Download JSONL from Settings or set LORA_TRAINER_WEBHOOK_URL to auto-train."
        )

    record.last_trained_at = datetime.utcnow()
    session.add(record)
    session.commit()
    session.refresh(record)
    return record
