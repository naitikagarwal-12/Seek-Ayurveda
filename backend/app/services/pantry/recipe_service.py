import re
from typing import Literal
from pydantic import BaseModel, Field
from pymongo.asynchronous.database import AsyncDatabase
from app.core.ai_client import generate_structured
from app.core.config import settings
from app.models.pantry import MatchedRecipe, RitucharyaSeason, ViruddhaWarning, WeatherSnapshot
from app.services.pantry.rules_engine import check_viruddha_ahara
from app.utils.normalizer import normalize_pantry_item

_WARM_COOKED_CUES = (
    "soup", "stew", "khichdi", "sabzi", "curry", "dal", "broth", "kadha", "porridge",
    "stir-fry", "stir fry", "saute", "roast", "warm", "masala", "paratha", "pulao", "tea",
)
_COOL_RAW_CUES = (
    "salad", "raita", "smoothie", "juice", "chaat", "cooler", "chilled", "cold", "lassi", "fresh bowl",
)
_HEAVY_REFINED_TOKENS = {
    "bread", "white bread", "cheese", "cream", "chocolate", "sugar", "mayonnaise", "ketchup", "butter",
}
_WHOLESOME_TOKENS = {
    "bottle gourd", "ginger", "turmeric", "moong dal", "spinach", "carrot", "coriander", "mint",
    "peas", "cucumber", "pomegranate", "tomato", "cumin", "garlic", "lemon", "apple", "oats", "millet",
}
_TRIVIAL_STAPLES = {"water", "drinking water", "warm water", "hot water"}


def _extract_string_list(val) -> list[str]:
    if not val:
        return []
    if isinstance(val, str):
        return [val]
    out: list[str] = []
    for item in val:
        if isinstance(item, str) and item.strip():
            out.append(item.strip())
        elif isinstance(item, dict) and item.get("name"):
            out.append(str(item["name"]).strip())
    return out


def _matches_user_pantry(ingredient: str, user_tokens: set[str]) -> bool:
    if ingredient in user_tokens:
        return True
    for tok in user_tokens:
        if len(tok) >= 3 and re.search(rf"\b{re.escape(tok)}\b", ingredient):
            return True
    return False


def _reconcile_ingredients(
    recipe_items: list[str],
    user_tokens: set[str],
) -> tuple[list[str], list[str], float]:
    matched: list[str] = []
    missing: list[str] = []
    seen: set[str] = set()

    for raw in recipe_items:
        norm = normalize_pantry_item(raw)
        if not norm or norm in _TRIVIAL_STAPLES or norm in seen:
            continue
        seen.add(norm)
        if _matches_user_pantry(norm, user_tokens):
            matched.append(norm)
        else:
            missing.append(norm)

    total = len(matched) + len(missing)
    pct = round((len(matched) / total) * 100.0, 1) if total > 0 else 0.0
    return matched, missing, pct


def _infer_dish_thermal_nature(title: str, description: str, steps: list[str]) -> Literal["warm", "cooling", "neutral"]:
    text = f"{title} {description} {' '.join(steps[:2])}".lower()
    warm_hits = sum(1 for kw in _WARM_COOKED_CUES if kw in text)
    cool_hits = sum(1 for kw in _COOL_RAW_CUES if kw in text)
    if warm_hits > cool_hits:
        return "warm"
    if cool_hits > warm_hits:
        return "cooling"
    return "neutral"


def _compute_health_score(all_ings: list[str], thermal: str, ai_hint: int | None = None) -> int:
    ing_set = set(all_ings)
    wholesome_hits = len(ing_set.intersection(_WHOLESOME_TOKENS))
    heavy_hits = len(ing_set.intersection(_HEAVY_REFINED_TOKENS))

    rule_score = 78 + min(wholesome_hits * 4, 18) - min(heavy_hits * 9, 28)
    if thermal == "warm":
        rule_score += 2
    rule_score = max(40, min(98, rule_score))

    if ai_hint is not None:
        blended = round(0.6 * rule_score + 0.4 * max(40, min(98, ai_hint)))
        return int(max(40, min(98, blended)))
    return int(rule_score)


def _compute_dosha_score(dosha: str | None, dosha_tags: list[str], thermal: str, all_ings: list[str]) -> int:
    if not dosha:
        return 85
    d_low = dosha.lower()
    tags_low = [t.lower() for t in dosha_tags]

    if any(d_low in t for t in tags_low):
        score = 95
    elif any("tridosha" in t or "all" in t or "balanced" in t for t in tags_low):
        score = 84
    else:
        score = 62

    ing_set = set(all_ings)
    if d_low == "vata":
        if thermal == "cooling":
            score -= 12
        elif thermal == "warm":
            score += 3
    elif d_low == "pitta":
        if thermal == "cooling":
            score += 3
        if "green chili" in ing_set or "red chili powder" in ing_set:
            score -= 8
    elif d_low == "kapha":
        if ing_set.intersection({"cheese", "cream", "butter", "bread"}):
            score -= 12
        if thermal == "warm":
            score += 3

    return int(max(30, min(100, score)))


def _compute_weather_ritucharya_score(
    ritucharya_tag: RitucharyaSeason,
    ritu_tags: list[str],
    weather: WeatherSnapshot | None,
    thermal: str,
) -> int:
    tags_low = [t.lower() for t in ritu_tags]
    if ritucharya_tag.lower() in tags_low:
        score = 90
    elif any("all" in t for t in tags_low):
        score = 80
    else:
        score = 68

    temp = weather.temperature_c if weather is not None else None
    cond = (weather.condition or "").lower() if weather is not None else ""

    if temp is not None:
        if temp <= 20.0:
            score += 8 if thermal == "warm" else (-18 if thermal == "cooling" else 0)
        elif temp >= 32.0:
            score += 8 if thermal == "cooling" else (-8 if thermal == "warm" else 0)
        else:
            score += 4
        if cond in ("rain", "drizzle", "thunderstorm"):
            score += 6 if thermal == "warm" else -12
    else:
        if ritucharya_tag in ("Hemanta", "Shishira", "Varsha"):
            score += 6 if thermal == "warm" else (-12 if thermal == "cooling" else 0)
        elif ritucharya_tag in ("Grishma", "Sharad"):
            score += 6 if thermal == "cooling" else 0

    return int(max(35, min(100, score)))


