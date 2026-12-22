from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from pymongo.asynchronous.database import AsyncDatabase
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import get_current_user, get_optional_user
from app.models.common import APIResponse, MetaInfo, PaginatedData
from app.models.pantry import (
    BookmarkToggleRequest,
    BookmarkToggleResponse,
    DetectIngredientsResponse,
    MatchedRecipe,
    PantryBookmarkItem,
    PantryRecipeRequest,
    PantryRecipeResponse,
)
from app.services.pantry.recipe_service import get_ranked_pantry_recipes
from app.services.pantry.rules_engine import check_viruddha_ahara, determine_ritucharya
from app.services.pantry.vision_service import detect_pantry_ingredients
from app.services.pantry.weather_service import get_live_weather
from app.utils.normalizer import normalize_pantry_item

router = APIRouter(prefix="/api/v1/pantry", tags=["Ayush Pantry"])


def _extract_user_coords(user: dict | None) -> tuple[float | None, float | None, str | None]:
    if not user:
        return None, None, None
    loc = user.get("default_location") or {}
    city = loc.get("city")
    geo = loc.get("location") or {}
    coords = geo.get("coordinates")
    if isinstance(coords, list) and len(coords) == 2:
        return float(coords[1]), float(coords[0]), city
    return loc.get("latitude"), loc.get("longitude"), city


@router.post("/detect", response_model=APIResponse[DetectIngredientsResponse])
@limiter.limit("10/minute")
async def detect_fridge_ingredients(
    request: Request,
    file: UploadFile = File(..., description="Upload 1 fridge or pantry photo"),
    current_user: dict | None = Depends(get_optional_user),
):
    result = await detect_pantry_ingredients(file)
    return APIResponse(data=result, meta=MetaInfo(source_tier="ai_vision"))


@router.post("/recipes", response_model=APIResponse[PantryRecipeResponse])
@limiter.limit("20/minute")
async def get_pantry_recipes(
    request: Request,
    payload: PantryRecipeRequest,
    current_user: dict | None = Depends(get_optional_user),
    db: AsyncDatabase = Depends(get_db),
):
    normalized = list(
        dict.fromkeys(
            norm for raw in payload.ingredients if (norm := normalize_pantry_item(raw)) and len(norm) >= 2
        )
    )
    if not normalized:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide at least one valid ingredient.",
        )

    if (payload.lat is None) != (payload.lng is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide both 'lat' and 'lng', or pass 'city'.",
        )

    lat, lng, city = payload.lat, payload.lng, payload.city
    if lat is None and lng is None and not city:
        lat, lng, city = _extract_user_coords(current_user)

    weather = await get_live_weather(db, lat=lat, lng=lng, city=city)
    now = datetime.now(timezone.utc)
    ritucharya_tag, ritucharya_advice = determine_ritucharya(weather, now=now)
    viruddha_warnings = check_viruddha_ahara(normalized)

    dosha_used = payload.dosha
    if not dosha_used and current_user:
        dosha_used = (current_user.get("dosha_profile") or {}).get("primary")

    ranked_recipes, top_ai_recipe = await get_ranked_pantry_recipes(
        db=db,
        normalized_ingredients=normalized,
        dosha=dosha_used,
        ritucharya_tag=ritucharya_tag,
        weather=weather,
        meal_type=payload.meal_type,
        viruddha_warnings=viruddha_warnings,
        max_recipes=payload.max_recipes,
    )

    log_id: str | None = None
    if payload.save_log:
        log_doc = {
            "user_id": current_user["_id"] if current_user else None,
            "ingredients": normalized,
            "dosha_used": dosha_used,
            "weather": weather.model_dump() if weather else None,
            "ritucharya_tag": ritucharya_tag,
            "viruddha_warnings": [w.model_dump() for w in viruddha_warnings],
            "matched_recipes": [r.model_dump() for r in ranked_recipes],
            "ai_generated_recipe": top_ai_recipe.model_dump() if top_ai_recipe else None,
            "is_bookmarked": False,
            "schema_version": 1,
            "metadata": payload.metadata,
            "created_at": now,
            "updated_at": now,
        }
        res = await db.pantry_logs.insert_one(log_doc)
        log_id = str(res.inserted_id)

    has_db = any(r.source == "db_verified" for r in ranked_recipes)
    has_ai = any(r.source == "ai_generated" for r in ranked_recipes)
    if has_db and has_ai:
        source_tier = "db_plus_ai_recipes"
    elif has_ai:
        source_tier = "ai_generated_recipes"
    else:
        source_tier = "db_verified"

    return APIResponse(
        data=PantryRecipeResponse(
            log_id=log_id,
            normalized_ingredients=normalized,
            dosha_used=dosha_used,
            weather=weather,
            ritucharya_tag=ritucharya_tag,
            ritucharya_advice=ritucharya_advice,
            viruddha_warnings=viruddha_warnings,
            total_recipes=len(ranked_recipes),
            matched_recipes=ranked_recipes,
            ai_generated_recipe=top_ai_recipe,
            is_bookmarked=False,
            schema_version=1,
            metadata=payload.metadata,
            created_at=now,
        ),
        meta=MetaInfo(source_tier=source_tier),
    )


@router.get("/bookmarks", response_model=APIResponse[PaginatedData[PantryBookmarkItem]])
async def list_pantry_bookmarks(
    bookmarked_only: bool = Query(default=True),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    query: dict = {"user_id": current_user["_id"]}
    if bookmarked_only:
        query["is_bookmarked"] = True

    skip = (page - 1) * limit
    total = await db.pantry_logs.count_documents(query)
    docs = (
        await db.pantry_logs.find(query)
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )

    items: list[PantryBookmarkItem] = []
    for doc in docs:
        matched = [MatchedRecipe(**r) for r in doc.get("matched_recipes") or []]
        ai_rec = MatchedRecipe(**doc["ai_generated_recipe"]) if doc.get("ai_generated_recipe") else None
        top_title = matched[0].title if matched else (ai_rec.title if ai_rec else None)
        items.append(
            PantryBookmarkItem(
                log_id=str(doc["_id"]),
                ingredients=doc.get("ingredients") or [],
                dosha_used=doc.get("dosha_used"),
                ritucharya_tag=doc.get("ritucharya_tag", "Hemanta"),
                top_recipe_title=top_title,
                matched_recipes=matched,
                ai_generated_recipe=ai_rec,
                is_bookmarked=bool(doc.get("is_bookmarked", False)),
                created_at=doc["created_at"],
            )
        )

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


@router.patch("/bookmarks/{log_id}", response_model=APIResponse[BookmarkToggleResponse])
async def toggle_pantry_bookmark(
    log_id: str,
    payload: BookmarkToggleRequest | None = None,
    current_user: dict = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_db),
):
    if not ObjectId.is_valid(log_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid log_id format.")

    oid = ObjectId(log_id)
    doc = await db.pantry_logs.find_one({"_id": oid, "user_id": current_user["_id"]})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pantry log not found.")

    if payload and payload.is_bookmarked is not None:
        new_state = payload.is_bookmarked
    else:
        new_state = not bool(doc.get("is_bookmarked", False))

    now = datetime.now(timezone.utc)
    await db.pantry_logs.update_one(
        {"_id": oid},
        {"$set": {"is_bookmarked": new_state, "updated_at": now}},
    )
    return APIResponse(
        data=BookmarkToggleResponse(log_id=log_id, is_bookmarked=new_state, updated_at=now),
        meta=MetaInfo(source_tier="db_verified"),
    )