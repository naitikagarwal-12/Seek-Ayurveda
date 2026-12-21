import asyncio
import time
import httpx
from pymongo.asynchronous.database import AsyncDatabase
from app.core.config import settings
from app.services.cache_service import get_cached, set_cached

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
GEOCODE_TTL_SECONDS = 30 * 24 * 60 * 60  # 30 days

_rate_lock = asyncio.Lock()
_last_call_ts: float = 0.0


async def geocode_india_location(
    db: AsyncDatabase,
    city: str | None = None,
    pincode: str | None = None,
) -> tuple[float, float] | None:
    """Returns (longitude, latitude) for an Indian city/pincode using cache -> Nominatim."""
    global _last_call_ts

    parts = [p.strip() for p in (city, pincode) if p and p.strip()]
    if not parts:
        return None

    normalized = ":".join(p.lower() for p in parts)
    cache_key = f"geocode:{normalized}"

    cached = await get_cached(db, cache_key)
    if cached and "lng" in cached and "lat" in cached:
        return float(cached["lng"]), float(cached["lat"])

    query = ", ".join(parts) + ", India"
    params = {
        "q": query,
        "countrycodes": "in",
        "format": "json",
        "limit": 1,
    }
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}

    async with _rate_lock:
        elapsed = time.monotonic() - _last_call_ts
        if elapsed < 1.05:
            await asyncio.sleep(1.05 - elapsed)
        try:
            async with httpx.AsyncClient(timeout=10.0, headers=headers) as client:
                resp = await client.get(NOMINATIM_URL, params=params)
                _last_call_ts = time.monotonic()
                if resp.status_code != 200:
                    return None
                results = resp.json()
        except (httpx.HTTPError, ValueError):
            _last_call_ts = time.monotonic()
            return None

    if not results:
        return None

    lat = round(float(results[0]["lat"]), 6)
    lng = round(float(results[0]["lon"]), 6)
    if not (68.0 <= lng <= 98.0 and 6.0 <= lat <= 38.0):
        return None

    await set_cached(
        db=db,
        cache_key=cache_key,
        provider="nominatim",
        payload={"lng": lng, "lat": lat, "display_name": results[0].get("display_name")},
        ttl_seconds=GEOCODE_TTL_SECONDS,
    )
    return lng, lat