from datetime import datetime, timezone
import gzip
import json
import logging
import os
import time
import uuid

import brotli

from app.core.observability import latency_tracker
from app.core.redis_client import check_rate_limit

http_logger = logging.getLogger("ai_twin.http")


def _get_header(headers: list[tuple[bytes, bytes]], name: bytes) -> str:
    lower = name.lower()
    for k, v in headers:
        if k.lower() == lower:
            return v.decode("latin-1")
    return ""


def _set_header(headers: list[tuple[bytes, bytes]], name: bytes, value: bytes) -> list[tuple[bytes, bytes]]:
    lower = name.lower()
    filtered = [(k, v) for k, v in headers if k.lower() != lower]
    filtered.append((name, value))
    return filtered


class ObservabilityMiddleware:
    """Pure ASGI middleware emitting structured JSON logs, X-Request-ID, and p95 metrics."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        req_headers = scope.get("headers", [])
        request_id = _get_header(req_headers, b"x-request-id") or uuid.uuid4().hex
        path = scope.get("path", "")
        method = scope.get("method", "GET")
        start = time.perf_counter()
        status_code = 500

        async def send_wrapper(message):
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                duration_ms = (time.perf_counter() - start) * 1000.0
                headers = list(message.get("headers", []))
                headers = _set_header(headers, b"x-request-id", request_id.encode("latin-1"))
                headers = _set_header(headers, b"x-response-time-ms", f"{duration_ms:.2f}".encode("latin-1"))
                message = {**message, "headers": headers}
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            duration_ms = (time.perf_counter() - start) * 1000.0
            latency_tracker.record(f"{method} {path}", status_code, duration_ms)
            http_logger.info(
                json.dumps(
                    {
                        "ts": datetime.now(timezone.utc).isoformat(),
                        "level": "INFO",
                        "request_id": request_id,
                        "method": method,
                        "path": path,
                        "status": status_code,
                        "duration_ms": round(duration_ms, 2),
                    }
                )
            )


class GlobalRateLimitMiddleware:
    """Pure ASGI per-IP rate limiter backed by Redis (with in-memory fallback)."""

    def __init__(self, app, window_seconds: int = 60):
        self.app = app
        self.window_seconds = window_seconds

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        if path == "/health" or scope.get("method") == "OPTIONS":
            await self.app(scope, receive, send)
            return

        max_requests = int(os.getenv("GLOBAL_RATE_LIMIT_MAX", "120"))
        headers = scope.get("headers", [])
        forwarded = _get_header(headers, b"x-forwarded-for")
        client_ip = (
            forwarded.split(",")[0].strip()
            if forwarded
            else (scope.get("client")[0] if scope.get("client") else "unknown")
        )

        allowed = check_rate_limit(
            identifier=f"global:{client_ip}",
            window_seconds=self.window_seconds,
            max_requests=max_requests,
        )
        if not allowed:
            body = json.dumps({"detail": "Rate limit exceeded. Please slow down."}).encode("utf-8")
            resp_headers = [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode("latin-1")),
                (b"retry-after", str(self.window_seconds).encode("latin-1")),
                (b"x-ratelimit-limit", str(max_requests).encode("latin-1")),
            ]
            await send({"type": "http.response.start", "status": 429, "headers": resp_headers})
            await send({"type": "http.response.body", "body": body})
            return

        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                resp_headers = _set_header(
                    list(message.get("headers", [])),
                    b"x-ratelimit-limit",
                    str(max_requests).encode("latin-1"),
                )
                message = {**message, "headers": resp_headers}
            await send(message)

        await self.app(scope, receive, send_wrapper)


class CompressionMiddleware:
    """
    Pure ASGI Brotli / Gzip response compressor.
    Explicitly bypasses text/event-stream so SSE streaming stays real-time.
    """

    def __init__(self, app, minimum_size: int = 512):
        self.app = app
        self.minimum_size = minimum_size

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        req_headers = scope.get("headers", [])
        accept_encoding = _get_header(req_headers, b"accept-encoding").lower()
        encoding: str | None = None
        if "br" in accept_encoding:
            encoding = "br"
        elif "gzip" in accept_encoding:
            encoding = "gzip"

        if not encoding or scope.get("method") == "HEAD":
            await self.app(scope, receive, send)
            return

        start_message = None
        body_chunks: list[bytes] = []
        passthrough = False

        async def send_wrapper(message):
            nonlocal start_message, passthrough
            if message["type"] == "http.response.start":
                headers = message.get("headers", [])
                content_type = _get_header(headers, b"content-type").lower()
                already_encoded = bool(_get_header(headers, b"content-encoding"))
                if already_encoded or "text/event-stream" in content_type or message["status"] < 200 or message["status"] in (204, 304):
                    passthrough = True
                    await send(message)
                else:
                    start_message = message
                return

            if message["type"] == "http.response.body":
                if passthrough:
                    await send(message)
                    return

                chunk = message.get("body", b"")
                if chunk:
                    body_chunks.append(chunk)
                if message.get("more_body", False):
                    return

                raw_body = b"".join(body_chunks)
                headers = list(start_message.get("headers", [])) if start_message else []
                if len(raw_body) >= self.minimum_size:
                    compressed = (
                        brotli.compress(raw_body, quality=4)
                        if encoding == "br"
                        else gzip.compress(raw_body, compresslevel=5)
                    )
                    if len(compressed) < len(raw_body):
                        raw_body = compressed
                        headers = _set_header(headers, b"content-encoding", encoding.encode("latin-1"))
                        headers = _set_header(headers, b"vary", b"Accept-Encoding")
                headers = _set_header(headers, b"content-length", str(len(raw_body)).encode("latin-1"))
                assert start_message is not None
                await send({**start_message, "headers": headers})
                await send({"type": "http.response.body", "body": raw_body, "more_body": False})

        await self.app(scope, receive, send_wrapper)
