from datetime import datetime, timedelta, timezone
import re
from typing import Any
from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase
from app.core.cache import redis_cache
from app.core.config import settings
from app.core.database import db_manager
from app.models.admin import (
    AdminIngredientItem,
    AdminOverviewResponse,
    AdminScanSummary,
    AdminScansMonitorResponse,
    AdminUserItem,
    AdminVaidyaItem,
    DoshaDistribution,
    InfoHubStatusResponse,
    IngredientModerationRequest,
    SafetyGradeDistribution,
    VaidyaVerifyRequest,
)

ADMIN_OVERVIEW_CACHE_KEY = "admin:overview:v1"


def _parse_object_id(raw_id: str, label: str = "Record") -> ObjectId:
    if not ObjectId.is_valid(raw_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {label} identifier.",
        )
    return ObjectId(raw_id)


async def get_admin_overview(db: AsyncDatabase) -> tuple[AdminOverviewResponse, str]:
    cached, backend = await redis_cache.get_json(ADMIN_OVERVIEW_CACHE_KEY, db=db)
    if cached:
        cached["cached_hit"] = True
        cached["cache_backend"] = backend
        return AdminOverviewResponse(**cached), backend

    now = datetime.now(timezone.utc)
    d7 = now - timedelta(days=7)
    d30 = now - timedelta(days=30)

    total_users = await db.users.count_documents({})
    new_users_7d = await db.users.count_documents({"created_at": {"$gte": d7}})
    new_users_30d = await db.users.count_documents({"created_at": {"$gte": d30}})

    dosha_counts = {"Vata": 0, "Pitta": 0, "Kapha": 0, "Unassessed": 0}
    async for row in await db.users.aggregate(
        [{"$group": {"_id": "$dosha_profile.primary", "count": {"$sum": 1}}}]
    ):
        key = row.get("_id")
        if key in ("Vata", "Pitta", "Kapha"):
            dosha_counts[key] += int(row.get("count", 0))
        else:
            dosha_counts["Unassessed"] += int(row.get("count", 0))

    total_scans = await db.product_scans.count_documents({})
    blocked_scans = await db.product_scans.count_documents({"analysis_blocked": True})

    avg_score_cursor = await db.product_scans.aggregate(
        [
            {"$match": {"safety_score": {"$type": "number"}, "analysis_blocked": {"$ne": True}}},
            {"$group": {"_id": None, "avg_score": {"$avg": "$safety_score"}}},
        ]
    )
    avg_score_docs = await avg_score_cursor.to_list(length=1)
    avg_safety_score = (
        round(float(avg_score_docs[0]["avg_score"]), 1)
        if avg_score_docs and avg_score_docs[0].get("avg_score") is not None
        else None
    )

    grade_counts = {"safe": 0, "moderate": 0, "caution": 0, "high_risk": 0}
    async for row in await db.product_scans.aggregate(
        [
            {"$match": {"safety_grade": {"$in": list(grade_counts.keys())}}},
            {"$group": {"_id": "$safety_grade", "count": {"$sum": 1}}},
        ]
    ):
        g = row.get("_id")
        if g in grade_counts:
            grade_counts[g] = int(row.get("count", 0))

    total_saved_pantry_meals = await db.pantry_logs.count_documents({"is_bookmarked": True})
    verified_vaidyas = await db.vaidyas.count_documents({"verified": True})
    pending_vaidyas = await db.vaidyas.count_documents({"verified": {"$ne": True}})

    total_ingredients = await db.ingredients_kb.count_documents({})
    unverified_ingredients = await db.ingredients_kb.count_documents({"verified": {"$ne": True}})

    total_articles = await db.news_articles.count_documents({})
    latest_article = await db.news_articles.find_one(
        {}, {"created_at": 1, "published_at": 1}, sort=[("created_at", -1)]
    )
    last_info_hub_sync = (
        latest_article.get("created_at") or latest_article.get("published_at")
        if latest_article
        else None
    )

    api_cache_entries = await db.api_cache.count_documents({})
    cache_backend = redis_cache.status_label()

    overview = AdminOverviewResponse(
        total_users=total_users,
        new_users_7d=new_users_7d,
        new_users_30d=new_users_30d,
        dosha_distribution=DoshaDistribution(**dosha_counts),
        total_scans=total_scans,
        blocked_scans=blocked_scans,
        avg_safety_score=avg_safety_score,
        safety_grade_distribution=SafetyGradeDistribution(**grade_counts),
        total_saved_pantry_meals=total_saved_pantry_meals,
        verified_vaidyas=verified_vaidyas,
        pending_vaidyas=pending_vaidyas,
        total_ingredients=total_ingredients,
        unverified_ingredients=unverified_ingredients,
        total_articles=total_articles,
        last_info_hub_sync=last_info_hub_sync,
        api_cache_entries=api_cache_entries,
        cache_backend=cache_backend,
        cached_hit=False,
        generated_at=now,
    )

    stored_backend = await redis_cache.set_json(
        ADMIN_OVERVIEW_CACHE_KEY,
        overview.model_dump(mode="json"),
        ttl_seconds=settings.ADMIN_OVERVIEW_CACHE_TTL,
        provider="admin_overview",
        db=db,
    )
    return overview, stored_backend


async def invalidate_admin_overview(db: AsyncDatabase) -> None:
    await redis_cache.delete_key(ADMIN_OVERVIEW_CACHE_KEY, db=db)


def _serialize_vaidya(doc: dict[str, Any]) -> AdminVaidyaItem:
    return AdminVaidyaItem(
        id=str(doc["_id"]),
        external_id=doc.get("external_id"),
        name=doc.get("name", ""),
        facility_type=doc.get("facility_type", "clinic"),
        qualifications=doc.get("qualifications") or [],
        registration_number=doc.get("registration_number"),
        specializations=doc.get("specializations") or [],
        languages=doc.get("languages") or [],
        address=doc.get("address") or {},
        location=doc.get("location") or {},
        contact=doc.get("contact") or {},
        teleconsultation_available=bool(doc.get("teleconsultation_available", False)),
        consultation_fee_inr=doc.get("consultation_fee_inr"),
        verified=bool(doc.get("verified", False)),
        source=doc.get("source"),
        created_at=doc.get("created_at"),
        updated_at=doc.get("updated_at"),
    )


async def list_admin_vaidyas(
    db: AsyncDatabase, status_filter: str, q: str | None, page: int, limit: int
) -> tuple[list[AdminVaidyaItem], int]:
    query: dict[str, Any] = {}
    if status_filter == "pending":
        query["verified"] = {"$ne": True}
    elif status_filter == "verified":
        query["verified"] = True

    if q and q.strip():
        pat = re.escape(q.strip())
        query["$or"] = [
            {"name": {"$regex": pat, "$options": "i"}},
            {"address.city": {"$regex": pat, "$options": "i"}},
            {"address.state": {"$regex": pat, "$options": "i"}},
            {"registration_number": {"$regex": pat, "$options": "i"}},
        ]

    skip = (page - 1) * limit
    total = await db.vaidyas.count_documents(query)
    docs = (
        await db.vaidyas.find(query)
        .sort([("verified", 1), ("created_at", -1)])
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )
    return [_serialize_vaidya(d) for d in docs], total


async def verify_admin_vaidya(
    db: AsyncDatabase, vaidya_id: str, payload: VaidyaVerifyRequest
) -> AdminVaidyaItem:
    oid = _parse_object_id(vaidya_id, "Vaidya")
    now = datetime.now(timezone.utc)
    update: dict[str, Any] = {"verified": payload.verified, "updated_at": now}
    if payload.note is not None:
        update["metadata.admin_verification_note"] = payload.note.strip()

    doc = await db.vaidyas.find_one_and_update(
        {"_id": oid},
        {"$set": update},
        return_document=True,
    )
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vaidya record not found.")

    await invalidate_admin_overview(db)
    return _serialize_vaidya(doc)


async def delete_admin_vaidya(db: AsyncDatabase, vaidya_id: str) -> dict[str, Any]:
    oid = _parse_object_id(vaidya_id, "Vaidya")
    res = await db.vaidyas.delete_one({"_id": oid})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vaidya record not found.")
    await invalidate_admin_overview(db)
    return {"id": vaidya_id, "deleted": True}


def _serialize_ingredient(doc: dict[str, Any]) -> AdminIngredientItem:
    return AdminIngredientItem(
        id=str(doc["_id"]),
        canonical_name=doc.get("canonical_name") or doc.get("name") or "",
        display_name=doc.get("display_name") or doc.get("common_name"),
        risk_level=doc.get("risk_level", "caution"),
        score_penalty=int(doc.get("score_penalty", 0) or 0),
        source=doc.get("source") or doc.get("verification_tier") or "manual",
        verified=bool(doc.get("verified", False)),
        reason=doc.get("reason") or doc.get("notes") or doc.get("clinical_reason"),
        updated_at=doc.get("updated_at") or doc.get("created_at"),
    )


async def list_admin_ingredients(
    db: AsyncDatabase,
    risk_level: str | None,
    source: str | None,
    verified: bool | None,
    q: str | None,
    page: int,
    limit: int,
) -> tuple[list[AdminIngredientItem], int]:
    query: dict[str, Any] = {}
    if risk_level:
        query["risk_level"] = risk_level
    if source:
        query["$or"] = [{"source": source}, {"verification_tier": source}]
    if verified is not None:
        query["verified"] = True if verified else {"$ne": True}
    if q and q.strip():
        pat = re.escape(q.strip())
        search_clause = [
            {"canonical_name": {"$regex": pat, "$options": "i"}},
            {"display_name": {"$regex": pat, "$options": "i"}},
            {"aliases": {"$regex": pat, "$options": "i"}},
        ]
        if "$or" in query:
            query["$and"] = [{"$or": query.pop("$or")}, {"$or": search_clause}]
        else:
            query["$or"] = search_clause

    skip = (page - 1) * limit
    total = await db.ingredients_kb.count_documents(query)
    docs = (
        await db.ingredients_kb.find(query)
        .sort([("verified", 1), ("updated_at", -1)])
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )
    return [_serialize_ingredient(d) for d in docs], total


async def moderate_admin_ingredient(
    db: AsyncDatabase, ingredient_id: str, payload: IngredientModerationRequest
) -> AdminIngredientItem:
    oid = _parse_object_id(ingredient_id, "Ingredient")
    updates: dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
    if payload.verified is not None:
        updates["verified"] = payload.verified
    if payload.risk_level is not None:
        updates["risk_level"] = payload.risk_level
    if payload.score_penalty is not None:
        updates["score_penalty"] = payload.score_penalty
    if payload.reason is not None:
        updates["reason"] = payload.reason.strip()

    doc = await db.ingredients_kb.find_one_and_update(
        {"_id": oid},
        {"$set": updates},
        return_document=True,
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Ingredient record not found."
        )
    await invalidate_admin_overview(db)
    return _serialize_ingredient(doc)


def _serialize_admin_user(doc: dict[str, Any]) -> AdminUserItem:
    dp = doc.get("dosha_profile") or {}
    meta = doc.get("metadata") or {}
    return AdminUserItem(
        id=str(doc["_id"]),
        email=doc.get("email", ""),
        full_name=doc.get("full_name", ""),
        role=doc.get("role", "user"),
        dosha_primary=dp.get("primary"),
        dosha_secondary=dp.get("secondary"),
        auth_provider=meta.get("auth_provider", "email"),
        created_at=doc.get("created_at"),
        updated_at=doc.get("updated_at"),
    )