def _score_and_rank_recipes(
    candidates: list[tuple[MatchedRecipe, int | None]],
    user_tokens: set[str],
    dosha: str | None,
    ritucharya_tag: RitucharyaSeason,
    weather: WeatherSnapshot | None,
    max_recipes: int,
) -> list[MatchedRecipe]:
    deduped: list[tuple[MatchedRecipe, int | None]] = []
    seen_titles: set[str] = set()
    for recipe, ai_health_hint in candidates:
        t_key = normalize_pantry_item(recipe.title)
        if not t_key or t_key in seen_titles:
            continue
        seen_titles.add(t_key)
        deduped.append((recipe, ai_health_hint))

    scored: list[MatchedRecipe] = []
    for recipe, ai_health_hint in deduped:
        raw_pool = list(recipe.matched_ingredients) + list(recipe.missing_ingredients)
        matched, missing, pct = _reconcile_ingredients(raw_pool, user_tokens)
        all_ings = matched + missing

        thermal = _infer_dish_thermal_nature(recipe.title, recipe.description, recipe.steps)
        health = _compute_health_score(all_ings, thermal, ai_hint=ai_health_hint)
        dosha_score = _compute_dosha_score(dosha, recipe.dosha_tags, thermal, all_ings)
        weather_score = _compute_weather_ritucharya_score(ritucharya_tag, recipe.ritucharya_tags, weather, thermal)

        # Reward both high match ratio and using multiple fridge ingredients
        utilization_bonus = min(len(matched) * 4.0, 20.0)
        coverage_score = min(100.0, pct * 0.85 + utilization_bonus)

        recipe_viruddha = check_viruddha_ahara(all_ings)
        viruddha_safe = len(recipe_viruddha) == 0

        priority = (
            0.30 * health
            + 0.25 * dosha_score
            + 0.25 * weather_score
            + 0.20 * coverage_score
        )
        if recipe.source == "db_verified":
            priority += 2.5
        if not viruddha_safe:
            priority -= 35.0
        priority = round(max(0.0, min(100.0, priority)), 1)

        weather_note = (
            f"{weather.temperature_c}°C in {weather.city}"
            if weather and weather.city
            else (f"{weather.temperature_c}°C weather" if weather else f"{ritucharya_tag} season")
        )
        missing_note = (
            "all ingredients available"
            if len(missing) == 0
            else f"needs {len(missing)} missing item(s)"
        )
        reason_parts = [
            f"Health {health}/100",
            f"{dosha or 'Balanced'} Dosha fit {dosha_score}/100",
            f"{ritucharya_tag} ({weather_note}) fit {weather_score}/100",
            f"uses {len(matched)} fridge item(s) ({missing_note})",
        ]
        if not viruddha_safe:
            reason_parts.append("flagged for Viruddha Ahara review")

        recipe.matched_ingredients = matched
        recipe.missing_ingredients = missing
        recipe.missing_count = len(missing)
        recipe.match_percentage = pct
        recipe.health_score = health
        recipe.dosha_match_score = dosha_score
        recipe.weather_ritucharya_score = weather_score
        recipe.priority_score = priority
        recipe.viruddha_safe = viruddha_safe
        recipe.ranking_reason = "; ".join(reason_parts) + "."
        scored.append(recipe)

    scored.sort(
        key=lambda r: (r.priority_score, r.health_score, len(r.matched_ingredients), -r.missing_count),
        reverse=True,
    )

    final_list = scored[:max_recipes]
    for idx, rec in enumerate(final_list, start=1):
        rec.priority_rank = idx
    return final_list


async def match_recipes_in_db(
    db: AsyncDatabase,
    normalized_ingredients: list[str],
    meal_type: str | None = None,
    limit: int = 8,
) -> list[MatchedRecipe]:
    if not normalized_ingredients:
        return []

    user_tokens = list(dict.fromkeys(normalized_ingredients))
    min_required = 2 if len(user_tokens) >= 4 else 1

    match_stage: dict = {}
    if meal_type and meal_type.strip():
        match_stage["meal_type"] = {"$regex": meal_type.strip(), "$options": "i"}

    pipeline: list[dict] = []
    if match_stage:
        pipeline.append({"$match": match_stage})

    pipeline.extend(
        [
            {
                "$addFields": {
                    "_raw_ing_arr": {
                        "$ifNull": [
                            "$normalized_ingredients",
                            {"$ifNull": ["$core_ingredients", {"$ifNull": ["$ingredients", []]}]},
                        ]
                    }
                }
            },
            {
                "$addFields": {
                    "_norm_ings": {
                        "$map": {
                            "input": "$_raw_ing_arr",
                            "as": "item",
                            "in": {
                                "$toLower": {
                                    "$cond": [
                                        {"$eq": [{"$type": "$$item"}, "string"]},
                                        "$$item",
                                        {"$ifNull": ["$$item.name", ""]},
                                    ]
                                }
                            },
                        }
                    }
                }
            },
            {
                "$addFields": {
                    "_matched_ings": {"$setIntersection": ["$_norm_ings", user_tokens]},
                    "_total_ings": {"$size": "$_norm_ings"},
                }
            },
            {
                "$addFields": {
                    "_match_count": {"$size": "$_matched_ings"},
                    "_match_pct": {
                        "$cond": [
                            {"$gt": ["$_total_ings", 0]},
                            {"$multiply": [{"$divide": [{"$size": "$_matched_ings"}, "$_total_ings"]}, 100]},
                            0,
                        ]
                    },
                }
            },
            {"$match": {"_match_count": {"$gte": min_required}}},
            {"$sort": {"_match_pct": -1, "_match_count": -1}},
            {"$limit": limit},
        ]
    )

    cursor = await db.recipes.aggregate(pipeline)
    docs = await cursor.to_list(length=limit)

    recipes: list[MatchedRecipe] = []
    for doc in docs:
        norm_ings = [i for i in doc.get("_norm_ings") or [] if i]
        matched = [i for i in doc.get("_matched_ings") or [] if i]
        missing = [i for i in norm_ings if i not in matched]

        recipes.append(
            MatchedRecipe(
                id=str(doc["_id"]),
                title=doc.get("title") or doc.get("name") or "Ayurvedic Recipe",
                description=doc.get("description") or "",
                meal_type=_extract_string_list(doc.get("meal_type") or doc.get("meal_types")),
                dosha_tags=_extract_string_list(
                    doc.get("dosha_tags") or doc.get("suitable_doshas") or doc.get("doshas")
                ),
                ritucharya_tags=_extract_string_list(
                    doc.get("ritucharya_tags") or doc.get("seasons") or doc.get("season_tags")
                ),
                matched_ingredients=matched,
                missing_ingredients=missing,
                missing_count=len(missing),
                match_percentage=round(float(doc.get("_match_pct", 0.0)), 1),
                prep_time_mins=doc.get("prep_time_mins") or doc.get("prep_time_minutes"),
                steps=_extract_string_list(doc.get("steps") or doc.get("instructions")),
                ayurvedic_benefits=doc.get("ayurvedic_benefits") or doc.get("benefits"),
                source="db_verified",
            )
        )
    return recipes


class AIRecipeItem(BaseModel):
    title: str = Field(..., max_length=120)
    description: str = Field(..., max_length=280)
    meal_type: list[str] = Field(default_factory=list, max_length=3)
    dosha_tags: list[str] = Field(default_factory=list, max_length=3)
    ritucharya_tags: list[str] = Field(default_factory=list, max_length=3)
    ingredients_from_pantry: list[str] = Field(..., min_length=1, max_length=15)
    missing_ingredients: list[str] = Field(default_factory=list, max_length=8)
    estimated_health_score: int = Field(default=85, ge=40, le=98)
    prep_time_mins: int = Field(default=20, ge=5, le=120)
    steps: list[str] = Field(..., min_length=2, max_length=7)
    ayurvedic_benefits: str = Field(..., max_length=280)


class AIMultiRecipeOutput(BaseModel):
    recipes: list[AIRecipeItem] = Field(..., min_length=1, max_length=6)


AI_MULTI_RECIPE_PROMPT = (
    "You are an expert Ayurvedic chef and clinical nutrition guide creating practical Indian home recipes. "
    "Generate MULTIPLE distinct, realistic recipes that maximize the user's available fridge/pantry ingredients. "
    "RULES:\n"
    "1. DIVERSITY: Each recipe must be a genuinely different dish style (e.g., warm sabzi/curry, nourishing soup/stew, "
    "khichdi/one-pot meal, light snack/chaat, or wholesome breakfast/toast) tailored to the user's Dosha and current local temperature/season.\n"
    "2. HONEST MISSING ITEMS: Put ONLY items present in the user's pantry list inside 'ingredients_from_pantry'. "
    "Put EVERY extra ingredient required to actually cook the dish (including spices, oil/ghee, salt, lentils, or herbs "
    "NOT in the user's list) inside 'missing_ingredients'. Do NOT hide missing ingredients in the steps.\n"
    "3. STRICT VIRUDDHA AHARA SAFETY: NEVER combine any Viruddha Ahara incompatible pairs flagged in the prompt.\n"
    "4. HEALTH FIRST: Prioritize wholesome, freshly cooked Ayurvedic meals suited to the temperature and Dosha; "
    "skip junk snacks like plain chocolate.\n"
    "5. Keep steps clear, actionable, and concise."
)


