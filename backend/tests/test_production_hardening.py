import gzip
import os
from pathlib import Path
import time

import bcrypt
import brotli
from sqlmodel import Session, select

from app.core.circuit_breaker import CircuitBreaker
from app.core.deps import AUTH_COOKIE_NAME
from app.core.redis_client import get_ephemeral_json
from app.core.security import get_password_hash, needs_password_rehash, verify_password
from app.database import engine
from app.models import Memory, Task, User
from scripts.backup_db import create_backup
from tests.conftest import register_and_login


def test_argon2id_hashing_and_legacy_bcrypt_upgrade(client):
    argon_hash = get_password_hash("SuperSecret123!")
    assert argon_hash.startswith("$argon2id$")
    assert verify_password("SuperSecret123!", argon_hash) is True
    assert verify_password("WrongPass!", argon_hash) is False
    assert needs_password_rehash(argon_hash) is False

    # Legacy bcrypt user transparently upgrades to Argon2id on login
    legacy_hash = bcrypt.hashpw(b"LegacyPass123!", bcrypt.gensalt()).decode()
    assert needs_password_rehash(legacy_hash) is True
    with Session(engine) as session:
        session.add(
            User(
                username="legacy_bcrypt_user",
                email="legacy@test.local",
                hashed_password=legacy_hash,
                is_active=True,
            )
        )
        session.commit()

    resp = client.post("/token", data={"username": "legacy_bcrypt_user", "password": "LegacyPass123!"})
    assert resp.status_code == 200
    assert AUTH_COOKIE_NAME in resp.cookies

    with Session(engine) as session:
        upgraded = session.exec(select(User).where(User.username == "legacy_bcrypt_user")).first()
        assert upgraded is not None
        assert upgraded.hashed_password.startswith("$argon2id$")


def test_httponly_cookie_auth_and_logout(client):
    resp = client.post("/auth/demo")
    assert resp.status_code == 200
    set_cookie_header = resp.headers.get("set-cookie", "").lower()
    assert AUTH_COOKIE_NAME.lower() in set_cookie_header
    assert "httponly" in set_cookie_header

    # Cookie-only authentication (no Authorization header)
    profile = client.get("/me/profile")
    assert profile.status_code == 200
    assert profile.json()["username"] == "demo_recruiter"
    assert profile.json()["role"] == "user"

    # Logout clears cookie
    out = client.post("/auth/logout")
    assert out.status_code == 200
    assert out.json()["status"] == "logged_out"


def test_rbac_admin_metrics_and_observability_headers(client):
    user_headers = register_and_login(client, "rbac_normal", "rbac_u@test.local")
    admin_headers = register_and_login(client, "rbac_admin", "rbac_a@test.local")

    # Normal user forbidden on /admin/metrics
    denied = client.get("/admin/metrics", headers=user_headers)
    assert denied.status_code == 403

    # Authenticated /metrics works and exposes latency stats + request ID headers
    metrics = client.get("/metrics", headers=user_headers)
    assert metrics.status_code == 200
    assert metrics.headers.get("X-Request-ID")
    assert metrics.headers.get("X-Response-Time-Ms")
    body = metrics.json()
    assert "p95_ms" in body["latency"]
    assert body["circuit_breakers"][0]["name"] == "groq_llm"

    # Promote admin and verify access
    with Session(engine) as session:
        admin = session.exec(select(User).where(User.username == "rbac_admin")).first()
        assert admin is not None
        admin.role = "admin"
        session.add(admin)
        session.commit()

    allowed = client.get("/admin/metrics", headers=admin_headers)
    assert allowed.status_code == 200
    assert allowed.json()["requested_by"] == "rbac_admin"
    assert "p95_ms" in allowed.json()["latency"]


