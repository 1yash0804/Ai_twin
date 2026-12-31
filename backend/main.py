from dotenv import load_dotenv

load_dotenv()

import asyncio
import contextlib
from contextlib import asynccontextmanager
import logging
import os

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from app.core.circuit_breaker import groq_circuit_breaker
from app.core.deps import get_current_user, require_role
from app.core.middleware import (
    CompressionMiddleware,
    GlobalRateLimitMiddleware,
    ObservabilityMiddleware,
)
from app.core.observability import latency_tracker, setup_opentelemetry
from app.database import create_db_and_tables, engine
from app.jobs.purge import start_purge_scheduler
from app.models import User
from app.pipeline.runner import process_pipeline_message
from app.queue.in_memory import message_queue
from app.routers import auth, channels, chat, personal_chats, personalization, vault, workspace
from app.services.telethon_manager import telethon_manager

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("ai_twin.main")

UPLOAD_DIR = "/tmp/temp_uploads" if os.getenv("VERCEL") else "temp_uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)
ENABLE_TELEGRAM_POLLING = os.getenv("ENABLE_TELEGRAM_POLLING", "false").lower() == "true"
RUN_BACKGROUND_WORKERS = os.getenv(
    "RUN_BACKGROUND_WORKERS",
    "false" if os.getenv("VERCEL") else "true",
).lower() == "true"


async def pipeline_worker_loop():
    """Continuously consumes normalized messages from the queue and runs the pipeline."""
    while True:
        msg = await message_queue.consume()
        try:
            with Session(engine) as worker_session:
                result = process_pipeline_message(msg, worker_session)
                logger.info("Pipeline processed message_id=%s", result.message_id)
        except Exception as exc:
            logger.exception("Pipeline worker failure: %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_db_and_tables()
    print("Database connected & Tables created")
    background_tasks: list[asyncio.Task] = []
    if RUN_BACKGROUND_WORKERS:
        start_purge_scheduler()
        background_tasks.append(asyncio.create_task(pipeline_worker_loop()))
        if ENABLE_TELEGRAM_POLLING:
            background_tasks.append(asyncio.create_task(channels.telegram_polling_loop()))
        await telethon_manager.restore_all_sessions()
    try:
        yield
    finally:
        await telethon_manager.shutdown_all()
        for task in background_tasks:
            task.cancel()
        if background_tasks:
            with contextlib.suppress(asyncio.CancelledError):
                await asyncio.gather(*background_tasks)


app = FastAPI(title="TwinLabs AI Twin Backend", lifespan=lifespan)

raw_cors_origins = os.getenv(
    "CORS_ALLOW_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000",
)
cors_origins = [origin.strip() for origin in raw_cors_origins.split(",") if origin.strip()]

# Middleware execution order (outermost added last):
# Observability -> CORS -> GlobalRateLimit -> Compression -> Route handler
app.add_middleware(CompressionMiddleware, minimum_size=512)
app.add_middleware(GlobalRateLimitMiddleware, window_seconds=60)
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-Telegram-Bot-Api-Secret-Token",
        "Idempotency-Key",
        "X-Request-ID",
    ],
    expose_headers=[
        "X-Total-Count",
        "X-Limit",
        "X-Offset",
        "X-Request-ID",
        "X-Response-Time-Ms",
        "X-Idempotent-Replay",
        "X-RateLimit-Limit",
    ],
)
app.add_middleware(ObservabilityMiddleware)
setup_opentelemetry(app)

# Register modular API routers
app.include_router(auth.router)
app.include_router(workspace.router)
app.include_router(chat.router)
app.include_router(vault.router)
app.include_router(personalization.router)
app.include_router(channels.router)
app.include_router(personal_chats.router)


@app.get("/")
def root():
    return {
        "service": "twinlabs",
        "status": "active",
        "health": "/health",
        "docs": "/docs",
    }


@app.get("/health")
def health_check():
    return {
        "status": "active",
        "mode": "groq",
        "service": "twinlabs",
        "stateless_api_only": not RUN_BACKGROUND_WORKERS,
    }


@app.get("/metrics")
def get_metrics(current_user: User = Depends(get_current_user)):
    """Authenticated runtime latency (p50/p95/p99) and circuit breaker status."""
    return {
        "latency": latency_tracker.snapshot(),
        "circuit_breakers": [groq_circuit_breaker.status()],
    }


@app.get("/admin/metrics")
def get_admin_metrics(admin_user: User = Depends(require_role("admin"))):
    """RBAC-protected admin observability endpoint."""
    return {
        "requested_by": admin_user.username,
        "latency": latency_tracker.snapshot(),
        "circuit_breakers": [groq_circuit_breaker.status()],
    }


@app.get("/setup/requirements")
def setup_requirements():
    """Returns runtime configuration readiness (disabled in production unless explicitly enabled)."""
    if (
        os.getenv("ENVIRONMENT", "development").lower() == "production"
        and os.getenv("ENABLE_SETUP_ENDPOINT", "false").lower() != "true"
    ):
        raise HTTPException(status_code=404, detail="Not found")
    return {
        "backend": {
            "secret_key": bool(os.getenv("SECRET_KEY")),
            "database_url": bool(os.getenv("DATABASE_URL")),
            "cors_allow_origins_configured": bool(os.getenv("CORS_ALLOW_ORIGINS")),
            "run_background_workers": RUN_BACKGROUND_WORKERS,
        },
        "auth_otp": {
            "brevo_api_key": bool(os.getenv("BREVO_API_KEY")),
            "smtp_host": bool(os.getenv("SMTP_HOST")),
        },
        "llm": {
            "groq_api_key": bool(os.getenv("GROQ_API_KEY")),
            "tavily_api_key": bool(os.getenv("TAVILY_API_KEY")),
        },
        "extraction": {
            "redis_configured": bool(os.getenv("REDIS_URL")),
            "pinecone_api_key": bool(os.getenv("PINECONE_API_KEY")),
            "pinecone_index_configured": bool(os.getenv("PINECONE_INDEX")),
        },
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
