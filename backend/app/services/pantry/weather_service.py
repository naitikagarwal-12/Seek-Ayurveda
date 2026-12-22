import httpx
from pymongo.asynchronous.database import AsyncDatabase
from app.models.pantry import WeatherSnapshot
from app.services.cache_service import get_cached, set_cached
from app.services.vaidya.geocode_service import geocode_india_location

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
WEATHER_TTL_SECONDS = 3 * 60 * 60  # 3 hours


def _describe_wmo_code(code: int | None) -> str:
    if code is None:
        return "unknown"
    if code == 0:
        return "clear_sky"
    if code in (1, 2, 3):
        return "partly_cloudy"
    if code in (45, 48):
        return "foggy"
    if code in (51, 53, 55, 56, 57):
        return "drizzle"
    if code in (61, 63, 65, 66, 67, 80, 81, 82):
        return "rain"
    if code in (71, 73, 75, 77, 85, 86):
        return "snow"
    if code in (95, 96, 99):
        return "thunderstorm"
    return "mixed"


async def get_live_weather(
    db: AsyncDatabase,
    lat: float | None = None,
    lng: float | None = None,
    city: str | None = None,
) -> WeatherSnapshot | None:
    if (lat is None or lng is None) and city:
        coords = await geocode_india_location(db, city=city)
        if coords is None:
            return None
        lng, lat = coords

    if lat is None or lng is None:
        return None

    r_lat = round(float(lat), 2)
    r_lng = round(float(lng), 2)
    cache_key = f"weather:{r_lat:.2f}:{r_lng:.2f}"

    cached = await get_cached(db, cache_key)
    if cached and "temperature_c" in cached:
        return WeatherSnapshot(
            temperature_c=float(cached["temperature_c"]),
            humidity_pct=cached.get("humidity_pct"),
            weather_code=cached.get("weather_code"),
            condition=cached.get("condition", "unknown"),
            city=city or cached.get("city"),
            lat=r_lat,
            lng=r_lng,
            cached=True,
        )

    params = {
        "latitude": r_lat,
        "longitude": r_lng,
        "current": "temperature_2m,relative_humidity_2m,weather_code",
        "timezone": "auto",
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(OPEN_METEO_URL, params=params)
            if resp.status_code != 200:
                return None
            current = resp.json().get("current") or {}
    except (httpx.HTTPError, ValueError):
        return None

    if "temperature_2m" not in current:
        return None

    temp_c = round(float(current["temperature_2m"]), 1)
    humidity = current.get("relative_humidity_2m")
    humidity_val = round(float(humidity), 1) if humidity is not None else None
    wmo_code = int(current["weather_code"]) if current.get("weather_code") is not None else None
    condition = _describe_wmo_code(wmo_code)

    payload = {
        "temperature_c": temp_c,
        "humidity_pct": humidity_val,
        "weather_code": wmo_code,
        "condition": condition,
        "city": city,
    }
    await set_cached(
        db=db,
        cache_key=cache_key,
        provider="open_meteo",
        payload=payload,
        ttl_seconds=WEATHER_TTL_SECONDS,
    )

    return WeatherSnapshot(
        temperature_c=temp_c,
        humidity_pct=humidity_val,
        weather_code=wmo_code,
        condition=condition,
        city=city,
        lat=r_lat,
        lng=r_lng,
        cached=False,
    )