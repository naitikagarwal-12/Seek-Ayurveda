from slowapi import Limiter
from slowapi.util import get_remote_address
from app.core.config import settings

_redis_uri = (settings.REDIS_URL or "").strip() or None

try:
    limiter = Limiter(
        key_func=get_remote_address,
        default_limits=["120/minute"],
        storage_uri=_redis_uri,
        in_memory_fallback_enabled=True,
    )
except Exception:
    limiter = Limiter(key_func=get_remote_address, default_limits=["120/minute"])