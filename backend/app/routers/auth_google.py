from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from pydantic import BaseModel, Field
from pymongo.asynchronous.database import AsyncDatabase
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import create_token_pair
from app.models.common import APIResponse, MetaInfo
from app.models.user import AuthTokenResponse, DefaultLocation, DoshaProfile, HealthProfile, UserPublic

router = APIRouter(prefix="/api/v1/auth", tags=["Auth"])


class GoogleAuthRequest(BaseModel):
    credential: str = Field(..., min_length=20, description="Google OAuth ID token JWT")


def _serialize_user(doc: dict) -> UserPublic:
    raw_dosha = doc.get("dosha_profile")
    raw_health = doc.get("health_profile")
    raw_loc = doc.get("default_location")
    return UserPublic(
        id=str(doc["_id"]),
        email=doc["email"],
        full_name=doc.get("full_name", ""),
        role=doc.get("role", "user"),
        dosha_profile=DoshaProfile(**raw_dosha) if isinstance(raw_dosha, dict) else DoshaProfile(),
        health_profile=HealthProfile(**raw_health) if isinstance(raw_health, dict) else HealthProfile(),
        default_location=DefaultLocation(**raw_loc) if isinstance(raw_loc, dict) else None,
        schema_version=doc.get("schema_version", 1),
        metadata=doc.get("metadata") or {},
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


@router.post("/google", response_model=APIResponse[AuthTokenResponse])
@limiter.limit("20/minute")
async def google_sign_in(
    request: Request,
    payload: GoogleAuthRequest,
    db: AsyncDatabase = Depends(get_db),
):
    google_client_id = (settings.GOOGLE_CLIENT_ID or "").strip()
    if not google_client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GOOGLE_CLIENT_ID is not configured on the server.",
        )

    try:
        id_info = id_token.verify_oauth2_token(
            payload.credential,
            google_requests.Request(),
            google_client_id,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google ID token: {exc}",
        ) from exc

    email = (id_info.get("email") or "").strip().lower()
    if not email or not id_info.get("email_verified", False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account email must be verified.",
        )

    full_name = (id_info.get("name") or email.split("@")[0]).strip()
    avatar_url = id_info.get("picture")
    now = datetime.now(timezone.utc)

    existing = await db.users.find_one({"email": email})
    if existing:
        existing_meta = dict(existing.get("metadata") or {})
        existing_meta.setdefault("auth_provider", "google")
        if avatar_url:
            existing_meta["avatar_url"] = avatar_url

        await db.users.update_one(
            {"_id": existing["_id"]},
            {"$set": {"metadata": existing_meta, "updated_at": now}},
        )
        user_doc = await db.users.find_one({"_id": existing["_id"]})
    else:
        new_user = {
            "email": email,
            "password_hash": None,
            "full_name": full_name,
            "role": "user",
            "dosha_profile": {
                "primary": None,
                "secondary": None,
                "scores": None,
                "assessed_at": None,
            },
            "health_profile": {
                "allergies": [],
                "dietary_preference": "vegetarian",
                "conditions": [],
                "is_pregnant": False,
            },
            "default_location": None,
            "schema_version": 1,
            "metadata": {
                "auth_provider": "google",
                "avatar_url": avatar_url,
            },
            "created_at": now,
            "updated_at": now,
        }
        result = await db.users.insert_one(new_user)
        new_user["_id"] = result.inserted_id
        user_doc = new_user

    access_token, refresh_token = create_token_pair(str(user_doc["_id"]))

    return APIResponse(
        data=AuthTokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            user=_serialize_user(user_doc),
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )
