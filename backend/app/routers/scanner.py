from datetime import datetime, timezone
import re
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from pymongo.asynchronous.database import AsyncDatabase
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import get_current_user, get_optional_user
from app.models.common import APIResponse, MetaInfo, PaginatedData
from app.models.scanner import (
    AnalyzeIngredientsRequest,
    AnalyzedIngredient,
    ExtractIngredientsResponse,
    ProductCategory,
    SafetyReportResponse,
)
from app.services.scanner.fallback_api import resolve_unmatched_ingredients
from app.services.scanner.matcher_service import match_ingredients_in_db
from app.services.scanner.ocr_service import extract_ingredients_from_images
from app.services.scanner.scoring_engine import compute_safety_score_and_alerts

router = APIRouter(prefix="/api/v1/scanner", tags=["Product Safety Scanner"])

DISCLAIMER_TEXT = "Educational ingredient analysis only; not a medical or regulatory certification."

_HOMOEOPATHIC_MARKERS = (
    "homoeopath",
    "homeopath",
    "mother tincture",
    "berb. aqui",
    "berb aqui",
    "ledum pal",
    "hydrastis",
    "thuja occ",
    "arnica mont",
    "calendula off",
    "lord's",
    "sbl",
    "schwabe",
)
_ALLOPATHIC_MARKERS = (
    "paracetamol",
    "acetaminophen",
    "ibuprofen",
    "diclofenac",
    "cetirizine",
    "amoxicillin",
    "azithromycin",
    "omeprazole",
    "clobetasol",
    "betamethasone",
)
_NON_AYURVEDIC_OTC_ACTIVES = (
    "sodium fluoride",
    "stannous fluoride",
    "sodium monofluorophosphate",
    "potassium nitrate",
    "chlorhexidine",
    "minoxidil",
    "ketoconazole",
    "benzoyl peroxide",
    "hydrocortisone",
    "tretinoin",
    "adapalene",
)


def _detect_non_ayurvedic_payload(
    payload: AnalyzeIngredientsRequest,
    cleaned_inputs: list[str],
) -> tuple[bool, ProductCategory, str | None]:
    if not payload.is_ayurvedic or payload.product_category != "ayurvedic":
        cat: ProductCategory = (
            payload.product_category if payload.product_category != "ayurvedic" else "cosmetic_non_ayurvedic"
        )
        reason = payload.non_ayurvedic_reason or f"Product identified as {cat.replace('_', ' ')}."
        return True, cat, reason

    haystack = " ".join(
        [payload.product_name or "", payload.brand_name or "", *cleaned_inputs]
    ).lower()

    for marker in _HOMOEOPATHIC_MARKERS:
        if re.search(rf"\b{re.escape(marker)}", haystack):
            return (
                True,
                "homoeopathic",
                "Label/ingredients match a Homoeopathic formulation rather than an Ayurvedic product.",
            )

    for marker in _ALLOPATHIC_MARKERS:
        if re.search(rf"\b{re.escape(marker)}\b", haystack):
            return (
                True,
                "allopathic",
                "Ingredients match an Allopathic pharmaceutical rather than an Ayurvedic product.",
            )

    return False, "ayurvedic", None


def _blocked_response(
    payload: AnalyzeIngredientsRequest,
    cleaned_inputs: list[str],
    detected_category: ProductCategory,
    block_reason: str,
    now: datetime,
) -> APIResponse[SafetyReportResponse]:
    return APIResponse(
        data=SafetyReportResponse(
            scan_id=None,
            product_name=payload.product_name.strip(),
            brand_name=payload.brand_name.strip() if payload.brand_name else None,
            is_ayurvedic=False,
            product_category=detected_category,
            analysis_blocked=True,
            block_message=(
                f"This does not appear to be an Ayurvedic product ({block_reason}). "
                "We have shown the extracted ingredients, but safety scoring is only available for Ayurvedic products."
            ),
            image_urls=payload.image_urls,
            ocr_confidence=payload.ocr_confidence,
            blur_warning=payload.blur_warning,
            raw_extracted_ingredients=cleaned_inputs,
            analyzed_ingredients=[],
            safety_score=None,
            safety_grade=None,
            dosha_used=None,
            dosha_insights=[],
            personal_alerts=[],
            disclaimer=DISCLAIMER_TEXT,
            schema_version=1,
            metadata=payload.metadata,
            created_at=now,
        ),
        meta=MetaInfo(source_tier="non_ayurvedic_blocked"),
    )


def _serialize_scan(doc: dict) -> SafetyReportResponse:
    return SafetyReportResponse(
        scan_id=str(doc["_id"]),
        product_name=doc["product_name"],
        brand_name=doc.get("brand_name"),
        is_ayurvedic=bool(doc.get("is_ayurvedic", True)),
        product_category=doc.get("product_category", "ayurvedic"),
        analysis_blocked=bool(doc.get("analysis_blocked", False)),
        block_message=doc.get("block_message"),
        image_urls=doc.get("image_urls") or [],
        ocr_confidence=float(doc.get("ocr_confidence", 1.0)),
        blur_warning=bool(doc.get("blur_warning", False)),
        raw_extracted_ingredients=doc.get("raw_extracted_ingredients") or [],
        analyzed_ingredients=[AnalyzedIngredient(**item) for item in doc.get("analyzed_ingredients") or []],
        safety_score=int(doc["safety_score"]) if doc.get("safety_score") is not None else None,
        safety_grade=doc.get("safety_grade"),
        dosha_used=doc.get("dosha_used"),
        dosha_insights=doc.get("dosha_insights") or [],
        personal_alerts=doc.get("personal_alerts") or [],
        disclaimer=doc.get("disclaimer", DISCLAIMER_TEXT),
        schema_version=doc.get("schema_version", 1),
        metadata=doc.get("metadata") or {},
        created_at=doc["created_at"],
    )


@router.post("/extract", response_model=APIResponse[ExtractIngredientsResponse])
@limiter.limit("10/minute")
async def extract_label_ingredients(
    request: Request,
    files: list[UploadFile] = File(..., description="Upload 1 to 3 product label photos"),
    current_user: dict | None = Depends(get_optional_user),
):
    if not (1 <= len(files) <= 3):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please upload between 1 and 3 label photos.",
        )

    extracted = await extract_ingredients_from_images(files)
    return APIResponse(
        data=extracted,
        meta=MetaInfo(source_tier="ai_ocr"),
    )


@router.post("/analyze", response_model=APIResponse[SafetyReportResponse])
@limiter.limit("20/minute")
async def analyze_product_ingredients(
    request: Request,
    payload: AnalyzeIngredientsRequest,
    current_user: dict | None = Depends(get_optional_user),
    db: AsyncDatabase = Depends(get_db),
):
    cleaned_inputs = list(dict.fromkeys(i.strip() for i in payload.ingredients if i.strip()))
    if not cleaned_inputs:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide at least one non-empty ingredient.",
        )

    now = datetime.now(timezone.utc)
    is_blocked, detected_category, block_reason = _detect_non_ayurvedic_payload(payload, cleaned_inputs)
    if is_blocked:
        return _blocked_response(payload, cleaned_inputs, detected_category, block_reason or "", now)

    matched_db, unmatched = await match_ingredients_in_db(db, cleaned_inputs)

    has_ayurvedic_herb = any(
        cat in ("ayurvedic_herb", "mineral_bhasma")
        for _, _, _, cat in matched_db.values()
    )
    joined_ingredients = " ".join(cleaned_inputs).lower()
    otc_hit = next(
        (m for m in _NON_AYURVEDIC_OTC_ACTIVES if re.search(rf"\b{re.escape(m)}\b", joined_ingredients)),
        None,
    )
    if not has_ayurvedic_herb and otc_hit is not None:
        return _blocked_response(
            payload,
            cleaned_inputs,
            "cosmetic_non_ayurvedic",
            f"contains conventional synthetic active '{otc_hit}' with no Ayurvedic herbs",
            now,
        )

    resolved_fallback = await resolve_unmatched_ingredients(db, unmatched) if unmatched else {}

    analyzed_list: list[AnalyzedIngredient] = []
    contras_map: dict[str, list[str]] = {}
    ayurvedic_props_map: dict[str, dict | None] = {}

    for raw in cleaned_inputs:
        if raw in matched_db:
            item, contras, ayur_props, _ = matched_db[raw]
        else:
            item, contras = resolved_fallback[raw]
            ayur_props = None
        analyzed_list.append(item)
        contras_map[raw] = contras
        ayurvedic_props_map[raw] = ayur_props

    health_profile = current_user.get("health_profile") if current_user else None
    dosha_profile = current_user.get("dosha_profile") if current_user else None

    score, grade, personal_alerts, dosha_used, dosha_insights = compute_safety_score_and_alerts(
        analyzed_items=analyzed_list,
        contraindications_map=contras_map,
        health_profile=health_profile,
        dosha_profile=dosha_profile,
        ayurvedic_props_map=ayurvedic_props_map,
    )

    tiers = {item.verification_tier for item in analyzed_list}
    if "ai_estimated" in tiers:
        source_tier = "db_plus_ai_estimate"
    elif "api_fallback" in tiers:
        source_tier = "db_plus_api_fallback"
    else:
        source_tier = "db_verified"

    scan_doc = {
        "user_id": current_user["_id"] if current_user else None,
        "product_name": payload.product_name.strip(),
        "brand_name": payload.brand_name.strip() if payload.brand_name else None,
        "is_ayurvedic": True,
        "product_category": "ayurvedic",
        "analysis_blocked": False,
        "block_message": None,
        "image_urls": payload.image_urls,
        "ocr_confidence": payload.ocr_confidence,
        "blur_warning": payload.blur_warning,
        "raw_extracted_ingredients": cleaned_inputs,
        "analyzed_ingredients": [item.model_dump() for item in analyzed_list],
        "safety_score": score,
        "safety_grade": grade,
        "dosha_used": dosha_used,
        "dosha_insights": dosha_insights,
        "personal_alerts": personal_alerts,
        "disclaimer": DISCLAIMER_TEXT,
        "schema_version": 1,
        "metadata": payload.metadata,
        "created_at": now,
    }
    res = await db.product_scans.insert_one(scan_doc)
    scan_doc["_id"] = res.inserted_id

    return APIResponse(
        data=_serialize_scan(scan_doc),
        meta=MetaInfo(source_tier=source_tier),
    )


@router.get("/history", response_model=APIResponse[PaginatedData[SafetyReportResponse]])
async def get_scan_history(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    query = {"user_id": current_user["_id"], "analysis_blocked": {"$ne": True}}
    skip = (page - 1) * limit
    total = await db.product_scans.count_documents(query)
    docs = (
        await db.product_scans.find(query)
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )
    return APIResponse(
        data=PaginatedData(
            items=[_serialize_scan(d) for d in docs],
            total=total,
            page=page,
            limit=limit,
            has_next=(skip + len(docs)) < total,
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )