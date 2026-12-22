from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query, Request, status
from pymongo.asynchronous.database import AsyncDatabase
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import get_current_user
from app.models.ayursaathi import (
    AyurSaathiBookmarkResponse,
    AyurSaathiContextResponse,
    BookmarkCreateRequest,
    RecentScanSummary,
)
from app.models.common import APIResponse, MetaInfo, PaginatedData

router = APIRouter(prefix="/api/v1/ayursaathi", tags=["AyurSaathi Botpress Bridge"])


def _serialize_bookmark(doc: dict) -> AyurSaathiBookmarkResponse:
    return AyurSaathiBookmarkResponse(
        id=str(doc["_id"]),
        question=doc["question"],
        answer=doc["answer"],
        topic=doc.get("topic"),
        source_citations=doc.get("source_citations") or [],
        schema_version=doc.get("schema_version", 1),
        metadata=doc.get("metadata") or {},
        created_at=doc["created_at"],
    )


@router.get("/context", response_model=APIResponse[AyurSaathiContextResponse])
@limiter.limit("30/minute")
async def get_botpress_context(
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    scan_docs = (
        await db.product_scans.find(
            {"user_id": current_user["_id"], "analysis_blocked": {"$ne": True}},
            {"product_name": 1, "brand_name": 1, "safety_score": 1, "safety_grade": 1, "created_at": 1},
        )
        .sort("created_at", -1)
        .limit(3)
        .to_list(length=3)
    )

    recent_scans = [
        RecentScanSummary(
            scan_id=str(d["_id"]),
            product_name=d.get("product_name", "Unnamed Product"),
            brand_name=d.get("brand_name"),
            safety_score=d.get("safety_score"),
            safety_grade=d.get("safety_grade"),
            created_at=d["created_at"],
        )
        for d in scan_docs
    ]

    return APIResponse(
        data=AyurSaathiContextResponse(
            user_id=str(current_user["_id"]),
            full_name=current_user.get("full_name", ""),
            dosha_profile=current_user.get("dosha_profile"),
            health_profile=current_user.get("health_profile") or {},
            default_location=current_user.get("default_location"),
            recent_scans=recent_scans,
            schema_version=1,
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.post("/bookmarks", response_model=APIResponse[AyurSaathiBookmarkResponse], status_code=status.HTTP_201_CREATED)
@limiter.limit("30/minute")
async def create_chat_bookmark(
    request: Request,
    payload: BookmarkCreateRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": current_user["_id"],
        "question": payload.question.strip(),
        "answer": payload.answer.strip(),
        "topic": payload.topic.strip() if payload.topic else None,
        "source_citations": payload.source_citations,
        "schema_version": 1,
        "metadata": payload.metadata,
        "created_at": now,
    }
    res = await db.ayursaathi_bookmarks.insert_one(doc)
    doc["_id"] = res.inserted_id
    return APIResponse(
        data=_serialize_bookmark(doc),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.get("/bookmarks", response_model=APIResponse[PaginatedData[AyurSaathiBookmarkResponse]])
async def list_chat_bookmarks(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    query = {"user_id": current_user["_id"]}
    skip = (page - 1) * limit
    total = await db.ayursaathi_bookmarks.count_documents(query)
    docs = (
        await db.ayursaathi_bookmarks.find(query)
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )
    return APIResponse(
        data=PaginatedData(
            items=[_serialize_bookmark(d) for d in docs],
            total=total,
            page=page,
            limit=limit,
            has_next=(skip + len(docs)) < total,
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )