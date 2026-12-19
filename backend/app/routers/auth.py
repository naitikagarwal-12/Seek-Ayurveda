from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import (
    create_token_pair,
    decode_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models.common import APIResponse, MetaInfo
from app.models.user import (
    AuthTokenResponse,
    DoshaProfile,
    DoshaQuizRequest,
    HealthProfile,
    RefreshTokenRequest,
    UserLoginRequest,
    UserProfileUpdateRequest,
    UserPublic,
    UserRegisterRequest,
)
from app.services.dosha_engine import compute_dosha_profile

router = APIRouter(prefix="/api/v1/auth", tags=["Auth & Dosha Profile"])


def serialize_user(doc: dict) -> UserPublic:
    return UserPublic(
        id=str(doc["_id"]),
        email=doc["email"],
        full_name=doc["full_name"],
        role=doc.get("role", "user"),
        dosha_profile=doc.get("dosha_profile") or DoshaProfile(),
        health_profile=doc.get("health_profile") or HealthProfile(),
        default_location=doc.get("default_location"),
        schema_version=doc.get("schema_version", 1),
        metadata=doc.get("metadata") or {},
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


@router.post("/register", response_model=APIResponse[AuthTokenResponse], status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
async def register(
    request: Request,
    payload: UserRegisterRequest,
    db: AsyncDatabase = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    user_doc = {
        "email": payload.email.lower().strip(),
        "password_hash": hash_password(payload.password),
        "full_name": payload.full_name.strip(),
        "role": "user",
        "dosha_profile": DoshaProfile().model_dump(),
        "health_profile": HealthProfile().model_dump(),
        "default_location": None,
        "schema_version": 1,
        "metadata": payload.metadata,
        "created_at": now,
        "updated_at": now,
    }
    try:
        result = await db.users.insert_one(user_doc)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user_doc["_id"] = result.inserted_id
    access, refresh = create_token_pair(str(result.inserted_id))
    return APIResponse(
        data=AuthTokenResponse(
            access_token=access,
            refresh_token=refresh,
            user=serialize_user(user_doc),
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.post("/login", response_model=APIResponse[AuthTokenResponse])
@limiter.limit("15/minute")
async def login(
    request: Request,
    payload: UserLoginRequest,
    db: AsyncDatabase = Depends(get_db),
):
    user = await db.users.find_one({"email": payload.email.lower().strip()})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    access, refresh = create_token_pair(str(user["_id"]))
    return APIResponse(
        data=AuthTokenResponse(
            access_token=access,
            refresh_token=refresh,
            user=serialize_user(user),
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.post("/refresh", response_model=APIResponse[AuthTokenResponse])
@limiter.limit("20/minute")
async def refresh_tokens(
    request: Request,
    payload: RefreshTokenRequest,
    db: AsyncDatabase = Depends(get_db),
):
    user_id = decode_token(payload.refresh_token, expected_type="refresh")
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token.")

    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account not found.")

    access, refresh = create_token_pair(str(user["_id"]))
    return APIResponse(
        data=AuthTokenResponse(
            access_token=access,
            refresh_token=refresh,
            user=serialize_user(user),
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.get("/me", response_model=APIResponse[UserPublic])
async def get_me(current_user: dict = Depends(get_current_user)):
    return APIResponse(
        data=serialize_user(current_user),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.patch("/profile", response_model=APIResponse[UserPublic])
async def update_profile(
    payload: UserProfileUpdateRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    updates: dict = {"updated_at": datetime.now(timezone.utc)}
    if payload.full_name is not None:
        updates["full_name"] = payload.full_name.strip()
    if payload.health_profile is not None:
        updates["health_profile"] = payload.health_profile.model_dump()
    if payload.default_location is not None:
        updates["default_location"] = payload.default_location.model_dump()
    if payload.metadata is not None:
        merged_meta = dict(current_user.get("metadata") or {})
        merged_meta.update(payload.metadata)
        updates["metadata"] = merged_meta

    await db.users.update_one({"_id": current_user["_id"]}, {"$set": updates})
    updated = await db.users.find_one({"_id": current_user["_id"]})
    return APIResponse(
        data=serialize_user(updated),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.post("/dosha-quiz", response_model=APIResponse[UserPublic])
async def submit_dosha_quiz(
    payload: DoshaQuizRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    dosha_profile = compute_dosha_profile(payload.answers)
    now = datetime.now(timezone.utc)
    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"dosha_profile": dosha_profile.model_dump(), "updated_at": now}},
    )
    updated = await db.users.find_one({"_id": current_user["_id"]})
    return APIResponse(
        data=serialize_user(updated),
        meta=MetaInfo(source_tier="deterministic_rule"),
    )