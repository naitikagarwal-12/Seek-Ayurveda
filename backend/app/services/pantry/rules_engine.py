from datetime import datetime, timezone
from app.models.pantry import RitucharyaSeason, ViruddhaWarning, WeatherSnapshot
from app.utils.normalizer import normalize_pantry_item

RITUCHARYA_ADVICE: dict[RitucharyaSeason, str] = {
    "Grishma": "Hot season (Grishma): favor cooling, hydrating, sweet/bitter foods like coconut, cucumber, mint, and light khichdi; avoid excessive chilies and fried foods.",
    "Varsha": "Monsoon season (Varsha): digestive fire (Agni) is sensitive—favor warm, freshly cooked, light meals with ginger, cumin, black pepper, and moong dal.",
    "Sharad": "Autumn season (Sharad): Pitta peaks after rains—favor cooling, slightly sweet and bitter foods like ghee, amla, rice, and leafy greens.",
    "Hemanta": "Early winter (Hemanta): Agni is strong—favor nourishing, warm, mildly unctuous meals with ghee, sesame, whole grains, and warming spices.",
    "Shishira": "Late winter (Shishira): cold and dry climate—favor warm, hearty soups, root vegetables, ginger, cinnamon, and healthy fats to balance Vata-Kapha.",
    "Vasanta": "Spring season (Vasanta): Kapha begins to melt—favor light, warm, gently spiced foods with barley, moong, honey (unheated), and bitter greens.",
}

_FOOD_GROUPS: dict[str, set[str]] = {
    "milk": {"milk", "doodh", "cow milk", "buffalo milk", "dairy milk", "paneer"},
    "fish": {"fish", "machli", "salmon", "rohu", "tuna", "prawns", "shrimp", "seafood"},
    "meat": {"chicken", "mutton", "lamb", "meat", "pork", "beef", "egg", "eggs"},
    "sour_fruit": {
        "lemon", "nimbu", "lime", "orange", "santra", "pineapple", "tamarind", "imli",
        "tomato", "kiwi", "grapefruit", "strawberry", "amla", "pomegranate", "citrus",
    },
    "banana": {"banana", "kela"},
    "melon": {"watermelon", "muskmelon", "melon", "kharbuja", "tarbooz", "cantaloupe"},
    "salt": {"salt", "namak", "rock salt", "sendha namak", "soy sauce"},
    "radish": {"radish", "mooli"},
    "curd": {"curd", "dahi", "yogurt", "yoghurt"},
    "honey": {"honey", "shahad"},
    "ghee": {"ghee", "clarified butter"},
    "nightshade": {"potato", "aloo", "brinjal", "eggplant", "baingan", "tomato"},
}

