from datetime import datetime, timezone
from fastapi import APIRouter, status
from fastapi.responses import JSONResponse
from app.core.config import settings
from app.core.database import db_manager

router = APIRouter(tags=["System"])


@router.get("/health")
async def health_check():
    db_ok = await db_manager.ping()
    payload = {
        "success": db_ok,
        "data": {
            "status": "ok" if db_ok else "degraded",
            "database": "connected" if db_ok else "disconnected",
            "environment": settings.ENVIRONMENT,
        },
        "error": None if db_ok else {"code": "DB_UNREACHABLE", "message": "MongoDB ping failed."},
        "meta": {
            "timestamp": datetime.now(timezone.utc).isoformat(),
        },
    }
    code = status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE
    return JSONResponse(status_code=code, content=payload)