async def _generate_multiple_ai_recipes(
    normalized_ingredients: list[str],
    dosha: str | None,
    ritucharya_tag: RitucharyaSeason,
    weather: WeatherSnapshot | None,
    meal_type: str | None,
    viruddha_warnings: list[ViruddhaWarning],
    exclude_titles: list[str],
    count: int,
) -> list[tuple[MatchedRecipe, int]]:
    if not settings.GEMINI_API_KEY or count <= 0:
        return []

    avoid_lines = [f"- Avoid combining {w.pair[0]} + {w.pair[1]} ({w.reason})" for w in viruddha_warnings]
    weather_summary = (
        f"{weather.temperature_c}°C, humidity {weather.humidity_pct}%, condition: {weather.condition}"
        + (f", location: {weather.city}" if weather.city else "")
        if weather
        else "Live weather unavailable; follow Ritucharya season."
    )

    prompt = (
        f"Generate exactly {count} distinct, practical Ayurvedic/Indian recipes.\n"
        f"User's available fridge/pantry ingredients: {', '.join(normalized_ingredients)}\n"
        f"User's Dosha: {dosha or 'Tridosha / Balanced'}\n"
        f"Current Ritucharya Season: {ritucharya_tag}\n"
        f"Current Location Weather: {weather_summary}\n"
        f"Preferred Meal Type: {meal_type or 'Varied (mains, soups, light meals, snacks)'}\n"
        f"Viruddha Ahara Warnings to STRICTLY avoid:\n"
        + ("\n".join(avoid_lines) if avoid_lines else "None")
        + (f"\nDo NOT duplicate these already-matched recipes: {', '.join(exclude_titles)}" if exclude_titles else "")
    )

    try:
        out = await generate_structured(
            contents=prompt,
            response_schema=AIMultiRecipeOutput,
            system_instruction=AI_MULTI_RECIPE_PROMPT,
        )
    except Exception:
        return []

    results: list[tuple[MatchedRecipe, int]] = []
    for item in out.recipes:
        recipe = MatchedRecipe(
            id=None,
            title=item.title.strip(),
            description=item.description.strip(),
            meal_type=item.meal_type,
            dosha_tags=item.dosha_tags or ([dosha] if dosha else ["Tridosha"]),
            ritucharya_tags=item.ritucharya_tags or [ritucharya_tag],
            matched_ingredients=item.ingredients_from_pantry,
            missing_ingredients=item.missing_ingredients,
            prep_time_mins=item.prep_time_mins,
            steps=item.steps,
            ayurvedic_benefits=item.ayurvedic_benefits.strip(),
            source="ai_generated",
        )
        results.append((recipe, item.estimated_health_score))
    return results


async def get_ranked_pantry_recipes(
    db: AsyncDatabase,
    normalized_ingredients: list[str],
    dosha: str | None,
    ritucharya_tag: RitucharyaSeason,
    weather: WeatherSnapshot | None,
    meal_type: str | None,
    viruddha_warnings: list[ViruddhaWarning],
    max_recipes: int = 5,
) -> tuple[list[MatchedRecipe], MatchedRecipe | None]:
    db_recipes = await match_recipes_in_db(
        db=db,
        normalized_ingredients=normalized_ingredients,
        meal_type=meal_type,
        limit=max_recipes,
    )

    candidates: list[tuple[MatchedRecipe, int | None]] = [(r, None) for r in db_recipes]

    needed = max(0, max_recipes - len(db_recipes))
    if needed > 0:
        ai_candidates = await _generate_multiple_ai_recipes(
            normalized_ingredients=normalized_ingredients,
            dosha=dosha,
            ritucharya_tag=ritucharya_tag,
            weather=weather,
            meal_type=meal_type,
            viruddha_warnings=viruddha_warnings,
            exclude_titles=[r.title for r in db_recipes],
            count=needed,
        )
        candidates.extend(ai_candidates)

    ranked = _score_and_rank_recipes(
        candidates=candidates,
        user_tokens=set(normalized_ingredients),
        dosha=dosha,
        ritucharya_tag=ritucharya_tag,
        weather=weather,
        max_recipes=max_recipes,
    )

    top_ai = next((r for r in ranked if r.source == "ai_generated"), None)
    return ranked, top_ai