_VIRUDDHA_RULES: list[tuple[str, str, str, str, str]] = [
    (
        "milk",
        "fish",
        "high",
        "Classical Viruddha Ahara (Veerya Viruddha): milk is cooling while fish is heating; combining them is traditionally considered heavy and toxin-forming (Ama).",
        "Prepare fish and dairy-based dishes in separate meals at least 3-4 hours apart.",
    ),
    (
        "milk",
        "meat",
        "high",
        "Combining milk with meat or eggs is considered incompatible in Ayurveda and can burden digestion (Agni).",
        "Use coconut milk or spices instead of dairy milk when cooking meat or egg dishes.",
    ),
    (
        "milk",
        "sour_fruit",
        "high",
        "Acidic/sour fruits curdle milk in the stomach and may cause bloating, sluggish digestion, or skin irritation.",
        "Enjoy citrus or sour fruits on their own as a separate snack rather than blended with milk.",
    ),
    (
        "milk",
        "banana",
        "moderate",
        "Banana with milk is heavy and damp (Kapha-increasing) and can slow digestive fire when consumed regularly.",
        "If making a smoothie, use warm water or nut milk with a pinch of cardamom/cinnamon, or eat banana separately.",
    ),
    (
        "milk",
        "radish",
        "high",
        "Radish (mooli) with milk is a classical Ayurvedic incompatibility associated with digestive and skin disturbances.",
        "Avoid drinking milk or eating kheer/paneer in the same meal as radish.",
    ),
    (
        "milk",
        "salt",
        "moderate",
        "Combining salty preparations directly with plain milk is listed under Samyoga Viruddha in classical texts.",
        "Keep milk consumption separate from heavily salted dishes or savory gravies.",
    ),
    (
        "curd",
        "banana",
        "moderate",
        "Curd and banana together are heavy and mucus-forming, which can aggravate Kapha and dampen digestion.",
        "Eat curd with roasted cumin/black pepper at lunch, and keep fruit separate.",
    ),
    (
        "curd",
        "melon",
        "moderate",
        "Melons digest quickly while curd is heavy and slow-digesting, leading to fermentation and gas.",
        "Consume melons strictly alone ('eat melons alone or leave them alone').",
    ),
    (
        "milk",
        "melon",
        "high",
        "Milk is laxative/heavy while melons are diuretic and fast-digesting, often causing bloating or curdling.",
        "Keep melons completely separate from milk and dairy smoothies.",
    ),
    (
        "honey",
        "ghee",
        "moderate",
        "Equal proportions (by weight) of honey and ghee—or heating honey during cooking—is classified as Matra/Samskara Viruddha.",
        "Never cook honey directly; if using both in a dish, use unequal ratios (e.g., 2:1) and drizzle honey only after cooling.",
    ),
    (
        "curd",
        "nightshade",
        "moderate",
        "Combining curd heavily with nightshades (tomato/potato/eggplant) can be sour-heavy for sensitive Pitta/Kapha digestion.",
        "Use buttermilk (chaas) with roasted cumin and ginger instead of thick curd.",
    ),
]


def determine_ritucharya(weather: WeatherSnapshot | None, now: datetime | None = None) -> tuple[RitucharyaSeason, str]:
    dt = now or datetime.now(timezone.utc)
    month = dt.month

    if month in (5, 6):
        season: RitucharyaSeason = "Grishma"
    elif month in (7, 8):
        season = "Varsha"
    elif month in (9, 10):
        season = "Sharad"
    elif month in (11, 12):
        season = "Hemanta"
    elif month in (1, 2):
        season = "Shishira"
    else:
        season = "Vasanta"

    # Refine calendar season using live local weather extremes
    if weather is not None:
        if weather.condition in ("rain", "drizzle", "thunderstorm") and (weather.humidity_pct or 0) >= 72:
            season = "Varsha"
        elif weather.temperature_c >= 35.0:
            season = "Grishma"
        elif weather.temperature_c <= 14.0:
            season = "Shishira" if month in (1, 2) else "Hemanta"

    return season, RITUCHARYA_ADVICE[season]


def _match_group_token(normalized_items: list[str], group_name: str) -> str | None:
    terms = _FOOD_GROUPS[group_name]
    for item in normalized_items:
        if item in terms:
            return item
        words = set(item.split())
        if words.intersection(terms):
            return item
    return None


def check_viruddha_ahara(raw_ingredients: list[str]) -> list[ViruddhaWarning]:
    normalized = [normalize_pantry_item(i) for i in raw_ingredients if normalize_pantry_item(i)]
    warnings: list[ViruddhaWarning] = []
    seen_pairs: set[tuple[str, str]] = set()

    for group_a, group_b, severity, reason, suggestion in _VIRUDDHA_RULES:
        hit_a = _match_group_token(normalized, group_a)
        hit_b = _match_group_token(normalized, group_b)
        if hit_a and hit_b and hit_a != hit_b:
            pair_key = tuple(sorted((hit_a, hit_b)))
            if pair_key in seen_pairs:
                continue
            seen_pairs.add(pair_key)
            warnings.append(
                ViruddhaWarning(
                    pair=[hit_a, hit_b],
                    severity=severity,  # type: ignore[arg-type]
                    reason=reason,
                    suggestion=suggestion,
                )
            )

    return warnings