import hashlib
import json
from app.core.redis_client import redis_client

CACHE_TTL_CASUAL = 3600         # 1 Hour for casual chat
CACHE_TTL_FACTUAL = 86400 * 7   # 7 Days for facts


class ResponseCache:
    def __init__(self):
        self.redis = redis_client

    def _generate_key(self, user_id: str, query: str, intent: str) -> str:
        clean_query = query.strip().lower()
        raw_string = f"{user_id}:{intent}:{clean_query}"
        query_hash = hashlib.sha256(raw_string.encode()).hexdigest()
        return f"cache:response:{query_hash}"

    def get_cached_response(self, user_id: str, query: str, intent: str):
        if not self.redis:
            return None
        try:
            key = self._generate_key(user_id, query, intent)
            cached_data = self.redis.get(key)
            if cached_data:
                return json.loads(cached_data)
            return None
        except Exception:
            return None

    def save_response(self, user_id: str, query: str, intent: str, response: str):
        if not self.redis:
            return
        try:
            key = self._generate_key(user_id, query, intent)
            ttl = CACHE_TTL_FACTUAL if intent == "factual" else CACHE_TTL_CASUAL
            data = {"response": response, "cached_at": "just_now", "intent": intent}
            self.redis.setex(key, ttl, json.dumps(data))
        except Exception:
            pass
