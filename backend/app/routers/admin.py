from typing import Literal
from fastapi import APIRouter, Depends, Query, Request
from pymongo.asynchronous.database import AsyncDatabase
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import require_admin
from app.models.admin import (
    AdminIngredientItem,
    AdminOverviewResponse,
    AdminScansMonitorResponse,
    AdminUserItem,
    AdminVaidyaItem,
    InfoHubStatusResponse,
    IngredientModerationRequest,
    UserRoleUpdateRequest,
    VaidyaVerifyRequest,
)
from app.models.common import APIResponse, MetaInfo, PaginatedData
from app.models.info_hub import SyncResultResponse
from app.routers.info_hub import sync_info_hub
from app.services.admin_service import (
    delete_admin_vaidya,
    get_admin_overview,
    get_info_hub_status,
    get_recent_scans_monitor,
    invalidate_admin_overview,
    list_admin_ingredients,
    list_admin_users,
    list_admin_vaidyas,
    moderate_admin_ingredient,
    update_admin_user_role,
    verify_admin_vaidya,
)

router = APIRouter(prefix="/api/v1/admin", tags=["Admin Panel"])


@router.get("/overview", response_model=APIResponse[AdminOverviewResponse])
@limiter.limit("60/minute")
async def admin_overview(
    request: Request,
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    data, backend = await get_admin_overview(db)
    return APIResponse(
        data=data,
        meta=MetaInfo(source_tier=f"admin_{backend}"),
    )


@router.get("/vaidyas", response_model=APIResponse[PaginatedData[AdminVaidyaItem]])
@limiter.limit("60/minute")
async def admin_list_vaidyas(
    request: Request,
    status_filter: Literal["pending", "verified", "all"] = Query(default="all", alias="status"),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=15, ge=1, le=50),
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    items, total = await list_admin_vaidyas(db, status_filter, q, page, limit)
    skip = (page - 1) * limit
    return APIResponse(
        data=PaginatedData(
            items=items,
            total=total,
            page=page,
            limit=limit,
            has_next=(skip + len(items)) < total,
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.patch("/vaidyas/{vaidya_id}/verify", response_model=APIResponse[AdminVaidyaItem])
@limiter.limit("30/minute")
async def admin_verify_vaidya(
    request: Request,
    vaidya_id: str,
    payload: VaidyaVerifyRequest,
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    item = await verify_admin_vaidya(db, vaidya_id, payload)
    return APIResponse(data=item, meta=MetaInfo(source_tier="db_verified"))


@router.delete("/vaidyas/{vaidya_id}", response_model=APIResponse[dict])
@limiter.limit("20/minute")
async def admin_delete_vaidya(
    request: Request,
    vaidya_id: str,
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    res = await delete_admin_vaidya(db, vaidya_id)
    return APIResponse(data=res, meta=MetaInfo(source_tier="db_verified"))


@router.get("/ingredients", response_model=APIResponse[PaginatedData[AdminIngredientItem]])
@limiter.limit("60/minute")
async def admin_list_ingredients(
    request: Request,
    risk_level: str | None = Query(default=None, max_length=60),
    source: str | None = Query(default=None, max_length=60),
    verified: bool | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=50),
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    items, total = await list_admin_ingredients(db, risk_level, source, verified, q, page, limit)
    skip = (page - 1) * limit
    return APIResponse(
        data=PaginatedData(
            items=items,
            total=total,
            page=page,
            limit=limit,
            has_next=(skip + len(items)) < total,
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.patch("/ingredients/{ingredient_id}", response_model=APIResponse[AdminIngredientItem])
@limiter.limit("40/minute")
async def admin_moderate_ingredient(
    request: Request,
    ingredient_id: str,
    payload: IngredientModerationRequest,
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    item = await moderate_admin_ingredient(db, ingredient_id, payload)
    return APIResponse(data=item, meta=MetaInfo(source_tier="db_verified"))


@router.get("/users", response_model=APIResponse[PaginatedData[AdminUserItem]])
@limiter.limit("60/minute")
async def admin_list_users(
    request: Request,
    role: str | None = Query(default=None, max_length=20),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=50),
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    items, total = await list_admin_users(db, role, q, page, limit)
    skip = (page - 1) * limit
    return APIResponse(
        data=PaginatedData(
            items=items,
            total=total,
            page=page,
            limit=limit,
            has_next=(skip + len(items)) < total,
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.patch("/users/{user_id}/role", response_model=APIResponse[AdminUserItem])
@limiter.limit("20/minute")
async def admin_update_user_role(
    request: Request,
    user_id: str,
    payload: UserRoleUpdateRequest,
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    item = await update_admin_user_role(
        db=db,
        target_user_id=user_id,
        new_role=payload.role,
        acting_admin_id=str(admin_user["_id"]),
    )
    return APIResponse(data=item, meta=MetaInfo(source_tier="db_verified"))


@router.get("/info-hub/status", response_model=APIResponse[InfoHubStatusResponse])
@limiter.limit("60/minute")
async def admin_info_hub_status(
    request: Request,
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    data = await get_info_hub_status(db)
    return APIResponse(data=data, meta=MetaInfo(source_tier="db_verified"))


@router.post("/info-hub/sync", response_model=APIResponse[SyncResultResponse])
@limiter.limit("6/hour")
async def admin_trigger_info_hub_sync(
    request: Request,
    max_papers: int = Query(default=5, ge=0, le=10),
    max_news: int = Query(default=5, ge=0, le=10),
    max_pib: int = Query(default=5, ge=0, le=10),
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    result = await sync_info_hub(
        x_cron_secret=settings.CRON_SECRET,
        max_papers=max_papers,
        max_news=max_news,
        max_pib=max_pib,
        db=db,
    )
    await invalidate_admin_overview(db)
    return result


@router.get("/scans/recent", response_model=APIResponse[AdminScansMonitorResponse])
@limiter.limit("60/minute")
async def admin_recent_scans(
    request: Request,
    limit: int = Query(default=20, ge=1, le=50),
    admin_user: dict = Depends(require_admin),
    db: AsyncDatabase = Depends(get_db),
):
    data = await get_recent_scans_monitor(db, limit=limit)
    return APIResponse(data=data, meta=MetaInfo(source_tier="db_verified"))
