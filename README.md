# TwinLabs

> A **local-first, zero-knowledge AI Twin** that listens across **Telegram** and **WhatsApp**, extracts tasks, deadlines, and long-term memories (in messy English & Hinglish), drafts replies in your style, and keeps sensitive context sealed inside your browser.

---

## Try It in One Click & Product Videos

- **1-Click Live Demo:** Click **Try 1-Click Live Demo** on the landing page (`/`) or `/login` (`POST /auth/demo`). It idempotently provisions a pre-seeded recruiter workspace (`demo_recruiter`) with 3 Telegram groups, 5 tasks with due dates, 6 memories, 7 days of activity metrics, 2 pending draft replies, and style samples.
- **30s Product Intro Video:** [`frontend/public/videos/twinlabs-intro-30s.mp4`](frontend/public/videos/twinlabs-intro-30s.mp4) (accessible via **Watch 30s Demo** in the landing hero).
- **36s Telegram & WhatsApp Setup Guide:** [`frontend/public/videos/twinlabs-connect-guide-36s.mp4`](frontend/public/videos/twinlabs-connect-guide-36s.mp4) (accessible via **36s Setup Guide** inside `/dashboard/telegram`).

---

## Architecture

```mermaid
flowchart TD
    TG["Telegram Bot API (Webhook / Polling + my_chat_member)"] --> CH["FastAPI Channels Router (/webhook/telegram, /webhook/whatsapp)"]
    WA["WhatsApp Cloud API (HMAC-SHA256 + Voice Notes)"] --> CH
    CH --> PIPE["Async Queue & Extraction Pipeline (Groq qwen/qwen3.8-27b + Whisper)"]
    PIPE -->|"Vault Enabled"| RELAY["Encrypted Relay (RSA-OAEP-256 + AES-256-GCM)"]
    PIPE -->|"Standard Mode"| DB[("SQLModel DB (SQLite / Postgres) + Pinecone Vector Store")]
    RELAY -->|"GET /me/vault/pending -> POST /ack wipe"| FE["Next.js 16 Dashboard (Client Decrypt + BM25 Context Ranker)"]
    DB --> API["Modular FastAPI Routers (auth, workspace, chat, vault, personalization, channels)"]
    API -->|"POST /chat/stream (SSE)"| FE
    API -->|"POST /chat/ (LangGraph + Tenant-Isolated Tools)"| LG["LangGraph Agent (safe_calculator, user-scoped search_my_notes, Tavily)"]
    FE -->|"Google Calendar Quick-Add"| GCAL["Calendar Event URL"]
```

---

## Measured Extraction Evaluation

Measured directly against `backend/evals/dataset.json` (30 messy English + Hinglish chat messages & negative controls), stored in [`backend/evals/latest_report.md`](backend/evals/latest_report.md):

| Mode | Task F1 (P / R) | Deadline F1 (P / R) | Memory F1 (P / R) | Neg FPR | Valid JSON | p50 / p95 Latency |
|---|---|---|---|---|---|---|
| `offline` | **0.96** (1.00 / 0.92) | **0.96** (0.93 / 1.00) | **1.00** (1.00 / 1.00) | 0% | 100% | 0.00ms / 0.02ms |
| `groq (qwen/qwen3.8-27b)` | **0.96** (0.93 / 1.00) | **0.96** (0.93 / 1.00) | **1.00** (1.00 / 1.00) | 0% | 100% | 6895.83ms / 7597.53ms |

*Note: Groq batch p50/p95 reflects sequential API calls under free-tier throttling across 30 consecutive messages (single-call warm latency was ~766 ms).*

Reproduce locally:

```bash
cd backend
python evals/eval_extraction.py --mode offline
python evals/eval_extraction.py --mode groq
```

---

## Repository Structure

```text
ai_twin/
├── .github/workflows/ci.yml        # Backend pytest + offline eval, Frontend tsc + eslint + build
├── README.md
├── SECURITY_AUDIT.md               # Audit findings & verified remediations (#1–#18)
├── backend/
│   ├── main.py                     # FastAPI entrypoint (CORS, lifespan, /health, router registration)
│   ├── requirements.txt
│   ├── .env.example
│   ├── app/
│   │   ├── models.py               # SQLModel schema (User, Task, Memory, EncryptedRelayItem, Drafts, ...)
│   │   ├── database.py
│   │   ├── tasks.py                # Celery document ingestion task
│   │   ├── routers/
│   │   │   ├── auth.py             # /users/, /token, OTP flows, POST /auth/demo
│   │   │   ├── channels.py         # Telegram 1-click pairing, my_chat_member auto-sync, WhatsApp webhooks
│   │   │   ├── chat.py             # POST /chat/ (LangGraph) + POST /chat/stream (SSE)
│   │   │   ├── personalization.py  # LoRA metadata, style samples, draft-and-approve queue
│   │   │   ├── vault.py            # Zero-knowledge public-key registration, pending relay, ack wipe
│   │   │   └── workspace.py        # 7-day /me/stats daily_series, tasks, memories, profile, upload
│   │   ├── core/
│   │   │   ├── deps.py             # Shared auth, UserPublic mapper, rate limiting, Telegram HTTP client
│   │   │   ├── llm.py              # Groq routing (GROQ_MODEL, default qwen/qwen3.8-27b), stream_answer
│   │   │   ├── tools.py            # AST-allowlisted safe_calculator + tenant-isolated search_my_notes
│   │   │   ├── vault_crypto.py     # RSA-OAEP-256 + AES-256-GCM hybrid encryption helpers
│   │   │   ├── email_service.py    # Unified Brevo API / SMTP / dev-console OTP sender
│   │   │   ├── extractor.py        # Multi-task structured extraction helper
│   │   │   ├── cache.py            # SHA-256 keyed Redis response cache
│   │   │   └── security.py         # bcrypt hashing & env-only HS256 JWT
│   │   ├── ingestion/              # Telegram & fail-closed HMAC WhatsApp normalizers
│   │   ├── pipeline/               # Deterministic offline parser & pipeline runner
│   │   ├── jobs/purge.py           # Idempotent APScheduler hourly purge + daily digest
│   │   └── services/               # Telegram processing & style retrieval
│   ├── tests/
│   │   ├── conftest.py             # Isolated SQLite DB, session TestClient, external email disabled
│   │   ├── test_security_and_vault.py
│   │   └── test_channels_and_demo.py
│   └── evals/
│       ├── dataset.json            # 30 English + Hinglish benchmark cases
│       ├── eval_extraction.py      # offline / groq / both evaluator
│       └── latest_report.md
└── frontend/
    ├── package.json
    ├── public/videos/
    │   ├── twinlabs-intro-30s.mp4
    │   └── twinlabs-connect-guide-36s.mp4
    └── src/
        ├── app/                    # Marketing (/), Auth (/login, /signup), Dashboard (/dashboard/*)
        ├── components/             # 3D Scroll/Launch stages, VideoModal, TelegramGroupPicker
        └── lib/                    # api.ts (SSE streaming + loginDemo), vault.ts (local BM25), auth.ts
```

---

## Security & Privacy Highlights

Full details and checklist live in [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md). Key controls implemented and tested:

- **Zero RCE surface:** Removed `PythonREPL` from the LangGraph agent and replaced it with an AST-allowlisted `safe_calculator` (numeric constants and arithmetic operators only, exponent magnitude capped at 1000).
- **Strict multi-tenant isolation:** `search_my_notes` binds `user_id` via closure inside `get_all_tools(user_id)` and enforces Pinecone metadata filtering (`filter={"user_id": user_id}`); task/memory CRUD endpoints scope every query to the authenticated user.
- **Zero-knowledge relay vault:** RSA-OAEP-256 + AES-256-GCM hybrid encryption with minimum 2048-bit key validation and immediate server-side ciphertext deletion on `POST /me/vault/ack`.
- **Fail-closed channel webhooks:** Telegram checks `X-Telegram-Bot-Api-Secret-Token`; WhatsApp validates `X-Hub-Signature-256` with `hmac.compare_digest` and rejects unsigned requests in `production` when `WHATSAPP_APP_SECRET` is unset.
- **Auth & upload hardening:** Env-required `SECRET_KEY`, `UserPublic` DTO (never exposes `hashed_password`), `secrets.randbelow` OTPs hashed/stored with TTL, 5 req/300s rate limit and 5-attempt lockout, 10 MB `.pdf`/`.txt` upload caps, `LANGCHAIN_TRACING_V2=false` by default, SHA-256 cache keys, and TLS verification enabled everywhere.
- **Auth & session hardening:** Argon2id password hashing with transparent legacy bcrypt upgrade on login, `HttpOnly` + `SameSite=Lax` (`Secure` in production) auth cookies + `POST /auth/logout`, RBAC (`require_role("admin")` on `/admin/metrics`), global per-IP rate limiting (120 req/min/IP), env-required `SECRET_KEY`, `UserPublic` DTO, `secrets.randbelow` OTPs with rate limits & lockout, 10 MB `.pdf`/`.txt` upload caps, `LANGCHAIN_TRACING_V2=false` by default, SHA-256 cache keys, and SQL identifier validation on migrations.

---

## Quick Start (Local)

### 1. Backend

```bash
cd backend
cp .env.example .env   # Fill in SECRET_KEY and GROQ_API_KEY (and optional Telegram/WhatsApp/Redis vars)
python -m venv ../venv
# Windows: ..\venv\Scripts\activate  |  macOS/Linux: source ../venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

- Frontend: `http://localhost:3000`
- Backend: `http://127.0.0.1:8000` (health check: `GET /health`)
- *Testing against a custom frontend port (e.g., `3099`)?* Add `http://localhost:3099` to `CORS_ALLOW_ORIGINS` in `backend/.env`.

### 3. Tests & Evals

```bash
- **Backend automated test suite (15 tests: security, vault, multi-tenancy, OTP, Telegram, WhatsApp, demo, Argon2id, HttpOnly cookies, RBAC, pagination, stats caching, Brotli, rate limit, idempotency, circuit breaker, backups)**
cd backend
pytest -v

# Extraction quality evaluation
python evals/eval_extraction.py --mode offline

# Frontend checks
cd ../frontend
npx tsc --noEmit
npm run build
```

---

## Key API Endpoints

| Area | Endpoints |
|---|---|
| Public / Infra | `GET /health`, `GET /setup/requirements` *(404 in production unless enabled)* |
| Auth & Demo | `POST /users/`, `POST /token`, `POST /auth/demo`, `POST /auth/request-signup-otp`, `POST /auth/verify-signup-otp`, `POST /auth/request-login-otp`, `POST /auth/verify-login-otp` |
| Chat | `POST /chat/` *(LangGraph agent)*, `POST /chat/stream` *(SSE token streaming)* |
| Workspace | `GET /me/stats` *(includes 7-day `daily_series`)*, `GET /me/activities`, `GET/DELETE /me/memories`, `GET/POST/PATCH/DELETE /me/tasks`, `GET/PATCH /me/profile`, `DELETE /me/data`, `POST /upload-doc/` |
| Vault | `GET /me/vault/status`, `POST /me/vault/public-key`, `POST /me/vault/disable`, `GET /me/vault/pending`, `POST /me/vault/ack` |
| Personalization | `GET /me/lora`, `POST /me/lora/schedule`, `GET /me/lora/dataset`, `GET/POST/DELETE /me/style-samples`, `GET /me/drafts`, draft approve/reject, `GET/POST /me/auto-reply` |
| Channels | `GET /me/telegram/connect-link`, `GET /me/telegram/overview`, `GET/PATCH /me/telegram/chats`, `POST /webhook/telegram`, `GET/POST /webhook/whatsapp` |

---

## Production Deployment Guide

Recommended stack:

1. **Frontend (Vercel):** Set root directory to `frontend/`, `NEXT_PUBLIC_API_BASE_URL` to your deployed backend URL.
2. **Backend (Railway or Render):** Set root directory to `backend/`, start command `uvicorn main:app --host 0.0.0.0 --port $PORT`.
3. **Database (Neon Postgres):** Set `DATABASE_URL` to the Neon PostgreSQL connection string (`psycopg[binary]` is already included).
4. **Redis (Upstash):** Set `REDIS_URL` for durable OTP state, rate limiting, response caching, and optional Celery worker (`celery -A app.core.celery_app worker --loglevel=info`).
5. **Required production env vars:** `ENVIRONMENT=production`, `SECRET_KEY`, `DATABASE_URL`, `GROQ_API_KEY`, `GROQ_MODEL=qwen/qwen3.8-27b`, `CORS_ALLOW_ORIGINS` (your Vercel URL), `LANGCHAIN_TRACING_V2=false`, plus `TELEGRAM_BOT_TOKEN` / `TELEGRAM_WEBHOOK_SECRET` and `WHATSAPP_APP_SECRET` (enforced fail-closed in production) for live channels, and `BREVO_API_KEY` or `SMTP_*` for OTP emails.

CI runs automatically on pushes and pull requests via [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

### Production Infrastructure & 32-Item Hardening Stack

- **Fast:** Redis/ephemeral stats caching (`GET /me/stats`, 30s TTL + mutation invalidation), backward-compatible pagination (`?limit=&offset=` + `X-Total-Count`), pure-ASGI Brotli/Gzip compression (bypassing SSE), SQL `COUNT(*)` aggregations & DB indexes, AVIF/WebP image config (`next.config.ts`), and debounced search (`useDebounce`).
- **Secure:** Server-only API keys, global IP + OTP rate limiting, Argon2id hashing with legacy bcrypt migration, `HttpOnly` cookies, parameterized SQLModel queries + identifier validation, and RBAC (`require_role`).
- **Reliable:** Automated deploy health-check & rollback workflow ([`deploy_and_rollback.yml`](.github/workflows/deploy_and_rollback.yml)), rolling p50/p95/p99 latency tracker (`/metrics`, `/admin/metrics`), outbound/LLM/fetch timeouts, atomic gzipped DB backup script ([`backup_db.py`](backend/scripts/backup_db.py)), optional OpenTelemetry tracing (`OTEL_EXPORTER_OTLP_ENDPOINT`), structured JSON HTTP logs with `X-Request-ID`, and 15 integration tests.
- **Pretty:** Responsive layouts, `PageTransition` wrapper, skeleton loaders, empty states, optimistic UI with rollback on Tasks & Memory, and layout-shift-free skeletons.
- **Scalable:** Celery document queue + stateless API mode (`RUN_BACKGROUND_WORKERS=false`), multi-replica Docker Compose ([`docker-compose.prod.yml`](deploy/docker-compose.prod.yml)), Nginx `least_conn` load balancer ([`nginx.conf`](deploy/nginx.conf)), backend [`Dockerfile`](backend/Dockerfile), Groq `CircuitBreaker`, and `Idempotency-Key` support on `POST /me/tasks` and `POST /chat/`.
