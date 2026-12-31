from collections import defaultdict
from datetime import datetime, timedelta
import json
import os
import redis

# Connect to Redis — gracefully fall back to in-memory store if not running locally
try:
    redis_url = os.getenv("REDIS_URL", "redis://127.0.0.1:6379/0")
    r = redis.Redis.from_url(
        redis_url,
        decode_responses=True,
        socket_connect_timeout=2,
    )
    r.ping()
    redis_client = r
    print("[cache] Redis connected")
except Exception:
    redis_client = None
    r = None
    print("[cache] Redis not available — falling back to in-memory state")

# In-memory fallback stores (used only when Redis is unavailable)
_local_kv: dict[str, tuple[str, datetime]] = {}
_local_rate_limits: dict[str, list[datetime]] = defaultdict(list)


def get_chat_history(user_id: int | str, limit: int = 6):
    if not r:
        return []
    try:
        key = f"chat:{user_id}"
        history = r.lrange(key, 0, -1)
        return [json.loads(msg) for msg in history][-limit:]
    except Exception:
        return []


def add_message_to_history(user_id: int | str, role: str, content: str):
    if not r:
        return
    try:
        key = f"chat:{user_id}"
        message = json.dumps({"role": role, "content": content})
        r.rpush(key, message)
        r.ltrim(key, -20, -1)
        r.expire(key, 86400)
    except Exception:
        pass


def set_ephemeral_json(namespace: str, key: str, value: dict, ttl_seconds: int = 600) -> None:
    full_key = f"aitwin:{namespace}:{key}"
    serialized = json.dumps(value, default=str)
    if r:
        try:
            r.setex(full_key, ttl_seconds, serialized)
            return
        except Exception:
            pass
    _local_kv[full_key] = (serialized, datetime.utcnow() + timedelta(seconds=ttl_seconds))


def get_ephemeral_json(namespace: str, key: str) -> dict | None:
    full_key = f"aitwin:{namespace}:{key}"
    if r:
        try:
            raw = r.get(full_key)
            return json.loads(raw) if raw else None
        except Exception:
            pass
    entry = _local_kv.get(full_key)
    if not entry:
        return None
    raw, expires_at = entry
    if datetime.utcnow() > expires_at:
        _local_kv.pop(full_key, None)
        return None
    return json.loads(raw)


def delete_ephemeral_json(namespace: str, key: str) -> None:
    full_key = f"aitwin:{namespace}:{key}"
    if r:
        try:
            r.delete(full_key)
            return
        except Exception:
            pass
    _local_kv.pop(full_key, None)


def check_rate_limit(identifier: str, window_seconds: int, max_requests: int) -> bool:
    """Returns True if allowed, False if rate limit exceeded."""
    full_key = f"aitwin:rl:{identifier}"
    if r:
        try:
            count = r.incr(full_key)
            if count == 1:
                r.expire(full_key, window_seconds)
            return count <= max_requests
        except Exception:
            pass
    now = datetime.utcnow()
    window_start = now - timedelta(seconds=window_seconds)
    recent = [ts for ts in _local_rate_limits.get(full_key, []) if ts > window_start]
    if len(recent) >= max_requests:
        _local_rate_limits[full_key] = recent
        return False
    recent.append(now)
    _local_rate_limits[full_key] = recent
    return True
