# Security Audit & Remediation Status

Original audit: 2026-02-27  
Last updated: 2026-12-19  
Scope: `backend/` + `frontend/` repository review

## Remediation Summary

### Original Findings (2026-02-27)

1. **[Resolved — Critical] Hardcoded JWT signing secret**
   - **Where:** `backend/app/core/security.py`
   - **Fix:** Reads `SECRET_KEY` exclusively from the environment and raises `RuntimeError` at startup when missing.

2. **[Resolved — Critical] Password hash exposed in API responses**
   - **Where:** `backend/app/core/deps.py`, `backend/app/routers/auth.py`
   - **Fix:** Added `UserPublic` response DTO and `to_user_public(...)` mapper; `hashed_password` is never returned in API responses.

3. **[Resolved — Critical] Outbound TLS verification disabled**
   - **Where:** `backend/app/core/deps.py`, `backend/app/ingestion/whatsapp_gateway.py`
   - **Fix:** Removed `verify=False`; all outbound `httpx.AsyncClient()` calls verify TLS certificates by default.

4. **[Resolved — High] Insecure OTP generation and missing brute-force protections**
   - **Where:** `backend/app/routers/auth.py`, `backend/app/core/deps.py`
   - **Fix:** Uses `secrets.randbelow(1_000_000)`, constant-time `hmac.compare_digest`, per-email/username rate limiting (`enforce_otp_rate_limit`: 5 requests / 300s), and max attempt lockout (`OTP_MAX_VERIFY_ATTEMPTS = 5`).

5. **[Resolved — High] Plaintext password stored in server memory during signup OTP flow**
   - **Where:** `backend/app/routers/auth.py`
   - **Fix:** Hashes passwords immediately with `get_password_hash(...)` (bcrypt) before writing ephemeral OTP state with 10-minute TTL.

6. **[Resolved — High] Unbounded file upload can cause DoS / parser abuse**
   - **Where:** `backend/app/core/deps.py`, `backend/app/routers/workspace.py`
   - **Fix:** Enforces `MAX_UPLOAD_SIZE_BYTES` (10 MB), `ALLOWED_UPLOAD_EXTENSIONS` (`.pdf`, `.txt`), and `ALLOWED_UPLOAD_CONTENT_TYPES` (`application/pdf`, `text/plain`).

7. **[Resolved — Medium] Sensitive runtime configuration exposure endpoint**
   - **Where:** `backend/main.py`
   - **Fix:** `GET /setup/requirements` returns HTTP `404` when `ENVIRONMENT=production` unless `ENABLE_SETUP_ENDPOINT=true` is explicitly set, and returns boolean readiness flags only (no internal URLs or secrets).

8. **[Resolved — Medium] Access token stored in browser storage**
   - **Where:** `backend/app/core/deps.py`, `backend/app/routers/auth.py`, `frontend/src/lib/api.ts`, `frontend/src/lib/auth.ts`
   - **Fix:** `/token`, `/auth/demo`, and `/auth/verify-login-otp` now issue `HttpOnly`, `SameSite=Lax` cookies (`Secure` in production), `get_current_user` accepts Bearer or cookie auth, `POST /auth/logout` clears the cookie, and frontend requests include `credentials: "include"`. `sessionStorage` remains only as a tab-scoped fallback for cross-origin local dev.

9. **[Resolved — Medium] Broad CORS policy with credentials enabled**
   - **Where:** `backend/main.py`
   - **Fix:** Explicit `CORS_ALLOW_ORIGINS` allowlist with restricted methods (`GET, POST, PUT, PATCH, DELETE, OPTIONS`) and headers (`Authorization, Content-Type, X-Telegram-Bot-Api-Secret-Token`).

10. **[Resolved — Medium] In-memory OTP state is not durable or centralized**
    - **Where:** `backend/app/routers/auth.py`, `backend/app/core/redis_client.py`
    - **Fix:** Uses Redis-backed `set_ephemeral_json` / `get_ephemeral_json` / `delete_ephemeral_json` with TTL (graceful in-memory fallback for local dev/tests when Redis is absent).

11. **[Resolved — Low] MD5 used in cache key generation**
    - **Where:** `backend/app/core/cache.py`
    - **Fix:** Replaced `hashlib.md5` with `hashlib.sha256`.

12. **[Resolved — Low] Development server settings present in runtime path**
    - **Where:** `backend/main.py`
    - **Fix:** `uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)`.

---

### Newly Identified & Remediated Findings (2026-12-19)

13. **[Resolved — Critical] Arbitrary code execution via `PythonREPL` agent tool**
    - **Where:** `backend/app/core/tools.py`
    - **Evidence:** The LangGraph agent previously exposed `PythonREPL`, allowing prompt-injected messages to execute arbitrary Python on the server.
    - **Fix:** Removed `PythonREPL` entirely and replaced it with `safe_calculator` backed by an AST-allowlisted evaluator (`safe_eval_math`: numeric constants + `+ - * / // % ** ()`, max length 200, exponent magnitude cap 1000).

