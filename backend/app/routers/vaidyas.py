from datetime import datetime, timezone
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pymongo.asynchronous.database import AsyncDatabase
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import get_current_user
from app.models.common import APIResponse, MetaInfo
from app.models.vaidya import (
    VaidyaRegisterRequest,
    VaidyaRegisterResponse,
    VaidyaSearchResponse,
)
from app.services.vaidya.geo_service import list_specializations, search_vaidyas
from app.services.vaidya.geocode_service import geocode_india_location

router = APIRouter(prefix="/api/v1/vaidyas", tags=["Vaidya-Locator"])


@router.get("/nearby", response_model=APIResponse[VaidyaSearchResponse])
@limiter.limit("60/minute")
async def get_nearby_vaidyas(
    request: Request,
    lat: float | None = Query(default=None, ge=6.0, le=38.0),
    lng: float | None = Query(default=None, ge=68.0, le=98.0),
    city: str | None = Query(default=None, max_length=100),
    pincode: str | None = Query(default=None, max_length=10),
    specialization: str | None = Query(default=None, max_length=100),
    radius_km: int = Query(default=15, ge=1, le=500),
    teleconsult_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=50),
    db: AsyncDatabase = Depends(get_db),
):
    source_tier = "db_verified"

    if (lat is None) != (lng is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide both 'lat' and 'lng', or use 'city'/'pincode'.",
        )

    if lat is None and lng is None and not teleconsult_only and (city or pincode):
        coords = await geocode_india_location(db, city=city, pincode=pincode)
        if coords is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Could not locate that Indian city or pincode. Try another nearby city.",
            )
        lng, lat = coords
        source_tier = "db_plus_geocode"

    result = await search_vaidyas(
        db=db,
        lng=lng,
        lat=lat,
        specialization=specialization,
        radius_km=radius_km,
        teleconsult_only=teleconsult_only,
        page=page,
        limit=limit,
        city_hint=city,
    )
    return APIResponse(data=result, meta=MetaInfo(source_tier=source_tier))


@router.get("/specializations", response_model=APIResponse[list[dict]])
async def get_specializations(db: AsyncDatabase = Depends(get_db)):
    items = await list_specializations(db)
    return APIResponse(data=items, meta=MetaInfo(source_tier="db_verified"))


@router.post("/register", response_model=APIResponse[VaidyaRegisterResponse], status_code=status.HTTP_201_CREATED)
@limiter.limit("5/hour")
async def register_vaidya(
    request: Request,
    payload: VaidyaRegisterRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    external_id = f"self_{uuid4().hex[:12]}"
    metadata = dict(payload.metadata)
    metadata["submitted_by_user_id"] = str(current_user["_id"])

    doc = {
        "external_id": external_id,
        "name": payload.name.strip(),
        "facility_type": payload.facility_type,
        "qualifications": payload.qualifications,
        "registration_number": payload.registration_number.strip(),
        "specializations": payload.specializations,
        "languages": payload.languages,
        "address": payload.address.model_dump(),
        "location": {
            "type": "Point",
            "coordinates": [round(payload.longitude, 6), round(payload.latitude, 6)],
        },
        "contact": payload.contact.model_dump(),
        "teleconsultation_available": payload.teleconsultation_available,
        "consultation_fee_inr": payload.consultation_fee_inr,
        "verified": False,
        "source": "self_registered",
        "attribution": "Self-registered practitioner (pending NCISM verification)",
        "schema_version": 1,
        "metadata": metadata,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.vaidyas.insert_one(doc)
    return APIResponse(
        data=VaidyaRegisterResponse(
            id=str(res.inserted_id),
            external_id=external_id,
            verified=False,
            message="Registration submitted. Your profile will appear in search once verified.",
            created_at=now,
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )