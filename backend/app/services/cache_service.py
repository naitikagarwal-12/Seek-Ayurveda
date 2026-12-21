from datetime import datetime, timedelta, timezone
from typing import Any
from pymongo.asynchronous.database import AsyncDatabase


async def get_cached(db: AsyncDatabase, cache_key: str) -> dict[str, Any] | None:
    now = datetime.now(timezone.utc)
    doc = await db.api_cache.find_one(
        {"cache_key": cache_key, "expires_at": {"$gt": now}},
        {"payload": 1},
    )
    return doc["payload"] if doc else None


async def set_cached(
    db: AsyncDatabase,
    cache_key: str,
    provider: str,
    payload: dict[str, Any],
    ttl_seconds: int,
    metadata: dict[str, Any] | None = None,
) -> None:
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=ttl_seconds)
    await db.api_cache.update_one(
        {"cache_key": cache_key},
        {
            "$set": {
                "cache_key": cache_key,
                "provider": provider,
                "payload": payload,
                "expires_at": expires_at,
                "schema_version": 1,
                "metadata": metadata or {},
                "updated_at": now,
            },
            "$setOnInsert": {"created_at": now},
        },
        upsert=True,
    )