14. **[Resolved — High] Cross-tenant vector memory leakage in `search_my_notes`**
    - **Where:** `backend/app/core/tools.py`, `backend/app/core/llm.py`, `backend/app/routers/chat.py`, `backend/app/services/telegram_processing.py`
    - **Evidence:** Vector similarity search previously lacked per-user scoping inside the tool execution context.
    - **Fix:** Bound `search_my_notes` via closure inside `get_all_tools(user_id)` enforcing `filter={"user_id": user_id}`, and threaded `user_id` through `AgentState`, `generate_answer(...)`, and all callers.

15. **[Resolved — High] Fail-open WhatsApp webhook signature check when secret is missing**
    - **Where:** `backend/app/ingestion/whatsapp_gateway.py`
    - **Fix:** `verify_whatsapp_signature(...)` now **fails closed** (`return False`) whenever `WHATSAPP_APP_SECRET` is unset and `ENVIRONMENT=production`, while continuing HMAC-SHA256 `hmac.compare_digest` verification whenever a secret is set.

16. **[Resolved — Medium] External LLM tracing enabled by default (privacy risk)**
    - **Where:** `backend/.env.example`, `backend/.env`
    - **Fix:** Defaulted `LANGCHAIN_TRACING_V2=false` so decrypted prompts and user conversations are not shipped to third-party tracing services by default.

17. **[Resolved — Medium] Multi-task extraction persistence bug**
    - **Where:** `backend/app/core/extractor.py`
    - **Fix:** Corrected loop indentation so `session.add(new_task)` runs for every extracted task rather than only the last item in `extraction.tasks`.

18. **[Resolved — Low] Unified OTP email provider fallback**
    - **Where:** `backend/app/core/email_service.py`
    - **Fix:** Added unified `send_otp_email(to_email, otp)` supporting Brevo HTTP API, standard SMTP, and non-production console fallback (production fails closed if neither provider is configured).

19. **[Resolved — High] Password hashing upgraded to Argon2id**
    - **Where:** `backend/app/core/security.py`, `backend/app/routers/auth.py`
    - **Fix:** New hashes use Argon2id (`argon2-cffi`); legacy bcrypt hashes verify seamlessly and transparently rehash to Argon2id on login.

20. **[Resolved — High] Role-Based Access Control (RBAC) & global IP rate limiting**
    - **Where:** `backend/app/models.py`, `backend/app/core/deps.py`, `backend/app/core/middleware.py`, `backend/main.py`
    - **Fix:** Added `role` column on `User`, `require_role(...)` dependency (`403` on unauthorized access, enforced on `/admin/metrics`), and pure-ASGI `GlobalRateLimitMiddleware` (120 req/min/IP by default, Redis-backed with in-memory fallback).

21. **[Resolved — Medium] SQL identifier validation & defense-in-depth**
    - **Where:** `backend/app/database.py`
    - **Fix:** Validated dynamic DDL table/column names against `^[a-zA-Z_][a-zA-Z0-9_]*$`; all application queries remain parameterized via SQLModel/SQLAlchemy.

---

## Verification Checklist

- [x] Replace hardcoded `SECRET_KEY` with env var and startup validation (`backend/app/core/security.py`).
- [x] Add `UserPublic` response model and update auth/user endpoints (`backend/app/core/deps.py`, `backend/app/routers/auth.py`).
- [x] Remove `verify=False` from `httpx.AsyncClient` (`backend/app/core/deps.py`).
- [x] Add per-route rate limiter and lockout for OTP endpoints (`backend/app/core/deps.py`, `backend/app/routers/auth.py`).
- [x] Add max upload size + content-type checks (`backend/app/core/deps.py`, `backend/app/routers/workspace.py`).
- [x] Disable `/setup/requirements` in production (`backend/main.py`).
- [x] Remove `PythonREPL` RCE vector and replace with AST-allowlisted `safe_calculator` (`backend/app/core/tools.py`).
- [x] Enforce `user_id` Pinecone filter in `search_my_notes` (`backend/app/core/tools.py`, `backend/app/core/llm.py`).
- [x] Fail closed on missing `WHATSAPP_APP_SECRET` in production (`backend/app/ingestion/whatsapp_gateway.py`).
- [x] Disable `LANGCHAIN_TRACING_V2` by default (`backend/.env.example`, `backend/.env`).
- [x] Replace MD5 with SHA-256 in response cache keying (`backend/app/core/cache.py`).
- [x] Issue `HttpOnly`, `SameSite=Lax` (`Secure` in prod) auth cookies with `POST /auth/logout` (`backend/app/core/deps.py`, `backend/app/routers/auth.py`, `frontend/src/lib/api.ts`).
- [x] Upgrade password hashing to Argon2id with automatic legacy bcrypt rehash (`backend/app/core/security.py`).
- [x] Enforce RBAC (`require_role("admin")`) on `/admin/metrics` (`backend/app/core/deps.py`, `backend/main.py`).
- [x] Enable global per-IP rate limiting middleware (`backend/app/core/middleware.py`).