async def list_admin_users(
    db: AsyncDatabase, role: str | None, q: str | None, page: int, limit: int
) -> tuple[list[AdminUserItem], int]:
    query: dict[str, Any] = {}
    if role in ("user", "vaidya", "admin"):
        query["role"] = role
    if q and q.strip():
        pat = re.escape(q.strip())
        query["$or"] = [
            {"full_name": {"$regex": pat, "$options": "i"}},
            {"email": {"$regex": pat, "$options": "i"}},
        ]

    skip = (page - 1) * limit
    total = await db.users.count_documents(query)
    docs = (
        await db.users.find(query, {"password_hash": 0})
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )
    return [_serialize_admin_user(d) for d in docs], total


async def update_admin_user_role(
    db: AsyncDatabase, target_user_id: str, new_role: str, acting_admin_id: str
) -> AdminUserItem:
    oid = _parse_object_id(target_user_id, "User")
    if str(oid) == str(acting_admin_id) and new_role != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot demote their own account.",
        )

    doc = await db.users.find_one_and_update(
        {"_id": oid},
        {"$set": {"role": new_role, "updated_at": datetime.now(timezone.utc)}},
        projection={"password_hash": 0},
        return_document=True,
    )
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    await invalidate_admin_overview(db)
    return _serialize_admin_user(doc)


async def get_info_hub_status(db: AsyncDatabase) -> InfoHubStatusResponse:
    total = await db.news_articles.count_documents({})
    daily = await db.news_articles.count_documents({"article_type": "daily_news"})
    papers = await db.news_articles.count_documents({"article_type": "research_paper"})
    pib = await db.news_articles.count_documents({"article_type": "govt_news"})

    latest_created = await db.news_articles.find_one({}, {"created_at": 1}, sort=[("created_at", -1)])
    latest_pub = await db.news_articles.find_one({}, {"published_at": 1}, sort=[("published_at", -1)])

    mongo_ok = await db_manager.ping()
    redis_ok = await redis_cache.ping()

    return InfoHubStatusResponse(
        total_articles=total,
        daily_news_count=daily,
        research_paper_count=papers,
        govt_news_count=pib,
        last_article_created_at=latest_created.get("created_at") if latest_created else None,
        last_published_at=latest_pub.get("published_at") if latest_pub else None,
        redis_status="connected" if redis_ok else "fallback_mongodb",
        mongodb_status="connected" if mongo_ok else "disconnected",
    )


async def get_recent_scans_monitor(db: AsyncDatabase, limit: int = 20) -> AdminScansMonitorResponse:
    total = await db.product_scans.count_documents({})
    high_risk = await db.product_scans.count_documents({"safety_grade": "high_risk"})
    caution = await db.product_scans.count_documents({"safety_grade": "caution"})
    blur_count = await db.product_scans.count_documents({"blur_warning": True})
    blur_rate = round((blur_count / total) * 100.0, 1) if total > 0 else 0.0

    # Safe read-only projection (never exposes user_id or emails)
    docs = (
        await db.product_scans.find(
            {},
            {
                "product_name": 1,
                "brand_name": 1,
                "product_category": 1,
                "is_ayurvedic": 1,
                "analysis_blocked": 1,
                "safety_score": 1,
                "safety_grade": 1,
                "ocr_confidence": 1,
                "blur_warning": 1,
                "created_at": 1,
            },
        )
        .sort("created_at", -1)
        .limit(limit)
        .to_list(length=limit)
    )

    items = [
        AdminScanSummary(
            scan_id=str(d["_id"]),
            product_name=d.get("product_name") or "Unnamed Product",
            brand_name=d.get("brand_name"),
            product_category=d.get("product_category") or "ayurvedic",
            is_ayurvedic=bool(d.get("is_ayurvedic", True)),
            analysis_blocked=bool(d.get("analysis_blocked", False)),
            safety_score=d.get("safety_score"),
            safety_grade=d.get("safety_grade"),
            ocr_confidence=d.get("ocr_confidence"),
            blur_warning=bool(d.get("blur_warning", False)),
            created_at=d.get("created_at"),
        )
        for d in docs
    ]

    return AdminScansMonitorResponse(
        total_scans=total,
        high_risk_count=high_risk,
        caution_count=caution,
        blur_warning_count=blur_count,
        blur_warning_rate_pct=blur_rate,
        recent=items,
    )
