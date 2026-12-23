import json
import logging
from typing import Any
from pymongo.asynchronous.database import AsyncDatabase
from app.core.config import settings
from app.services.cache_service import get_cached, set_cached

logger = logging.getLogger(__name__)

try:
    import redis.asyncio as aioredis
except ImportError:  # pragma: no cover - optional dependency
    aioredis = None


class CacheManager:
    """
    Optional async Redis cache with graceful fail-open fallback to MongoDB
    `api_cache` so Render free-tier deployments work with zero Redis required.
    """

    def __init__(self) -> None:
        self._client = None
        self.backend_mode: str = "mongodb_fallback"

    async def connect(self) -> None:
        url = (settings.REDIS_URL or "").strip()
        if not url or aioredis is None:
            self._client = None
            self.backend_mode = "mongodb_fallback"
            return

        try:
            client = aioredis.from_url(
                url,
                decode_responses=True,
                socket_connect_timeout=2,
                socket_timeout=2,
            )
            await client.ping()
            self._client = client
            self.backend_mode = "redis"
            logger.info("Connected to Redis cache.")
        except Exception as exc:
            logger.warning("Redis unavailable (%s); falling back to MongoDB api_cache.", exc)
            self._client = None
            self.backend_mode = "mongodb_fallback"

    async def close(self) -> None:
        if self._client is not None:
            try:
                await self._client.aclose()
            except Exception:
                pass
            self._client = None
        self.backend_mode = "mongodb_fallback"

    async def ping(self) -> bool:
        if self._client is None:
            return False
        try:
            await self._client.ping()
            self.backend_mode = "redis"
            return True
        except Exception:
            self.backend_mode = "mongodb_fallback"
            return False

    async def get_json(self, key: str, db: AsyncDatabase | None = None) -> tuple[dict[str, Any] | None, str]:
        if self._client is not None:
            try:
                raw = await self._client.get(key)
                if raw:
                    return json.loads(raw), "redis"
                return None, "redis"
            except Exception:
                self.backend_mode = "mongodb_fallback"

        if db is not None:
            cached = await get_cached(db, key)
            return cached, "mongodb_fallback"
        return None, "none"

    async def set_json(
        self,
        key: str,
        payload: dict[str, Any],
        ttl_seconds: int = 90,
        provider: str = "admin_overview",
        db: AsyncDatabase | None = None,
    ) -> str:
        if self._client is not None:
            try:
                await self._client.set(key, json.dumps(payload, default=str), ex=ttl_seconds)
                return "redis"
            except Exception:
                self.backend_mode = "mongodb_fallback"

        if db is not None:
            await set_cached(db, key, provider, payload, ttl_seconds)
            return "mongodb_fallback"
        return "none"

    async def delete_key(self, key: str, db: AsyncDatabase | None = None) -> None:
        if self._client is not None:
            try:
                await self._client.delete(key)
            except Exception:
                pass
        if db is not None:
            await db.api_cache.delete_one({"cache_key": key})

    def status_label(self) -> str:
        return "connected" if self._client is not None and self.backend_mode == "redis" else "fallback_mongodb"


redis_cache = CacheManager()
