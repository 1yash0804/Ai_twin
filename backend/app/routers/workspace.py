from datetime import datetime, timedelta
import os
from pathlib import Path

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import Session, delete as sql_delete, select

from app.core.deps import (
    ALLOWED_UPLOAD_CONTENT_TYPES,
    ALLOWED_UPLOAD_EXTENSIONS,
    MAX_UPLOAD_SIZE_BYTES,
    get_current_user,
    get_idempotent_response,
    save_idempotent_response,
    to_user_public,
)
from app.core.redis_client import (
    delete_ephemeral_json,
    get_ephemeral_json,
    set_ephemeral_json,
)
from app.database import get_session
from app.ingestion.whatsapp_gateway import normalize_phone
from app.models import (
    DocumentLog,
    EncryptedRelayItem,
    InboundMessage,
    Memory,
    Task,
    User,
    UserPrivacyLog,
    UserPublic,
)
from app.tasks import process_document_task

router = APIRouter(tags=["workspace"])


class DailySeries(BaseModel):
    labels: list[str]
    messages: list[int]
    tasks: list[int]
    memories: list[int]
    signals: list[int]


class StatsResponse(BaseModel):
    messages_responded: int
    tasks_extracted: int
    memories_created: int
    daily_series: DailySeries


class ProfileUpdate(BaseModel):
    display_name: str | None = None
    persona_bio: str | None = None
    bot_paused: bool | None = None
    daily_digest_enabled: bool | None = None
    whatsapp_phone: str | None = None


class TaskCreate(BaseModel):
    title: str
    description: str
    priority: str = "medium"
    due_date: str | None = None


class TaskUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    status: str | None = None
    priority: str | None = None
    due_date: str | None = None


def _build_daily_series(
    memories: list[Memory],
    tasks: list[Task],
    inbound: list[InboundMessage],
) -> DailySeries:
    today = datetime.utcnow().date()
    days = [today - timedelta(days=offset) for offset in range(6, -1, -1)]
    index_map = {d: idx for idx, d in enumerate(days)}
    labels = [d.strftime("%a") for d in days]
    messages_bins = [0] * 7
    tasks_bins = [0] * 7
    memories_bins = [0] * 7
    signals_bins = [0] * 7

    for m in memories:
        idx = index_map.get(m.created_at.date())
        if idx is not None:
            memories_bins[idx] += 1
            if m.text.startswith("assistant:"):
                messages_bins[idx] += 1
            signals_bins[idx] += 1

    for t in tasks:
        idx = index_map.get(t.created_at.date())
        if idx is not None:
            tasks_bins[idx] += 1
            signals_bins[idx] += 1

    for msg in inbound:
        idx = index_map.get(msg.created_at.date())
        if idx is not None:
            signals_bins[idx] += 1

    return DailySeries(
        labels=labels,
        messages=messages_bins,
        tasks=tasks_bins,
        memories=memories_bins,
        signals=signals_bins,
    )


@router.get("/me/stats", response_model=StatsResponse)
def get_me_stats(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    user_key = current_user.username
    cached = get_ephemeral_json("stats", user_key)
    if cached:
        return StatsResponse(**cached)

    # SQL COUNT aggregations avoid loading full historical tables into memory
    memories_created = int(
        session.exec(
            select(func.count(Memory.id)).where(Memory.user_id == user_key)
        ).one()
    )
    tasks_extracted = int(
        session.exec(
            select(func.count(Task.id)).where(Task.user_id == user_key)
        ).one()
    )
    messages_responded = int(
        session.exec(
            select(func.count(Memory.id)).where(
                Memory.user_id == user_key,
                Memory.text.startswith("assistant:"),
            )
        ).one()
    )

    seven_days_ago = datetime.utcnow() - timedelta(days=7)
    recent_memories = session.exec(
        select(Memory).where(
            Memory.user_id == user_key,
            Memory.created_at >= seven_days_ago,
        )
    ).all()
    recent_tasks = session.exec(
        select(Task).where(
            Task.user_id == user_key,
            Task.created_at >= seven_days_ago,
        )
    ).all()
    recent_inbound = session.exec(
        select(InboundMessage).where(
            InboundMessage.user_id == user_key,
            InboundMessage.created_at >= seven_days_ago,
        )
    ).all()

    result = StatsResponse(
        messages_responded=messages_responded,
        tasks_extracted=tasks_extracted,
        memories_created=memories_created,
        daily_series=_build_daily_series(recent_memories, recent_tasks, recent_inbound),
    )
    set_ephemeral_json("stats", user_key, result.model_dump(), ttl_seconds=30)
    return result


@router.get("/me/activities")
def get_me_activities(
    response: Response,
    limit: int = Query(default=20, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    user_id = current_user.username
    fetch_window = limit + offset
    total_memories = int(
        session.exec(select(func.count(Memory.id)).where(Memory.user_id == user_id)).one()
    )
    total_tasks = int(
        session.exec(select(func.count(Task.id)).where(Task.user_id == user_id)).one()
    )
    memories = session.exec(
        select(Memory)
        .where(Memory.user_id == user_id)
        .order_by(Memory.created_at.desc())
        .limit(fetch_window)
    ).all()
    tasks = session.exec(
        select(Task)
        .where(Task.user_id == user_id)
        .order_by(Task.created_at.desc())
        .limit(fetch_window)
    ).all()

    activity_feed = []
    for m in memories:
        activity_feed.append(
            {
                "id": f"mem_{m.id}",
                "type": "memory",
                "text": m.text,
                "created_at": m.created_at,
                "source": m.source or "Conversation",
            }
        )
    for t in tasks:
        activity_feed.append(
            {
                "id": f"task_{t.id}",
                "type": "task",
                "text": t.description,
                "status": t.status,
                "created_at": t.created_at,
                "source": t.source or "System",
            }
        )

    activity_feed.sort(key=lambda x: x["created_at"], reverse=True)
    response.headers["X-Total-Count"] = str(total_memories + total_tasks)
    response.headers["X-Limit"] = str(limit)
    response.headers["X-Offset"] = str(offset)
    return activity_feed[offset : offset + limit]


@router.get("/me/memories")
def get_me_memories(
    response: Response,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    total = int(
        session.exec(
            select(func.count(Memory.id)).where(Memory.user_id == current_user.username)
        ).one()
    )
    rows = session.exec(
        select(Memory)
        .where(Memory.user_id == current_user.username)
        .order_by(Memory.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    response.headers["X-Total-Count"] = str(total)
    response.headers["X-Limit"] = str(limit)
    response.headers["X-Offset"] = str(offset)
    return rows


@router.delete("/me/memories/{memory_id}")
def delete_memory(
    memory_id: int,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    memory_item = session.exec(
        select(Memory).where(
            Memory.id == memory_id,
            Memory.user_id == current_user.username,
        )
    ).first()
    if not memory_item:
        raise HTTPException(status_code=404, detail="Memory not found")
    session.delete(memory_item)
    session.commit()
    delete_ephemeral_json("stats", current_user.username)
    return {"status": "deleted", "id": memory_id}


@router.get("/me/tasks")
def get_me_tasks(
    response: Response,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    total = int(
        session.exec(
            select(func.count(Task.id)).where(Task.user_id == current_user.username)
        ).one()
    )
    rows = session.exec(
        select(Task)
        .where(Task.user_id == current_user.username)
        .order_by(Task.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    response.headers["X-Total-Count"] = str(total)
    response.headers["X-Limit"] = str(limit)
    response.headers["X-Offset"] = str(offset)
    return rows


@router.post("/me/tasks")
def create_manual_task(
    payload: TaskCreate,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    cached = get_idempotent_response(current_user.username, "create_task", idempotency_key)
    if cached:
        response.headers["X-Idempotent-Replay"] = "true"
        return cached

    task = Task(
        user_id=current_user.username,
        title=payload.title,
        description=payload.description,
        priority=payload.priority,
        due_date=payload.due_date,
        status="pending",
        source="manual",
        confidence_score=1.0,
    )
    session.add(task)
    session.commit()
    session.refresh(task)
    delete_ephemeral_json("stats", current_user.username)

    serialized = task.model_dump(mode="json")
    save_idempotent_response(current_user.username, "create_task", idempotency_key, serialized)
    return serialized


@router.patch("/me/tasks/{task_id}")
def update_task(
    task_id: int,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    task = session.exec(
        select(Task).where(
            Task.id == task_id,
            Task.user_id == current_user.username,
        )
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    if payload.title is not None:
        task.title = payload.title
    if payload.description is not None:
        task.description = payload.description
    if payload.status is not None:
        task.status = payload.status
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.due_date is not None:
        task.due_date = payload.due_date
    session.add(task)
    session.commit()
    session.refresh(task)
    delete_ephemeral_json("stats", current_user.username)
    return task


@router.delete("/me/tasks/{task_id}")
def delete_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    task = session.exec(
        select(Task).where(
            Task.id == task_id,
            Task.user_id == current_user.username,
        )
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    session.delete(task)
    session.commit()
    delete_ephemeral_json("stats", current_user.username)
    return {"status": "deleted", "id": task_id}


@router.get("/me/profile", response_model=UserPublic)
def get_me_profile(current_user: User = Depends(get_current_user)):
    return to_user_public(current_user)


@router.patch("/me/profile", response_model=UserPublic)
def update_me_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    if payload.display_name is not None:
        current_user.display_name = payload.display_name
    if payload.persona_bio is not None:
        current_user.persona_bio = payload.persona_bio
    if payload.bot_paused is not None:
        current_user.bot_paused = payload.bot_paused
    if payload.daily_digest_enabled is not None:
        current_user.daily_digest_enabled = payload.daily_digest_enabled
    if payload.whatsapp_phone is not None:
        cleaned = normalize_phone(payload.whatsapp_phone)
        current_user.whatsapp_phone = cleaned or None
    session.add(current_user)
    session.commit()
    session.refresh(current_user)
    return to_user_public(current_user)


@router.delete("/me/data")
def wipe_my_server_data(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    session.exec(sql_delete(Task).where(Task.user_id == current_user.username))
    session.exec(sql_delete(Memory).where(Memory.user_id == current_user.username))
    session.exec(
        sql_delete(EncryptedRelayItem).where(
            EncryptedRelayItem.user_id == current_user.username
        )
    )
    messages = session.exec(
        select(InboundMessage).where(InboundMessage.user_id == current_user.username)
    ).all()
    for msg in messages:
        msg.raw_payload = "[deleted by user]"
        msg.normalized_payload = "[deleted by user]"
        msg.raw_payload_purged = True
        msg.purged_at = datetime.utcnow()
        session.add(msg)
    session.add(UserPrivacyLog(user_id=current_user.username, action="delete_all"))
    session.commit()
    delete_ephemeral_json("stats", current_user.username)
    return {"status": "wiped"}


@router.post("/upload-doc/")
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    safe_name = Path(file.filename or "").name
    if not safe_name:
        raise HTTPException(status_code=400, detail="Invalid file name")

    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Only PDF and TXT are allowed",
        )

    if file.content_type and file.content_type not in ALLOWED_UPLOAD_CONTENT_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported content type")

    upload_dir = "/tmp/temp_uploads" if os.getenv("VERCEL") else "temp_uploads"
    os.makedirs(upload_dir, exist_ok=True)
    file_location = f"{upload_dir}/{current_user.id}_{safe_name}"
    bytes_written = 0

    with open(file_location, "wb") as buffer:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            bytes_written += len(chunk)
            if bytes_written > MAX_UPLOAD_SIZE_BYTES:
                buffer.close()
                os.remove(file_location)
                raise HTTPException(
                    status_code=413,
                    detail="File too large. Max allowed size is 10MB",
                )
            buffer.write(chunk)

    task = process_document_task.delay(
        file_path=file_location,
        filename=safe_name,
        user_id=current_user.id,
    )

    doc_db = DocumentLog(filename=safe_name, user_id=current_user.id)
    session.add(doc_db)
    session.commit()
    session.refresh(doc_db)

    return {
        "status": "queued",
        "task_id": task.id,
        "filename": safe_name,
        "message": "File processing started in background.",
    }
