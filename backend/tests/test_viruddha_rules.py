from datetime import datetime, timezone
from app.models.pantry import MatchedRecipe, WeatherSnapshot
from app.services.pantry.recipe_service import _reconcile_ingredients, _score_and_rank_recipes
from app.services.pantry.rules_engine import check_viruddha_ahara, determine_ritucharya


def test_viruddha_ahara_flags_incompatible_pairs():
    warnings = check_viruddha_ahara(["Milk", "Fish", "Banana", "Honey", "Ghee", "Ginger"])
    pairs = {tuple(sorted(w.pair)) for w in warnings}
    assert ("fish", "milk") in pairs
    assert ("banana", "milk") in pairs
    assert ("ghee", "honey") in pairs

    milk_fish = next(w for w in warnings if set(w.pair) == {"milk", "fish"})
    assert milk_fish.severity == "high"


def test_viruddha_ahara_allows_safe_ayurvedic_pantry():
    warnings = check_viruddha_ahara(["moong dal", "rice", "ginger", "turmeric", "ghee", "bottle gourd"])
    assert warnings == []


def test_ritucharya_respects_season_and_live_weather_extremes():
    winter_dt = datetime(2026, 12, 22, 12, 0, tzinfo=timezone.utc)
    season, advice = determine_ritucharya(None, now=winter_dt)
    assert season == "Hemanta"
    assert "Hemanta" in advice

    hot_weather = WeatherSnapshot(temperature_c=40.5, humidity_pct=20.0, condition="clear_sky", lat=26.91, lng=75.78)
    assert determine_ritucharya(hot_weather, now=winter_dt)[0] == "Grishma"

    rainy_weather = WeatherSnapshot(temperature_c=27.0, humidity_pct=85.0, condition="rain", lat=19.07, lng=72.87)
    assert determine_ritucharya(rainy_weather, now=winter_dt)[0] == "Varsha"


def test_reconcile_ingredients_tracks_missing_items_and_ignores_water():
    matched, missing, pct = _reconcile_ingredients(
        ["bottle gourd", "peas", "ginger", "cumin", "water", "ghee"],
        user_tokens={"bottle gourd", "peas", "ginger"},
    )
    assert matched == ["bottle gourd", "peas", "ginger"]
    assert missing == ["cumin", "ghee"]
    assert pct == 60.0


def test_priority_ranking_prefers_warm_healthy_safe_dish_over_unsafe_or_heavy():
    cool_weather = WeatherSnapshot(
        temperature_c=14.0,
        humidity_pct=45.0,
        condition="clear_sky",
        city="Jaipur",
        lat=26.91,
        lng=75.78,
    )
    warm_healthy = MatchedRecipe(
        title="Warm Lauki Ginger Soup",
        description="Light warm cooked soup.",
        dosha_tags=["Vata", "Tridosha"],
        ritucharya_tags=["Hemanta", "Shishira"],
        matched_ingredients=["bottle gourd", "ginger", "tomato", "coriander"],
        missing_ingredients=["cumin"],
        steps=["Simmer bottle gourd, tomato, and ginger until tender."],
        source="ai_generated",
    )
    heavy_cold = MatchedRecipe(
        title="Cold Cheese Bread Salad",
        description="Chilled raw salad with bread and cream.",
        dosha_tags=["Pitta"],
        ritucharya_tags=["Grishma"],
        matched_ingredients=["bread", "cheese", "cream", "cucumber"],
        missing_ingredients=["olive oil", "oregano"],
        steps=["Toss cold cucumber with cream and cheese."],
        source="ai_generated",
    )
    viruddha_bad = MatchedRecipe(
        title="Fish Milk Curry",
        description="Incompatible curry.",
        dosha_tags=["Vata"],
        ritucharya_tags=["Hemanta"],
        matched_ingredients=["fish", "milk", "ginger"],
        missing_ingredients=[],
        steps=["Cook fish in milk."],
        source="ai_generated",
    )

    ranked = _score_and_rank_recipes(
        candidates=[(heavy_cold, 60), (viruddha_bad, 80), (warm_healthy, 92)],
        user_tokens={"bottle gourd", "ginger", "tomato", "coriander", "bread", "cheese", "cream", "cucumber", "fish", "milk"},
        dosha="Vata",
        ritucharya_tag="Hemanta",
        weather=cool_weather,
        max_recipes=5,
    )

    assert len(ranked) == 3
    assert ranked[0].title == "Warm Lauki Ginger Soup"
    assert ranked[0].priority_rank == 1
    assert ranked[0].missing_count == 1
    assert ranked[0].viruddha_safe is True
    fish_curry = next(r for r in ranked if r.title == "Fish Milk Curry")
    assert fish_curry.viruddha_safe is False
    assert fish_curry.priority_score < ranked[0].priority_score - 25