def test_pagination_stats_caching_and_idempotency(client):
    headers = register_and_login(client, "paged_user", "paged@test.local")

    # Create 4 tasks including one idempotent retry
    t1 = client.post(
        "/me/tasks",
        headers={**headers, "Idempotency-Key": "idem-task-key-1"},
        json={"title": "Task 1", "description": "Desc 1"},
    )
    assert t1.status_code == 200
    assert "X-Idempotent-Replay" not in t1.headers

    t1_replay = client.post(
        "/me/tasks",
        headers={**headers, "Idempotency-Key": "idem-task-key-1"},
        json={"title": "Task 1", "description": "Desc 1"},
    )
    assert t1_replay.status_code == 200
    assert t1_replay.headers.get("X-Idempotent-Replay") == "true"
    assert t1_replay.json()["id"] == t1.json()["id"]

    for i in range(2, 5):
        client.post("/me/tasks", headers=headers, json={"title": f"Task {i}", "description": f"Desc {i}"})

    with Session(engine) as session:
        for i in range(3):
            session.add(Memory(user_id="paged_user", text=f"Memory note {i}", source="chat"))
        session.commit()

    # Pagination on tasks & memories
    paged_tasks = client.get("/me/tasks?limit=2&offset=1", headers=headers)
    assert paged_tasks.status_code == 200
    assert len(paged_tasks.json()) == 2
    assert paged_tasks.headers.get("X-Total-Count") == "4"
    assert paged_tasks.headers.get("X-Limit") == "2"
    assert paged_tasks.headers.get("X-Offset") == "1"

    paged_mems = client.get("/me/memories?limit=2&offset=0", headers=headers)
    assert paged_mems.status_code == 200
    assert len(paged_mems.json()) == 2
    assert paged_mems.headers.get("X-Total-Count") == "3"

    # Stats cached after GET, invalidated after creating a new task
    stats_1 = client.get("/me/stats", headers=headers)
    assert stats_1.status_code == 200
    assert stats_1.json()["tasks_extracted"] == 4
    assert get_ephemeral_json("stats", "paged_user") is not None

    client.post("/me/tasks", headers=headers, json={"title": "Task 5", "description": "Desc 5"})
    assert get_ephemeral_json("stats", "paged_user") is None

    stats_2 = client.get("/me/stats", headers=headers)
    assert stats_2.json()["tasks_extracted"] == 5

    # Verify DB holds exactly 5 tasks (idempotent retry didn't duplicate)
    with Session(engine) as session:
        count = len(session.exec(select(Task).where(Task.user_id == "paged_user")).all())
        assert count == 5


def test_brotli_compression_and_global_rate_limit(client):
    headers = register_and_login(client, "br_user", "br@test.local")
    for i in range(6):
        client.post(
            "/me/tasks",
            headers=headers,
            json={"title": f"Compressible task {i}", "description": "x" * 160},
        )

    resp = client.get("/me/tasks", headers={**headers, "Accept-Encoding": "br"})
    assert resp.status_code == 200
    assert resp.headers.get("content-encoding") == "br"
    # Verify payload is valid JSON (httpx decodes br automatically or raw decompresses)
    assert len(resp.json()) == 6
    assert brotli.compress(b"hello world" * 100)  # brotli import sanity check

    # Temporarily lower global rate limit to verify 429 behavior
    prev_limit = os.environ.get("GLOBAL_RATE_LIMIT_MAX")
    os.environ["GLOBAL_RATE_LIMIT_MAX"] = "2"
    try:
        from app.core import redis_client

        redis_client._local_rate_limits.clear()
        assert client.get("/me/profile", headers=headers).status_code == 200
        assert client.get("/me/profile", headers=headers).status_code == 200
        blocked = client.get("/me/profile", headers=headers)
        assert blocked.status_code == 429
        assert blocked.headers.get("retry-after")
    finally:
        if prev_limit is None:
            os.environ.pop("GLOBAL_RATE_LIMIT_MAX", None)
        else:
            os.environ["GLOBAL_RATE_LIMIT_MAX"] = prev_limit
        from app.core import redis_client

        redis_client._local_rate_limits.clear()


def test_circuit_breaker_state_transitions():
    cb = CircuitBreaker("test_svc", failure_threshold=2, recovery_timeout=0.05)
    assert cb.allow_request() is True
    cb.record_failure(RuntimeError("boom 1"))
    assert cb.status()["state"] == "closed"
    cb.record_failure(RuntimeError("boom 2"))
    assert cb.status()["state"] == "open"
    assert cb.allow_request() is False

    time.sleep(0.07)
    assert cb.allow_request() is True
    assert cb.status()["state"] == "half_open"
    cb.record_success()
    assert cb.status()["state"] == "closed"
    assert cb.status()["failure_count"] == 0


def test_sqlite_backup_script_creates_valid_gzip_archive(tmp_path: Path):
    db_path = engine.url.database
    assert db_path is not None
    archive = create_backup(database_url=f"sqlite:///{db_path}", output_dir=tmp_path, keep=3)
    assert archive.exists()
    assert archive.suffix == ".gz"
    with gzip.open(archive, "rb") as gz:
        header = gz.read(16)
    assert header.startswith(b"SQLite format 3")
