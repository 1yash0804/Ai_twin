import os
import re

from sqlalchemy import inspect, text
from sqlmodel import SQLModel, Session, create_engine

_IDENT_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")

# Prefer externally-provided database URLs (Neon/Postgres in production).
_default_db = (
    "sqlite:////tmp/database.db"
    if os.getenv("VERCEL")
    else "sqlite:///./database.db"
)
_raw_db_url = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or _default_db
if _raw_db_url.startswith("postgres://"):
    DATABASE_URL = _raw_db_url.replace("postgres://", "postgresql+psycopg://", 1)
elif _raw_db_url.startswith("postgresql://"):
    DATABASE_URL = _raw_db_url.replace("postgresql://", "postgresql+psycopg://", 1)
else:
    DATABASE_URL = _raw_db_url

# 2. The Engine
is_sqlite = DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}
engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=not is_sqlite,
)


def _add_column_if_missing(table_name: str, column_name: str, ddl: str):
    """Best-effort SQLite/Postgres schema patch with strict identifier validation."""
    if not _IDENT_RE.match(table_name) or not _IDENT_RE.match(column_name):
        raise ValueError(f"Unsafe SQL identifier: {table_name}.{column_name}")
    inspector = inspect(engine)
    if not inspector.has_table(table_name):
        return

    existing_columns = {column["name"] for column in inspector.get_columns(table_name)}
    if column_name in existing_columns:
        return

    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {ddl}"))


# 3. The Builder Function
# This looks at all your SQLModel classes (like User) and creates the tables.
def create_db_and_tables():
    SQLModel.metadata.create_all(engine)

    # Backward-compatible schema updates for existing databases.
    bool_false = "FALSE" if not is_sqlite else "0"
    bool_true = "TRUE" if not is_sqlite else "1"
    _add_column_if_missing("memory", "source", "source VARCHAR DEFAULT 'chat'")
    _add_column_if_missing("tasks", "title", "title VARCHAR")
    _add_column_if_missing("tasks", "priority", "priority VARCHAR DEFAULT 'medium'")
    _add_column_if_missing("tasks", "confidence_score", "confidence_score FLOAT DEFAULT 0.0")

    user_table = '"user"' if not is_sqlite else "user"
    for col, ddl in [
        ("display_name", "display_name VARCHAR"),
        ("persona_bio", "persona_bio TEXT"),
        ("bot_paused", f"bot_paused BOOLEAN DEFAULT {bool_false}"),
        ("daily_digest_enabled", f"daily_digest_enabled BOOLEAN DEFAULT {bool_true}"),
        ("privacy_consent_at", "privacy_consent_at TIMESTAMP"),
        ("telegram_chat_id", "telegram_chat_id VARCHAR"),
        ("telegram_connect_token", "telegram_connect_token VARCHAR"),
        ("telegram_connect_token_at", "telegram_connect_token_at TIMESTAMP"),
        ("whatsapp_phone", "whatsapp_phone VARCHAR"),
        ("vault_public_key_pem", "vault_public_key_pem TEXT"),
        ("vault_enabled", f"vault_enabled BOOLEAN DEFAULT {bool_false}"),
        ("role", "role VARCHAR DEFAULT 'user'"),
    ]:
        try:
            inspector = inspect(engine)
            if inspector.has_table("user"):
                existing = {c["name"] for c in inspector.get_columns("user")}
                if col not in existing:
                    with engine.begin() as conn:
                        conn.execute(text(f"ALTER TABLE {user_table} ADD COLUMN {ddl}"))
        except Exception:
            pass

    _add_column_if_missing("userchannelconfig", "draft_mode_enabled", f"draft_mode_enabled BOOLEAN DEFAULT {bool_true}")
    _add_column_if_missing("inboundmessage", "purged_at", "purged_at TIMESTAMP")
    _add_column_if_missing("inboundmessage", "raw_payload_purged", f"raw_payload_purged BOOLEAN DEFAULT {bool_false}")

    # Idempotent performance indexes for common tenant + recency queries
    for index_ddl in [
        "CREATE INDEX IF NOT EXISTS ix_memory_user_id ON memory (user_id)",
        "CREATE INDEX IF NOT EXISTS ix_memory_created_at ON memory (created_at)",
        "CREATE INDEX IF NOT EXISTS ix_tasks_created_at ON tasks (created_at)",
        "CREATE INDEX IF NOT EXISTS ix_inboundmessage_created_at ON inboundmessage (created_at)",
    ]:
        try:
            with engine.begin() as conn:
                conn.execute(text(index_ddl))
        except Exception:
            pass


# 4. The Session Generator
# This is for Dependency Injection. It gives a fresh database session
# for each request and closes it when done.
def get_session():
    with Session(engine) as session:
        yield session
