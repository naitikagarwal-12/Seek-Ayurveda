import asyncio
import math
import os
import re
import time
from pathlib import Path
from uuid import uuid4
import httpx
from pymongo.asynchronous.database import AsyncDatabase
from app.core.config import settings
from app.models.common import GeoPoint
from app.models.vaidya import VaidyaAddress, VaidyaCard, VaidyaContact, VaidyaSearchResponse

OPEN_METEO_GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
INDIA_POST_PINCODE_URL = "https://api.postalpincode.in/pincode/{pincode}"
NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search"
NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse"
PHOTON_SEARCH_URL = "https://photon.komoot.io/api/"
GEOAPIFY_PLACES_URL = "https://api.geoapify.com/v2/places"
OLA_MAPS_TEXTSEARCH_URL = "https://api.olamaps.io/places/v1/textsearch"

# Fast global public Overpass endpoints (raced with hedged fallback)
OVERPASS_ENDPOINTS = (
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.vk.com/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
)

USER_AGENT = (
    getattr(settings, "NOMINATIM_USER_AGENT", None)
    or "SeekAyurveda/1.0 (+https://seek-ayurveda.vercel.app)"
)

# In-memory TTL cache (no Redis required)
_LIVE_CACHE: dict[str, tuple[float, dict]] = {}
_GEO_CACHE: dict[str, tuple[float, dict | None]] = {}
LIVE_CACHE_TTL_SECONDS = 1200  # 20 minutes
GEO_CACHE_TTL_SECONDS = 3600   # 60 minutes
MAX_CACHE_ENTRIES = 150
REQUEST_TIME_BUDGET_SECONDS = 20.0

# Option A controls: Ola Maps primary -> OSM fallback if quota hit, errored, or < threshold
OLA_MIN_RESULTS_BEFORE_OSM_FALLBACK = 5
_OLA_COOLDOWN_UNTIL = 0.0

# Built-in instant directory of major Indian cities (key -> (canonical_name, state, lat, lng, is_major_hub))
INDIAN_CITIES: dict[str, tuple[str, str, float, float, bool]] = {
    "jaipur": ("Jaipur", "Rajasthan", 26.9124, 75.7873, True),
    "kota": ("Kota", "Rajasthan", 25.2138, 75.8648, True),
    "udaipur": ("Udaipur", "Rajasthan", 24.5854, 73.7125, True),
    "jodhpur": ("Jodhpur", "Rajasthan", 26.2389, 73.0243, True),
    "ajmer": ("Ajmer", "Rajasthan", 26.4499, 74.6399, False),
    "bikaner": ("Bikaner", "Rajasthan", 28.0229, 73.3119, False),
    "alwar": ("Alwar", "Rajasthan", 27.5530, 76.6346, False),
    "sikar": ("Sikar", "Rajasthan", 27.6094, 75.1398, False),
    "churu": ("Churu", "Rajasthan", 28.2920, 74.9672, False),
    "jhunjhunu": ("Jhunjhunu", "Rajasthan", 28.1289, 75.3995, False),
    "bhilwara": ("Bhilwara", "Rajasthan", 25.3407, 74.6313, False),
    "bharatpur": ("Bharatpur", "Rajasthan", 27.2152, 77.5030, False),
    "delhi": ("New Delhi", "Delhi", 28.6139, 77.2090, True),
    "new delhi": ("New Delhi", "Delhi", 28.6139, 77.2090, True),
    "noida": ("Noida", "Uttar Pradesh", 28.5355, 77.3910, True),
    "gurugram": ("Gurugram", "Haryana", 28.4595, 77.0266, True),
    "gurgaon": ("Gurugram", "Haryana", 28.4595, 77.0266, False),
    "faridabad": ("Faridabad", "Haryana", 28.4089, 77.3178, False),
    "ghaziabad": ("Ghaziabad", "Uttar Pradesh", 28.6692, 77.4538, False),
    "mumbai": ("Mumbai", "Maharashtra", 19.0760, 72.8777, True),
    "bombay": ("Mumbai", "Maharashtra", 19.0760, 72.8777, False),
    "navi mumbai": ("Navi Mumbai", "Maharashtra", 19.0330, 73.0297, False),
    "thane": ("Thane", "Maharashtra", 19.2183, 72.9781, False),
    "pune": ("Pune", "Maharashtra", 18.5204, 73.8567, True),
    "nagpur": ("Nagpur", "Maharashtra", 21.1458, 79.0882, True),
    "nashik": ("Nashik", "Maharashtra", 19.9975, 73.7898, True),
    "aurangabad": ("Chhatrapati Sambhajinagar", "Maharashtra", 19.8762, 75.3433, False),
    "kolhapur": ("Kolhapur", "Maharashtra", 16.7050, 74.2433, False),
    "bengaluru": ("Bengaluru", "Karnataka", 12.9716, 77.5946, True),
    "bangalore": ("Bengaluru", "Karnataka", 12.9716, 77.5946, False),
    "mysuru": ("Mysuru", "Karnataka", 12.2958, 76.6394, True),
    "mysore": ("Mysuru", "Karnataka", 12.2958, 76.6394, False),
    "mangaluru": ("Mangaluru", "Karnataka", 12.9141, 74.8560, True),
    "mangalore": ("Mangaluru", "Karnataka", 12.9141, 74.8560, False),
    "hubli": ("Hubballi", "Karnataka", 15.3647, 75.1240, False),
    "chennai": ("Chennai", "Tamil Nadu", 13.0827, 80.2707, True),
    "madras": ("Chennai", "Tamil Nadu", 13.0827, 80.2707, False),
    "coimbatore": ("Coimbatore", "Tamil Nadu", 11.0168, 76.9558, True),
    "madurai": ("Madurai", "Tamil Nadu", 9.9252, 78.1198, True),
    "trichy": ("Tiruchirappalli", "Tamil Nadu", 10.7905, 78.7047, False),
    "salem": ("Salem", "Tamil Nadu", 11.6643, 78.1460, False),
    "hyderabad": ("Hyderabad", "Telangana", 17.3850, 78.4867, True),
    "warangal": ("Warangal", "Telangana", 17.9689, 79.5941, False),
    "visakhapatnam": ("Visakhapatnam", "Andhra Pradesh", 17.6868, 83.2185, True),
    "vizag": ("Visakhapatnam", "Andhra Pradesh", 17.6868, 83.2185, False),
    "vijayawada": ("Vijayawada", "Andhra Pradesh", 16.5062, 80.6480, True),
    "tirupati": ("Tirupati", "Andhra Pradesh", 13.6288, 79.4192, False),
    "kolkata": ("Kolkata", "West Bengal", 22.5726, 88.3639, True),
    "calcutta": ("Kolkata", "West Bengal", 22.5726, 88.3639, False),
    "siliguri": ("Siliguri", "West Bengal", 26.7271, 88.3953, False),
    "ahmedabad": ("Ahmedabad", "Gujarat", 23.0225, 72.5714, True),
    "gandhinagar": ("Gandhinagar", "Gujarat", 23.2156, 72.6369, False),
    "surat": ("Surat", "Gujarat", 21.1702, 72.8311, True),
    "vadodara": ("Vadodara", "Gujarat", 22.3072, 73.1812, True),
    "rajkot": ("Rajkot", "Gujarat", 22.3039, 70.8022, True),
    "jamnagar": ("Jamnagar", "Gujarat", 22.4707, 70.0577, True),
    "agra": ("Agra", "Uttar Pradesh", 27.1767, 78.0081, True),
    "lucknow": ("Lucknow", "Uttar Pradesh", 26.8467, 80.9462, True),
    "kanpur": ("Kanpur", "Uttar Pradesh", 26.4499, 80.3319, True),
    "varanasi": ("Varanasi", "Uttar Pradesh", 25.3176, 82.9739, True),
    "prayagraj": ("Prayagraj", "Uttar Pradesh", 25.4358, 81.8463, True),
    "allahabad": ("Prayagraj", "Uttar Pradesh", 25.4358, 81.8463, False),
    "meerut": ("Meerut", "Uttar Pradesh", 28.9845, 77.7064, False),
    "mathura": ("Mathura", "Uttar Pradesh", 27.4924, 77.6737, False),
    "ayodhya": ("Ayodhya", "Uttar Pradesh", 26.7922, 82.1998, False),
    "gorakhpur": ("Gorakhpur", "Uttar Pradesh", 26.7606, 83.3732, False),
    "indore": ("Indore", "Madhya Pradesh", 22.7196, 75.8577, True),
    "bhopal": ("Bhopal", "Madhya Pradesh", 23.2599, 77.4126, True),
    "ujjain": ("Ujjain", "Madhya Pradesh", 23.1765, 75.7885, False),
    "gwalior": ("Gwalior", "Madhya Pradesh", 26.2183, 78.1828, True),
    "jabalpur": ("Jabalpur", "Madhya Pradesh", 23.1815, 79.9864, True),
    "kochi": ("Kochi", "Kerala", 9.9312, 76.2673, True),
    "cochin": ("Kochi", "Kerala", 9.9312, 76.2673, False),
    "thiruvananthapuram": ("Thiruvananthapuram", "Kerala", 8.5241, 76.9366, True),
    "trivandrum": ("Thiruvananthapuram", "Kerala", 8.5241, 76.9366, False),
    "kozhikode": ("Kozhikode", "Kerala", 11.2588, 75.7804, True),
    "thrissur": ("Thrissur", "Kerala", 10.5276, 76.2144, True),
    "kottakkal": ("Kottakkal", "Kerala", 11.0005, 76.0044, True),
    "chandigarh": ("Chandigarh", "Chandigarh", 30.7333, 76.7794, True),
    "amritsar": ("Amritsar", "Punjab", 31.6340, 74.8723, True),
    "ludhiana": ("Ludhiana", "Punjab", 30.9010, 75.8573, True),
    "jalandhar": ("Jalandhar", "Punjab", 31.3260, 75.5762, False),
    "patiala": ("Patiala", "Punjab", 30.3398, 76.3869, False),
    "dehradun": ("Dehradun", "Uttarakhand", 30.3165, 78.0322, True),
    "haridwar": ("Haridwar", "Uttarakhand", 29.9457, 78.1642, True),
    "rishikesh": ("Rishikesh", "Uttarakhand", 30.0869, 78.2676, True),
    "roorkee": ("Roorkee", "Uttarakhand", 29.8543, 77.8880, False),
    "shimla": ("Shimla", "Himachal Pradesh", 31.1048, 77.1734, True),
    "patna": ("Patna", "Bihar", 25.5941, 85.1376, True),
    "ranchi": ("Ranchi", "Jharkhand", 23.3441, 85.3096, True),
    "jamshedpur": ("Jamshedpur", "Jharkhand", 22.8046, 86.2029, False),
    "bhubaneswar": ("Bhubaneswar", "Odisha", 20.2961, 85.8245, True),
    "raipur": ("Raipur", "Chhattisgarh", 21.2514, 81.6296, True),
    "guwahati": ("Guwahati", "Assam", 26.1445, 91.7362, True),
    "panaji": ("Panaji", "Goa", 15.4909, 73.8278, True),
    "goa": ("Panaji", "Goa", 15.4909, 73.8278, False),
    "jammu": ("Jammu", "Jammu and Kashmir", 32.7266, 74.8570, True),
    "srinagar": ("Srinagar", "Jammu and Kashmir", 34.0837, 74.7973, True),
    "puducherry": ("Puducherry", "Puducherry", 11.9416, 79.8083, True),
    "pondicherry": ("Puducherry", "Puducherry", 11.9416, 79.8083, False),
}

AYURVEDA_NAME_RE = re.compile(
    r"("
    r"\b("
    r"ayurved\w*|ayur\s*(?:care|cure|clinic|wellness|health|herb\w*|med\w*|ved\w*|cent(?:re|er))|"
    r"vaidya\w*|panchakarma|panchkarma|patanjali|kottakkal|kotakkal|"
    r"arya\s+vaidya|ayush|chikitsalay\w*|aushadhalay\w*|aushadhi\w*|rasashala|bams|"
    r"jiva\s+(?:ayurved\w*|clinic)|sri\s+sri\s+tattva|baidyanath|kerala\s+ayurved\w*|"
    r"dabur\s+(?:clinic|ayurved\w*)|himalaya\s+wellness|zandu|hamdard|"
    r"dhanwantari|dhanvantari|charaka|sushruta|arogya\s+(?:kendra|dham|niketan|mandir)"
    r")\b"
    r"|आयुर्वेद|वैद्य|पतंजलि|पंचकर्म|चिकित्सालय|औषधालय"
    r")",
    re.IGNORECASE,
)

EXCLUDED_NAME_RE = re.compile(
    r"(\b(pashu|pshu|vet|veterinary|animal|pet\s+clinic|goshala|gaushala)\b|पशु)",
    re.IGNORECASE,
)

EXCLUDED_OSM_KEYS = {
    "highway",
    "railway",
    "waterway",
    "natural",
    "landuse",
    "boundary",
    "place",
    "public_transport",
    "route",
}

EXCLUDED_OSM_VALUES = {
    "restaurant",
    "cafe",
    "fast_food",
    "bar",
    "pub",
    "hotel",
    "motel",
    "guest_house",
    "hostel",
    "supermarket",
    "department_store",
    "mall",
    "bus_stop",
    "bus_station",
    "fuel",
    "bank",
    "atm",
    "place_of_worship",
    "park",
    "parking",
    "veterinary",
}

OLA_EXCLUDED_TYPES = {
    "restaurant",
    "cafe",
    "bar",
    "hotel",
    "lodging",
    "bank",
    "atm",
    "gas_station",
    "fuel",
    "bus_station",
    "train_station",
    "parking",
    "place_of_worship",
    "hindu_temple",
    "mosque",
    "church",
    "veterinary_care",
}

DEFAULT_SPECIALIZATIONS = [
    "General Ayurveda",
    "Panchakarma",
    "Ayurvedic Hospital",
    "Skin Care",
    "Joint Care",
    "Digestive Disorders",
    "Women's Health",
    "Herbal Dispensary",
]


def _get_env_or_setting(key: str) -> str:
    val = (os.getenv(key) or getattr(settings, key, None) or "").strip()
    if val:
        return val
    # Local fallback: read backend/.env directly if key isn't declared in Settings yet
    env_path = Path(__file__).resolve().parents[3] / ".env"
    if env_path.is_file():
        try:
            for line in env_path.read_text(encoding="utf-8").splitlines():
                stripped = line.strip()
                if not stripped or stripped.startswith("#") or "=" not in stripped:
                    continue
                k, v = stripped.split("=", 1)
                if k.strip() == key:
                    return v.strip().strip('"').strip("'")
        except OSError:
            pass
    return ""


def _cache_get(store: dict, key: str):
    entry = store.get(key)
    if not entry:
        return None
    expires_at, value = entry
    if time.monotonic() > expires_at:
        store.pop(key, None)
        return None
    return value


def _cache_set(store: dict, key: str, value, ttl_seconds: int):
    if len(store) >= MAX_CACHE_ENTRIES:
        oldest_key = min(store.items(), key=lambda kv: kv[1][0])[0]
        store.pop(oldest_key, None)
    store[key] = (time.monotonic() + ttl_seconds, value)


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def _make_bbox(center_lat: float, center_lng: float, half_deg: float = 0.18) -> tuple[float, float, float, float]:
    south = max(6.0, round(center_lat - half_deg, 5))
    north = min(38.0, round(center_lat + half_deg, 5))
    west = max(68.0, round(center_lng - half_deg, 5))
    east = min(98.0, round(center_lng + half_deg, 5))
    return south, west, north, east


def _nearest_major_hubs(lat: float, lng: float, exclude_city: str | None = None, top_n: int = 2) -> list[dict]:
    excl = (exclude_city or "").strip().lower()
    seen_names: set[str] = set()
    candidates = []
    for canonical, state, h_lat, h_lng, is_hub in INDIAN_CITIES.values():
        if not is_hub or canonical in seen_names:
            continue
        seen_names.add(canonical)
        if canonical.lower() == excl:
            continue
        dist = _haversine_km(lat, lng, h_lat, h_lng)
        candidates.append({"city": canonical, "state": state, "lat": h_lat, "lng": h_lng, "dist_km": dist})
    candidates.sort(key=lambda x: x["dist_km"])
    return candidates[:top_n]


def _nearest_known_city(lat: float, lng: float) -> tuple[str, str, float]:
    best = ("India", "India", 9999.0)
    for canonical, state, c_lat, c_lng, _ in INDIAN_CITIES.values():
        d = _haversine_km(lat, lng, c_lat, c_lng)
        if d < best[2]:
            best = (canonical, state, d)
    return best


async def _geocode_via_open_meteo(query_text: str) -> dict | None:
    params = {
        "name": query_text,
        "count": 5,
        "language": "en",
        "format": "json",
        "countryCode": "IN",
    }
    try:
        async with httpx.AsyncClient(
            timeout=4.0, headers={"User-Agent": USER_AGENT}, follow_redirects=True
        ) as client:
            resp = await client.get(OPEN_METEO_GEOCODE_URL, params=params)
            if resp.status_code != 200:
                return None
            results = resp.json().get("results") or []
            for r in results:
                lat = float(r["latitude"])
                lng = float(r["longitude"])
                if 6.0 <= lat <= 38.0 and 68.0 <= lng <= 98.0:
                    return {
                        "lat": lat,
                        "lng": lng,
                        "bbox": _make_bbox(lat, lng),
                        "city": r.get("name") or query_text,
                        "state": r.get("admin1") or "India",
                    }
    except (httpx.HTTPError, ValueError, KeyError):
        return None
    return None


async def _resolve_india_pincode(pincode: str) -> dict | None:
    try:
        async with httpx.AsyncClient(
            timeout=4.0, headers={"User-Agent": USER_AGENT}, follow_redirects=True
        ) as client:
            resp = await client.get(INDIA_POST_PINCODE_URL.format(pincode=pincode))
            if resp.status_code == 200:
                payload = resp.json()
                if isinstance(payload, list) and payload and payload[0].get("Status") == "Success":
                    offices = payload[0].get("PostOffice") or []
                    if offices:
                        po = offices[0]
                        district = (po.get("District") or po.get("Division") or "").strip()
                        state = (po.get("State") or "India").strip()
                        if district:
                            key = district.lower()
                            if key in INDIAN_CITIES:
                                cname, cstate, lat, lng, _ = INDIAN_CITIES[key]
                                return {
                                    "lat": lat,
                                    "lng": lng,
                                    "bbox": _make_bbox(lat, lng),
                                    "city": cname,
                                    "state": cstate,
                                }
                            geo = await _geocode_via_open_meteo(district)
                            if geo:
                                geo["state"] = state or geo["state"]
                                return geo
    except (httpx.HTTPError, ValueError, KeyError):
        pass
    return None


async def _geocode_via_nominatim(query_text: str) -> dict | None:
    params = {
        "q": f"{query_text}, India",
        "format": "jsonv2",
        "addressdetails": 1,
        "countrycodes": "in",
        "limit": 1,
    }
    headers = {"User-Agent": USER_AGENT, "Accept-Language": "en"}
    try:
        async with httpx.AsyncClient(timeout=3.0, headers=headers, follow_redirects=True) as client:
            resp = await client.get(NOMINATIM_SEARCH_URL, params=params)
            if resp.status_code != 200:
                return None
            rows = resp.json()
            if not rows:
                return None
            top = rows[0]
            lat = float(top["lat"])
            lng = float(top["lon"])
            if not (6.0 <= lat <= 38.0 and 68.0 <= lng <= 98.0):
                return None
            addr = top.get("address") or {}
            city = (
                addr.get("city")
                or addr.get("town")
                or addr.get("state_district")
                or addr.get("county")
                or query_text
            )
            city = re.sub(r"\s+District$", "", city.strip(), flags=re.IGNORECASE)
            state = (addr.get("state") or "India").strip()
            return {
                "lat": lat,
                "lng": lng,
                "bbox": _make_bbox(lat, lng),
                "city": city,
                "state": state,
            }
    except (httpx.HTTPError, ValueError, KeyError):
        return None


async def resolve_india_city_or_pincode(
    city: str | None = None, pincode: str | None = None
) -> dict | None:
    """4-tier Render-proof geocoder: Built-in India Cities -> India Post -> Open-Meteo -> Nominatim."""
    raw = (pincode or city or "").strip()
    if not raw:
        return None

    clean_key = re.sub(r"\s+", " ", raw.lower()).split(",")[0].strip()
    cache_key = f"fwd:{clean_key}"
    cached = _cache_get(_GEO_CACHE, cache_key)
    if cached is not None:
        return cached

    info = None

    if clean_key in INDIAN_CITIES:
        cname, cstate, lat, lng, _ = INDIAN_CITIES[clean_key]
        info = {
            "lat": lat,
            "lng": lng,
            "bbox": _make_bbox(lat, lng),
            "city": cname,
            "state": cstate,
        }

    if info is None and re.fullmatch(r"\d{6}", clean_key):
        info = await _resolve_india_pincode(clean_key)

    if info is None:
        info = await _geocode_via_open_meteo(clean_key)

    if info is None:
        info = await _geocode_via_nominatim(raw)

    if info is not None:
        _cache_set(_GEO_CACHE, cache_key, info, GEO_CACHE_TTL_SECONDS)
    return info


async def reverse_geocode_india(lat: float, lng: float) -> dict:
    """Reverse geocodes GPS to Indian city/state with 2.5s cap and instant nearest-city fallback."""
    cache_key = f"rev:{round(lat, 2)}:{round(lng, 2)}"
    cached = _cache_get(_GEO_CACHE, cache_key)
    if cached is not None:
        return cached

    city_name = None
    state_name = None
    headers = {"User-Agent": USER_AGENT, "Accept-Language": "en"}
    try:
        async with httpx.AsyncClient(timeout=2.5, headers=headers, follow_redirects=True) as client:
            resp = await client.get(
                NOMINATIM_REVERSE_URL,
                params={"lat": lat, "lon": lng, "format": "jsonv2", "addressdetails": 1, "zoom": 10},
            )
            if resp.status_code == 200:
                addr = resp.json().get("address") or {}
                raw_city = (
                    addr.get("city")
                    or addr.get("town")
                    or addr.get("municipality")
                    or addr.get("state_district")
                    or addr.get("county")
                    or addr.get("village")
                )
                if raw_city:
                    city_name = re.sub(r"\s+District$", "", raw_city.strip(), flags=re.IGNORECASE)
                state_name = (addr.get("state") or "").strip() or None
    except (httpx.HTTPError, ValueError):
        pass

    if not city_name:
        nearest_city, nearest_state, dist_km = _nearest_known_city(lat, lng)
        city_name = nearest_city if dist_km <= 35 else f"Near {nearest_city}"
        state_name = state_name or nearest_state

    info = {
        "lat": lat,
        "lng": lng,
        "bbox": _make_bbox(lat, lng),
        "city": city_name,
        "state": state_name or "India",
    }
    _cache_set(_GEO_CACHE, cache_key, info, GEO_CACHE_TTL_SECONDS)
    return info


def serialize_vaidya(doc: dict, center_lat: float | None = None, center_lng: float | None = None) -> VaidyaCard:
    coords = (doc.get("location") or {}).get("coordinates") or []
    distance_km = doc.get("distance_km")
    if distance_km is None and doc.get("distance_m") is not None:
        distance_km = round(doc["distance_m"] / 1000.0, 2)
    if distance_km is None and center_lat is not None and center_lng is not None and len(coords) == 2:
        distance_km = _haversine_km(center_lat, center_lng, coords[1], coords[0])

    return VaidyaCard(
        id=str(doc.get("_id") or doc["external_id"]),
        external_id=doc["external_id"],
        name=doc["name"],
        facility_type=doc.get("facility_type", "clinic"),
        qualifications=doc.get("qualifications") or [],
        specializations=doc.get("specializations") or [],
        languages=doc.get("languages") or [],
        address=VaidyaAddress(**doc["address"]),
        location=GeoPoint(**doc["location"]),
        contact=VaidyaContact(**(doc.get("contact") or {})),
        teleconsultation_available=bool(doc.get("teleconsultation_available", False)),
        consultation_fee_inr=doc.get("consultation_fee_inr"),
        verified=bool(doc.get("verified", True)),
        distance_km=distance_km,
        source=doc.get("source", "openstreetmap_live"),
        attribution=doc.get("attribution"),
        schema_version=doc.get("schema_version", 1),
        metadata=doc.get("metadata") or {},
    )


def _clean_text(val: str | None, fallback: str, max_len: int) -> str:
    text = re.sub(r"\s+", " ", (val or "")).strip(" ,;-")
    if len(text) < 2:
        text = fallback
    return text[:max_len]


def _classify_facility_and_specs(
    name: str,
    amenity: str = "",
    healthcare: str = "",
    speciality: str = "",
    shop: str = "",
) -> tuple[str, list[str]]:
    name_low = name.lower()
    if any(k in name_low for k in ("panchakarma", "panchkarma", "पंचकर्म")) or any(
        k in speciality for k in ("panchakarma", "panchkarma")
    ):
        facility_type = "panchakarma_center"
    elif amenity == "hospital" or healthcare == "hospital" or "hospital" in name_low or "college" in name_low:
        facility_type = "hospital"
    elif (
        amenity == "doctors"
        or healthcare == "doctor"
        or name_low.startswith(("dr.", "dr ", "vaidya ", "वैद्य "))
    ):
        facility_type = "practitioner"
    else:
        facility_type = "clinic"

    specializations = ["General Ayurveda"]
    if facility_type == "panchakarma_center" or any(k in name_low for k in ("panchakarma", "panchkarma", "पंचकर्म")):
        specializations.append("Panchakarma")
    if facility_type == "hospital":
        specializations.append("Ayurvedic Hospital")
    if any(k in name_low for k in ("skin", "derma", "kushtha")):
        specializations.append("Skin Care")
    if any(k in name_low for k in ("joint", "ortho", "spine", "arthritis", "pain")):
        specializations.append("Joint Care")
    if any(k in name_low for k in ("gastro", "digest", "stomach", "liver")):
        specializations.append("Digestive Disorders")
    if any(k in name_low for k in ("women", "gynae", "maternity", "streeroga")):
        specializations.append("Women's Health")
    if amenity == "pharmacy" or shop in ("herbalist", "chemist", "health_food", "medical_supply") or any(
        k in name_low
        for k in ("aushadhalay", "aushadhi", "औषधालय", "pharmacy", "medical", "store", "dispensary", "patanjali", "पतंजलि")
    ):
        specializations.append("Herbal Dispensary")

    return facility_type, list(dict.fromkeys(specializations))


def _build_full_address(tags: dict, fallback_city: str, fallback_state: str) -> dict:
    city = _clean_text(
        tags.get("addr:city")
        or tags.get("addr:town")
        or tags.get("addr:district")
        or fallback_city,
        fallback=fallback_city or "India",
        max_len=100,
    )
    state = _clean_text(
        tags.get("addr:state") or fallback_state,
        fallback=fallback_state or "India",
        max_len=100,
    )
    raw_pin = re.sub(r"\D+", "", tags.get("addr:postcode") or "")
    pincode = raw_pin[:10] if len(raw_pin) == 6 else None

    if tags.get("addr:full"):
        line1 = _clean_text(tags.get("addr:full"), fallback=f"{city}, {state}", max_len=250)
    else:
        parts = [
            tags.get("addr:housename"),
            tags.get("addr:housenumber"),
            tags.get("addr:street"),
            tags.get("addr:block"),
            tags.get("addr:neighbourhood") or tags.get("addr:suburb") or tags.get("addr:quarter"),
        ]
        deduped = []
        for p in parts:
            cleaned = re.sub(r"\s+", " ", (p or "")).strip(" ,")
            if cleaned and cleaned.lower() not in {d.lower() for d in deduped}:
                deduped.append(cleaned)
        joined = ", ".join(deduped)
        line1 = _clean_text(joined, fallback=f"{city}, {state}", max_len=250)

    return {
        "line1": line1,
        "city": city,
        "state": state,
        "pincode": pincode,
    }


def _flatten_ola_items(raw) -> list[dict]:
    items: list[dict] = []
    if isinstance(raw, list):
        for entry in raw:
            if isinstance(entry, dict):
                items.append(entry)
            elif isinstance(entry, list):
                items.extend(_flatten_ola_items(entry))
    return items


# ---------------------------------------------------------------------------
# PRIMARY ENGINE: OLA MAPS PLACES TEXT SEARCH
# ---------------------------------------------------------------------------
async def _query_ola_maps_live(
    bbox: tuple[float, float, float, float],
    ref_lat: float,
    ref_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
    timeout_s: float = 6.0,
) -> tuple[list[VaidyaCard], bool]:
    """Queries Ola Maps Text Search. Returns (cards, succeeded). Automatically backs off on 429/401/403."""
    global _OLA_COOLDOWN_UNTIL

    api_key = _get_env_or_setting("OLA_MAPS_API_KEY")
    if not api_key or time.monotonic() < _OLA_COOLDOWN_UNTIL:
        return [], False

    south, west, north, east = bbox
    radius_m = min(50000, max(5000, int(((north - south) / 2.0) * 111_000)))
    place_suffix = f" in {city_hint}" if city_hint and city_hint != "India" else ""

    queries = (
        f"ayurvedic clinic{place_suffix}",
        f"ayurveda hospital{place_suffix}",
        f"panchakarma{place_suffix}",
        f"vaidya{place_suffix}",
        f"patanjali chikitsalaya{place_suffix}",
    )

    async def _fetch_query(client: httpx.AsyncClient, text_query: str) -> tuple[list[dict], int]:
        params = {
            "input": text_query,
            "location": f"{ref_lat},{ref_lng}",
            "radius": radius_m,
            "api_key": api_key,
        }
        headers = {
            "User-Agent": USER_AGENT,
            "X-Request-Id": str(uuid4()),
        }
        try:
            resp = await client.get(OLA_MAPS_TEXTSEARCH_URL, params=params, headers=headers)
            # If optional location/radius param is rejected, retry with minimal textsearch params
            if resp.status_code == 400:
                resp = await client.get(
                    OLA_MAPS_TEXTSEARCH_URL,
                    params={"input": text_query, "api_key": api_key},
                    headers={"User-Agent": USER_AGENT, "X-Request-Id": str(uuid4())},
                )
            if resp.status_code == 200:
                payload = resp.json()
                raw = payload.get("predictions") or payload.get("results") or []
                return _flatten_ola_items(raw), 200
            return [], resp.status_code
        except (httpx.HTTPError, ValueError, OSError):
            return [], 0

    async with httpx.AsyncClient(timeout=timeout_s, follow_redirects=True) as client:
        batches = await asyncio.gather(*(_fetch_query(client, q) for q in queries))

    statuses = [status_code for _, status_code in batches]
    if 429 in statuses:
        _OLA_COOLDOWN_UNTIL = time.monotonic() + 600.0  # 10 min cooldown on quota/rate-limit
    elif any(s in (401, 403) for s in statuses) and 200 not in statuses:
        _OLA_COOLDOWN_UNTIL = time.monotonic() + 300.0  # 5 min cooldown on auth error

    any_ok = 200 in statuses
    if not any_ok:
        return [], False

    cards: list[VaidyaCard] = []
    for items, status_code in batches:
        if status_code != 200:
            continue
        for item in items:
            structured = item.get("structured_formatting") or {}
            name = re.sub(
                r"\s+",
                " ",
                str(
                    item.get("name")
                    or structured.get("main_text")
                    or (item.get("description") or "").split(",")[0]
                    or ""
                ),
            ).strip()
            if len(name) < 3 or EXCLUDED_NAME_RE.search(name):
                continue

            item_types = {str(t).lower() for t in (item.get("types") or [])}
            if item_types & OLA_EXCLUDED_TYPES:
                continue

            formatted_addr = re.sub(
                r"\s+",
                " ",
                str(
                    item.get("formatted_address")
                    or structured.get("secondary_text")
                    or item.get("description")
                    or ""
                ),
            ).strip()

            if not (AYURVEDA_NAME_RE.search(name) or AYURVEDA_NAME_RE.search(formatted_addr)):
                continue

            loc = (item.get("geometry") or {}).get("location") or {}
            el_lat = loc.get("lat")
            el_lng = loc.get("lng")
            if el_lat is None or el_lng is None:
                continue
            try:
                el_lat, el_lng = float(el_lat), float(el_lng)
            except (TypeError, ValueError):
                continue

            if not (south <= el_lat <= north and west <= el_lng <= east):
                continue
            if not (6.0 <= el_lat <= 38.0 and 68.0 <= el_lng <= 98.0):
                continue

            amenity = (
                "hospital"
                if "hospital" in item_types
                else (
                    "pharmacy"
                    if "pharmacy" in item_types
                    else ("doctors" if "doctor" in item_types else "")
                )
            )
            facility_type, specializations = _classify_facility_and_specs(
                name=name, amenity=amenity
            )

            pin_match = re.search(r"\b(\d{6})\b", formatted_addr)
            pincode = pin_match.group(1) if pin_match else None
            city = _clean_text(city_hint, "India", 100)
            state = _clean_text(state_hint, "India", 100)
            line1 = _clean_text(formatted_addr, f"{city}, {state}", 250)

            place_id = item.get("place_id") or abs(
                hash((name.lower(), round(el_lat, 4), round(el_lng, 4)))
            )
            ext_id = f"ola_{re.sub(r'[^a-zA-Z0-9_-]+', '_', str(place_id))[:64]}"

            cards.append(
                VaidyaCard(
                    id=ext_id,
                    external_id=ext_id,
                    name=name[:150],
                    facility_type=facility_type,
                    qualifications=["Ola Maps Live Listing"],
                    specializations=specializations,
                    languages=["Hindi", "English"],
                    address=VaidyaAddress(
                        line1=line1, city=city, state=state, pincode=pincode
                    ),
                    location=GeoPoint(
                        type="Point", coordinates=[round(el_lng, 6), round(el_lat, 6)]
                    ),
                    contact=VaidyaContact(),
                    teleconsultation_available=False,
                    consultation_fee_inr=None,
                    verified=True,
                    distance_km=_haversine_km(ref_lat, ref_lng, el_lat, el_lng),
                    source="openstreetmap_live",
                    attribution="© Ola Maps",
                    schema_version=1,
                    metadata={"engine": "ola_maps", "place_id": str(place_id)},
                )
            )

    return _merge_and_dedupe_cards(cards), True


# ---------------------------------------------------------------------------
# FALLBACK ENGINE 0 (Optional): GEOAPIFY PLACES (If GEOAPIFY_API_KEY is set)
# ---------------------------------------------------------------------------
async def _query_geoapify_live(
    bbox: tuple[float, float, float, float],
    ref_lat: float,
    ref_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
    timeout_s: float = 5.0,
) -> list[VaidyaCard]:
    api_key = _get_env_or_setting("GEOAPIFY_API_KEY")
    if not api_key:
        return []

    south, west, north, east = bbox
    params = {
        "categories": "healthcare",
        "filter": f"rect:{west},{south},{east},{north}",
        "bias": f"proximity:{ref_lng},{ref_lat}",
        "limit": 100,
        "apiKey": api_key,
    }
    try:
        async with httpx.AsyncClient(
            timeout=timeout_s, headers={"User-Agent": USER_AGENT}, follow_redirects=True
        ) as client:
            resp = await client.get(GEOAPIFY_PLACES_URL, params=params)
            if resp.status_code != 200:
                return []
            features = resp.json().get("features") or []
    except (httpx.HTTPError, ValueError, OSError):
        return []

    cards: list[VaidyaCard] = []
    for feat in features:
        props = feat.get("properties") or {}
        raw_tags = (props.get("datasource") or {}).get("raw") or {}
        name = re.sub(r"\s+", " ", str(props.get("name") or raw_tags.get("name") or "")).strip()
        if len(name) < 3 or EXCLUDED_NAME_RE.search(name):
            continue

        speciality = str(raw_tags.get("healthcare:speciality") or "").lower()
        if not (
            any(k in speciality for k in ("ayurved", "ayush", "panchakarma", "panchkarma"))
            or AYURVEDA_NAME_RE.search(name)
        ):
            continue

        coords = (feat.get("geometry") or {}).get("coordinates") or []
        if len(coords) != 2:
            continue
        el_lng, el_lat = float(coords[0]), float(coords[1])
        if not (6.0 <= el_lat <= 38.0 and 68.0 <= el_lng <= 98.0):
            continue

        facility_type, specializations = _classify_facility_and_specs(
            name=name,
            amenity=str(raw_tags.get("amenity") or "").lower(),
            healthcare=str(raw_tags.get("healthcare") or "").lower(),
            speciality=speciality,
            shop=str(raw_tags.get("shop") or "").lower(),
        )

        city = _clean_text(props.get("city") or props.get("county") or city_hint, city_hint or "India", 100)
        state = _clean_text(props.get("state") or state_hint, state_hint or "India", 100)
        raw_pin = re.sub(r"\D+", "", str(props.get("postcode") or ""))
        pincode = raw_pin[:10] if len(raw_pin) == 6 else None
        line1 = _clean_text(
            props.get("address_line2") or props.get("formatted") or props.get("street"),
            f"{city}, {state}",
            250,
        )

        contact_info = props.get("contact") or {}
        phone = contact_info.get("phone") or raw_tags.get("phone") or raw_tags.get("contact:phone")
        website = props.get("website") or raw_tags.get("website")
        if isinstance(website, str) and website.strip() and not website.startswith(("http://", "https://")):
            website = f"https://{website.strip()}"
        timings = props.get("opening_hours") or raw_tags.get("opening_hours")

        osm_id = raw_tags.get("osm_id") or props.get("place_id") or abs(hash((name.lower(), round(el_lat, 4), round(el_lng, 4))))
        ext_id = f"geoapify_{osm_id}"

        cards.append(
            VaidyaCard(
                id=ext_id,
                external_id=ext_id,
                name=name[:150],
                facility_type=facility_type,
                qualifications=["OpenStreetMap Live Listing"],
                specializations=specializations,
                languages=["Hindi", "English"],
                address=VaidyaAddress(line1=line1, city=city, state=state, pincode=pincode),
                location=GeoPoint(type="Point", coordinates=[round(el_lng, 6), round(el_lat, 6)]),
                contact=VaidyaContact(
                    phone=str(phone).strip() if phone and str(phone).strip() else None,
                    website=str(website).strip() if website and str(website).strip() else None,
                    timings=str(timings).strip() if timings and str(timings).strip() else None,
                ),
                teleconsultation_available=False,
                consultation_fee_inr=None,
                verified=True,
                distance_km=_haversine_km(ref_lat, ref_lng, el_lat, el_lng),
                source="openstreetmap_live",
                attribution="© OpenStreetMap contributors (ODbL)",
                schema_version=1,
                metadata={"engine": "geoapify"},
            )
        )
    return cards


# ---------------------------------------------------------------------------
# FALLBACK ENGINE 1: PHOTON (OpenSearch-backed live OpenStreetMap place search)
# ---------------------------------------------------------------------------
def _parse_photon_feature(
    feature: dict,
    bbox: tuple[float, float, float, float],
    ref_lat: float,
    ref_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
) -> VaidyaCard | None:
    coords = (feature.get("geometry") or {}).get("coordinates") or []
    if len(coords) != 2:
        return None
    el_lng, el_lat = float(coords[0]), float(coords[1])
    south, west, north, east = bbox
    if not (south <= el_lat <= north and west <= el_lng <= east):
        return None
    if not (6.0 <= el_lat <= 38.0 and 68.0 <= el_lng <= 98.0):
        return None

    props = feature.get("properties") or {}
    name = re.sub(r"\s+", " ", (props.get("name") or "")).strip()
    if len(name) < 3 or EXCLUDED_NAME_RE.search(name):
        return None

    osm_key = (props.get("osm_key") or "").lower()
    osm_val = (props.get("osm_value") or "").lower()
    if osm_key in EXCLUDED_OSM_KEYS or osm_val in EXCLUDED_OSM_VALUES:
        return None

    if not AYURVEDA_NAME_RE.search(name):
        return None

    amenity = osm_val if osm_key == "amenity" else ""
    healthcare = osm_val if osm_key == "healthcare" else ""
    shop = osm_val if osm_key == "shop" else ""
    facility_type, specializations = _classify_facility_and_specs(
        name=name, amenity=amenity, healthcare=healthcare, shop=shop
    )

    city = _clean_text(
        props.get("city") or props.get("county") or city_hint,
        fallback=city_hint or "India",
        max_len=100,
    )
    state = _clean_text(
        props.get("state") or state_hint,
        fallback=state_hint or "India",
        max_len=100,
    )
    raw_pin = re.sub(r"\D+", "", str(props.get("postcode") or ""))
    pincode = raw_pin[:10] if len(raw_pin) == 6 else None

    addr_parts = [
        props.get("housenumber"),
        props.get("street"),
        props.get("locality") or props.get("district"),
    ]
    deduped = []
    for p in addr_parts:
        cleaned = re.sub(r"\s+", " ", str(p or "")).strip(" ,")
        if cleaned and cleaned.lower() not in {d.lower() for d in deduped}:
            deduped.append(cleaned)
    line1 = _clean_text(", ".join(deduped), fallback=f"{city}, {state}", max_len=250)

    type_map = {"N": "node", "W": "way", "R": "relation"}
    elem_type = type_map.get(str(props.get("osm_type") or "").upper(), "node")
    elem_id = props.get("osm_id") or abs(hash((name.lower(), round(el_lat, 4), round(el_lng, 4))))
    ext_id = f"osm_{elem_type}_{elem_id}"

    return VaidyaCard(
        id=ext_id,
        external_id=ext_id,
        name=name[:150],
        facility_type=facility_type,
        qualifications=["OpenStreetMap Live Listing"],
        specializations=specializations,
        languages=["Hindi", "English"],
        address=VaidyaAddress(line1=line1, city=city, state=state, pincode=pincode),
        location=GeoPoint(type="Point", coordinates=[round(el_lng, 6), round(el_lat, 6)]),
        contact=VaidyaContact(),
        teleconsultation_available=False,
        consultation_fee_inr=None,
        verified=True,
        distance_km=_haversine_km(ref_lat, ref_lng, el_lat, el_lng),
        source="openstreetmap_live",
        attribution="© OpenStreetMap contributors (ODbL)",
        schema_version=1,
        metadata={"osm_type": elem_type, "osm_id": elem_id, "engine": "photon"},
    )


async def _query_photon_live(
    bbox: tuple[float, float, float, float],
    ref_lat: float,
    ref_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
    timeout_s: float = 5.0,
) -> list[VaidyaCard]:
    """Queries Photon (OpenSearch over live OSM data) inside the city bbox."""
    south, west, north, east = bbox
    bbox_param = f"{west},{south},{east},{north}"
    center_lat = round((south + north) / 2.0, 5)
    center_lng = round((west + east) / 2.0, 5)

    queries = (
        "ayurveda",
        "ayurvedic",
        "vaidya",
        "panchakarma",
        "patanjali",
        "chikitsalaya",
        "aushadhalaya",
        "ayush",
    )
    headers = {"User-Agent": USER_AGENT, "Accept-Language": "en"}

    async def _fetch_term(client: httpx.AsyncClient, term: str) -> list[dict]:
        try:
            resp = await client.get(
                PHOTON_SEARCH_URL,
                params={
                    "q": term,
                    "lat": center_lat,
                    "lon": center_lng,
                    "bbox": bbox_param,
                    "limit": 50,
                    "lang": "en",
                },
            )
            if resp.status_code == 200:
                return resp.json().get("features") or []
        except (httpx.HTTPError, ValueError, OSError):
            pass
        return []

    async with httpx.AsyncClient(timeout=timeout_s, headers=headers, follow_redirects=True) as client:
        batches = await asyncio.gather(*(_fetch_term(client, q) for q in queries))

    cards: list[VaidyaCard] = []
    for features in batches:
        for feat in features:
            card = _parse_photon_feature(
                feat,
                bbox=bbox,
                ref_lat=ref_lat,
                ref_lng=ref_lng,
                city_hint=city_hint,
                state_hint=state_hint,
            )
            if card:
                cards.append(card)
    return cards


# ---------------------------------------------------------------------------
# FALLBACK ENGINE 2: OVERPASS (Richer OSM tags: phone, website, opening_hours)
# ---------------------------------------------------------------------------
def _parse_osm_element(
    elem: dict,
    ref_lat: float,
    ref_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
) -> VaidyaCard | None:
    tags = elem.get("tags") or {}
    name_raw = re.sub(r"\s+", " ", (tags.get("name") or "")).strip()
    name_en = re.sub(r"\s+", " ", (tags.get("name:en") or "")).strip()
    alt_name = re.sub(r"\s+", " ", (tags.get("alt_name") or "")).strip()
    brand = re.sub(r"\s+", " ", (tags.get("brand") or "")).strip()

    name = name_en or name_raw
    if len(name) < 3:
        return None
    if EXCLUDED_NAME_RE.search(name_raw) or EXCLUDED_NAME_RE.search(name_en):
        return None

    if any(k in tags for k in EXCLUDED_OSM_KEYS):
        return None
    amenity = (tags.get("amenity") or "").lower()
    shop = (tags.get("shop") or "").lower()
    tourism = (tags.get("tourism") or "").lower()
    leisure = (tags.get("leisure") or "").lower()
    if (
        amenity in EXCLUDED_OSM_VALUES
        or shop in EXCLUDED_OSM_VALUES
        or tourism in EXCLUDED_OSM_VALUES
        or leisure in EXCLUDED_OSM_VALUES
    ):
        return None

    healthcare = (tags.get("healthcare") or "").lower()
    speciality = (tags.get("healthcare:speciality") or "").lower()

    is_explicit_ayush = any(k in speciality for k in ("ayurved", "ayush", "panchakarma", "panchkarma"))
    has_ayur_name = any(
        AYURVEDA_NAME_RE.search(text)
        for text in (name_raw, name_en, alt_name, brand)
        if text
    )
    if not (is_explicit_ayush or has_ayur_name):
        return None

    el_lat = elem.get("lat")
    el_lng = elem.get("lon")
    if el_lat is None or el_lng is None:
        center = elem.get("center") or {}
        el_lat = center.get("lat")
        el_lng = center.get("lon")
    if el_lat is None or el_lng is None:
        return None

    el_lat = float(el_lat)
    el_lng = float(el_lng)
    if not (6.0 <= el_lat <= 38.0 and 68.0 <= el_lng <= 98.0):
        return None

    facility_type, specializations = _classify_facility_and_specs(
        name=name, amenity=amenity, healthcare=healthcare, speciality=speciality, shop=shop
    )
    address = _build_full_address(
        tags,
        fallback_city=city_hint or "India",
        fallback_state=state_hint or "India",
    )

    phone = tags.get("phone") or tags.get("contact:phone") or tags.get("mobile")
    website = tags.get("website") or tags.get("contact:website")
    if isinstance(website, str) and website.strip() and not website.startswith(("http://", "https://")):
        website = f"https://{website.strip()}"
    timings = tags.get("opening_hours")

    elem_type = elem.get("type", "node")
    elem_id = elem.get("id")
    ext_id = f"osm_{elem_type}_{elem_id}"

    return VaidyaCard(
        id=ext_id,
        external_id=ext_id,
        name=name[:150],
        facility_type=facility_type,
        qualifications=["OpenStreetMap Live Listing"],
        specializations=specializations,
        languages=["Hindi", "English"],
        address=VaidyaAddress(**address),
        location=GeoPoint(type="Point", coordinates=[round(el_lng, 6), round(el_lat, 6)]),
        contact=VaidyaContact(
            phone=phone.strip() if isinstance(phone, str) and phone.strip() else None,
            website=website.strip() if isinstance(website, str) and website.strip() else None,
            timings=timings.strip() if isinstance(timings, str) and timings.strip() else None,
        ),
        teleconsultation_available=False,
        consultation_fee_inr=None,
        verified=True,
        distance_km=_haversine_km(ref_lat, ref_lng, el_lat, el_lng),
        source="openstreetmap_live",
        attribution="© OpenStreetMap contributors (ODbL)",
        schema_version=1,
        metadata={"osm_type": elem_type, "osm_id": elem_id, "engine": "overpass"},
    )


async def _fetch_single_overpass(endpoint: str, ql: str, timeout_s: float) -> list[dict] | None:
    headers = {"User-Agent": USER_AGENT}
    try:
        async with httpx.AsyncClient(timeout=timeout_s, headers=headers, follow_redirects=True) as client:
            resp = await client.post(endpoint, data={"data": ql})
            if resp.status_code == 200:
                data = resp.json()
                elements = data.get("elements")
                # CRITICAL: Overpass returns HTTP 200 with remark="runtime error: Query timed out"
                if data.get("remark") and not elements:
                    return None
                if isinstance(elements, list):
                    return elements
    except (httpx.HTTPError, ValueError, OSError):
        pass
    return None


async def _run_overpass_ql(ql: str, timeout_s: float = 8.5) -> list[dict]:
    """Hedged Overpass call across all configured mirrors."""
    if timeout_s <= 0.5 or not OVERPASS_ENDPOINTS:
        return []

    deadline = time.monotonic() + timeout_s
    primary_task = asyncio.create_task(_fetch_single_overpass(OVERPASS_ENDPOINTS[0], ql, timeout_s))
    done, _ = await asyncio.wait({primary_task}, timeout=min(2.0, timeout_s))

    pending: set[asyncio.Task] = set()
    if primary_task in done:
        res = primary_task.result()
        if res is not None:
            return res
    else:
        pending.add(primary_task)

    # Primary failed fast or is slow -> race all remaining backup mirrors in parallel
    rem_for_backups = max(0.5, deadline - time.monotonic())
    for endpoint in OVERPASS_ENDPOINTS[1:]:
        pending.add(asyncio.create_task(_fetch_single_overpass(endpoint, ql, rem_for_backups)))

    while pending:
        remaining = max(0.1, deadline - time.monotonic())
        finished, pending = await asyncio.wait(
            pending, timeout=remaining, return_when=asyncio.FIRST_COMPLETED
        )
        if not finished:
            break
        for task in finished:
            res = task.result()
            if res is not None:
                for p in pending:
                    p.cancel()
                if pending:
                    await asyncio.gather(*pending, return_exceptions=True)
                return res

    for p in pending:
        p.cancel()
    if pending:
        await asyncio.gather(*pending, return_exceptions=True)
    return []


async def _query_overpass_live(
    bbox: tuple[float, float, float, float],
    ref_lat: float,
    ref_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
    timeout_s: float = 8.5,
) -> list[VaidyaCard]:
    south, west, north, east = bbox
    bbox_str = f"{south},{west},{north},{east}"

    # Broad nw query catches clinics tagged as shop=yes, office, building, or name-only nodes
    ql = (
        f"[out:json][timeout:12];"
        f"("
        f'nw["healthcare:speciality"~"ayurved|ayush|panchakarma|panchkarma",i]({bbox_str});'
        f'nw["name"~"ayurved|vaidya|panchakarma|panchkarma|patanjali|kottakkal|kotakkal|ayush|chikitsalay|aushadhalay|aushadhi|rasashala|baidyanath|dhanvantari|dhanwantari|jiva|आयुर्वेद|वैद्य|पतंजलि|पंचकर्म|चिकित्सालय|औषधालय",i]({bbox_str});'
        f'nw["name:en"~"ayurved|vaidya|panchakarma|panchkarma|patanjali|kottakkal|kotakkal|ayush|chikitsalay|aushadhalay|aushadhi|baidyanath|dhanvantari|dhanwantari|jiva",i]({bbox_str});'
        f'nw["brand"~"patanjali|kottakkal|baidyanath|jiva|ayurved",i]({bbox_str});'
        f");"
        f"out center 250;"
    )
    elements = await _run_overpass_ql(ql, timeout_s=timeout_s)

    cards: list[VaidyaCard] = []
    for elem in elements:
        card = _parse_osm_element(
            elem,
            ref_lat=ref_lat,
            ref_lng=ref_lng,
            city_hint=city_hint,
            state_hint=state_hint,
        )
        if card:
            cards.append(card)
    return cards


def _merge_and_dedupe_cards(*card_groups: list[VaidyaCard]) -> list[VaidyaCard]:
    """Merges live provider feeds without duplicates (earlier groups take priority for richer tags)."""
    merged: list[VaidyaCard] = []
    seen_ids: set[str] = set()
    seen_keys: set[str] = set()

    for group in card_groups:
        for card in group:
            if card.external_id in seen_ids:
                continue
            normalized_name = re.sub(r"[^\w]+", "", card.name.lower())[:28]
            dedupe_key = (
                f"{normalized_name}:"
                f"{round(card.location.coordinates[1], 3)}:{round(card.location.coordinates[0], 3)}"
            )
            if dedupe_key in seen_keys:
                continue
            seen_ids.add(card.external_id)
            seen_keys.add(dedupe_key)
            merged.append(card)

    merged.sort(key=lambda c: c.distance_km if c.distance_km is not None else 9999.0)
    return merged


async def _query_live_osm_combined(
    bbox: tuple[float, float, float, float],
    ref_lat: float,
    ref_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
    deadline: float | None = None,
) -> list[VaidyaCard]:
    """Option A: Ola Maps primary -> automatic OpenStreetMap fallback if quota hit, errored, or sparse."""
    rem = 10.0 if deadline is None else max(0.0, deadline - time.monotonic())
    if rem < 1.5:
        return []

    # 1. Primary: Ola Maps (~300-600ms)
    ola_cards, ola_ok = await _query_ola_maps_live(
        bbox=bbox,
        ref_lat=ref_lat,
        ref_lng=ref_lng,
        city_hint=city_hint,
        state_hint=state_hint,
        timeout_s=min(6.0, rem),
    )
    if ola_ok and len(ola_cards) >= OLA_MIN_RESULTS_BEFORE_OSM_FALLBACK:
        return ola_cards

    # 2. Smart Fallback / Top-up: OpenStreetMap (Overpass + Photon + optional Geoapify)
    rem_after_ola = 8.5 if deadline is None else max(0.0, deadline - time.monotonic())
    if rem_after_ola < 1.5:
        return ola_cards

    geoapify_cards, overpass_cards, photon_cards = await asyncio.gather(
        _query_geoapify_live(
            bbox=bbox,
            ref_lat=ref_lat,
            ref_lng=ref_lng,
            city_hint=city_hint,
            state_hint=state_hint,
            timeout_s=min(5.0, rem_after_ola),
        ),
        _query_overpass_live(
            bbox=bbox,
            ref_lat=ref_lat,
            ref_lng=ref_lng,
            city_hint=city_hint,
            state_hint=state_hint,
            timeout_s=min(8.0, rem_after_ola),
        ),
        _query_photon_live(
            bbox=bbox,
            ref_lat=ref_lat,
            ref_lng=ref_lng,
            city_hint=city_hint,
            state_hint=state_hint,
            timeout_s=min(5.0, rem_after_ola),
        ),
    )
    return _merge_and_dedupe_cards(overpass_cards, ola_cards, geoapify_cards, photon_cards)


async def _fetch_verified_self_registered_in_bbox(
    db: AsyncDatabase,
    bbox: tuple[float, float, float, float],
    ref_lat: float,
    ref_lng: float,
) -> list[VaidyaCard]:
    """Merges only admin-verified self-registered practitioners (never pre-seeded dummy entries)."""
    south, west, north, east = bbox
    query = {
        "verified": True,
        "source": "self_registered",
        "location": {
            "$geoWithin": {
                "$box": [[west, south], [east, north]],
            }
        },
    }
    docs = await db.vaidyas.find(query).limit(50).to_list(length=50)
    return [serialize_vaidya(d, center_lat=ref_lat, center_lng=ref_lng) for d in docs]


async def search_vaidyas_live(
    db: AsyncDatabase,
    lng: float | None = None,
    lat: float | None = None,
    city: str | None = None,
    pincode: str | None = None,
    specialization: str | None = None,
    radius_km: int | None = None,
    teleconsult_only: bool = False,
    page: int = 1,
    limit: int = 50,
) -> VaidyaSearchResponse:
    deadline = time.monotonic() + REQUEST_TIME_BUDGET_SECONDS
    skip = (page - 1) * limit

    # Mode 1: Explicit Teleconsultation filter
    if teleconsult_only:
        query: dict = {"verified": True, "teleconsultation_available": True}
        if specialization and specialization.strip():
            query["specializations"] = {
                "$regex": f"^{re.escape(specialization.strip())}$",
                "$options": "i",
            }
        total = await db.vaidyas.count_documents(query)
        docs = await db.vaidyas.find(query).sort("name", 1).skip(skip).limit(limit).to_list(length=limit)
        return VaidyaSearchResponse(
            items=[serialize_vaidya(d) for d in docs],
            total=total,
            fallback_mode="teleconsultation",
        )

    # Mode 2: Live GPS search
    if lat is not None and lng is not None:
        loc_info = await reverse_geocode_india(lat, lng)
        resolved_city = loc_info.get("city")
        resolved_state = loc_info.get("state")
        mode = "live_gps"
        cache_key = f"gps:{round(lat, 2)}:{round(lng, 2)}"

    # Mode 3: Live City / Pincode search
    elif (city and city.strip()) or (pincode and pincode.strip()):
        loc_info = await resolve_india_city_or_pincode(city=city, pincode=pincode)
        if not loc_info:
            return VaidyaSearchResponse(
                items=[],
                total=0,
                resolved_city=(city or pincode or "").strip(),
                fallback_mode="live_city",
            )
        lat = loc_info["lat"]
        lng = loc_info["lng"]
        resolved_city = loc_info.get("city")
        resolved_state = loc_info.get("state")
        mode = "live_city"
        cache_key = f"city:{(resolved_city or city or pincode or '').lower().strip()}"

    # Mode 4: No location supplied
    else:
        return VaidyaSearchResponse(
            items=[],
            total=0,
            fallback_mode="directory",
        )

    effective_radius_km = radius_km if radius_km is not None else 20
    half_deg = max(0.05, min(1.5, effective_radius_km / 111.0))
    bbox = _make_bbox(lat, lng, half_deg=half_deg)
    cache_key = f"{cache_key}:r{effective_radius_km}"

    fallback_notice: str | None = None
    final_city = resolved_city
    final_state = resolved_state
    final_center = [round(lng, 6), round(lat, 6)]
    applied_radius_km = effective_radius_km

    cached_bundle = _cache_get(_LIVE_CACHE, cache_key)
    if cached_bundle is not None:
        all_cards: list[VaidyaCard] = list(cached_bundle["cards"])
        fallback_notice = cached_bundle.get("fallback_notice")
        final_city = cached_bundle.get("final_city") or resolved_city
        final_state = cached_bundle.get("final_state") or resolved_state
        final_center = cached_bundle.get("final_center") or final_center
        mode = cached_bundle.get("mode") or mode
        applied_radius_km = cached_bundle.get("applied_radius_km", effective_radius_km)
    else:
        # Stage 1: Exact city / GPS bounding box (~20 km radius by default) — Live Places + DB in parallel
        live_cards, self_reg_cards = await asyncio.gather(
            _query_live_osm_combined(
                bbox=bbox,
                ref_lat=lat,
                ref_lng=lng,
                city_hint=resolved_city,
                state_hint=resolved_state,
                deadline=deadline,
            ),
            _fetch_verified_self_registered_in_bbox(
                db=db,
                bbox=bbox,
                ref_lat=lat,
                ref_lng=lng,
            ),
        )
        all_cards = self_reg_cards + live_cards

        # Stage 2: If 0 found locally, auto-expand regional window
        if not all_cards and (deadline - time.monotonic()) >= 3.5:
            expanded_half_deg = max(0.35, min(1.5, half_deg * 1.75))
            wide_bbox = _make_bbox(lat, lng, half_deg=expanded_half_deg)
            wide_live, wide_self = await asyncio.gather(
                _query_live_osm_combined(
                    bbox=wide_bbox,
                    ref_lat=lat,
                    ref_lng=lng,
                    city_hint=resolved_city,
                    state_hint=resolved_state,
                    deadline=deadline,
                ),
                _fetch_verified_self_registered_in_bbox(
                    db=db,
                    bbox=wide_bbox,
                    ref_lat=lat,
                    ref_lng=lng,
                ),
            )
            all_cards = wide_self + wide_live
            if all_cards:
                mode = "nearby_city"
                applied_radius_km = round(expanded_half_deg * 111)
                fallback_notice = (
                    f"No Ayurvedic centers were mapped right inside {resolved_city or 'your immediate area'}. "
                    f"Showing {len(all_cards)} live centers from nearby surrounding areas."
                )

        # Stage 3: If STILL 0 found, automatically search the nearest major Indian city live
        if not all_cards and (deadline - time.monotonic()) >= 3.0:
            for hub in _nearest_major_hubs(lat, lng, exclude_city=resolved_city, top_n=2):
                hub_bbox = _make_bbox(hub["lat"], hub["lng"], half_deg=0.18)
                hub_live, hub_self = await asyncio.gather(
                    _query_live_osm_combined(
                        bbox=hub_bbox,
                        ref_lat=lat,
                        ref_lng=lng,
                        city_hint=hub["city"],
                        state_hint=hub["state"],
                        deadline=deadline,
                    ),
                    _fetch_verified_self_registered_in_bbox(
                        db=db,
                        bbox=hub_bbox,
                        ref_lat=lat,
                        ref_lng=lng,
                    ),
                )
                hub_cards = hub_self + hub_live
                if hub_cards:
                    all_cards = hub_cards
                    mode = "nearby_city"
                    final_city = hub["city"]
                    final_state = hub["state"]
                    final_center = [round(hub["lng"], 6), round(hub["lat"], 6)]
                    fallback_notice = (
                        f"No Ayurvedic centers are currently mapped in {resolved_city or 'your exact location'}. "
                        f"Showing live centers from the nearest major city: {hub['city']} (~{round(hub['dist_km'])} km away)."
                    )
                    break

        if all_cards:
            _cache_set(
                _LIVE_CACHE,
                cache_key,
                {
                    "cards": all_cards,
                    "fallback_notice": fallback_notice,
                    "final_city": final_city,
                    "final_state": final_state,
                    "final_center": final_center,
                    "mode": mode,
                    "applied_radius_km": applied_radius_km,
                },
                LIVE_CACHE_TTL_SECONDS,
            )

    if specialization and specialization.strip():
        spec_low = specialization.strip().lower()
        filtered = [
            c for c in all_cards
            if any(s.lower() == spec_low for s in c.specializations)
        ]
    else:
        filtered = all_cards

    paged = filtered[skip : skip + limit]
    return VaidyaSearchResponse(
        items=paged,
        total=len(filtered),
        search_center=final_center,
        applied_radius_km=applied_radius_km,
        radius_expanded=(mode == "nearby_city"),
        resolved_city=final_city,
        resolved_state=final_state,
        fallback_notice=fallback_notice,
        fallback_mode=mode,
    )


async def list_specializations(db: AsyncDatabase) -> list[dict]:
    pipeline = [
        {"$match": {"verified": True, "source": "self_registered"}},
        {"$unwind": "$specializations"},
        {"$group": {"_id": "$specializations", "count": {"$sum": 1}}},
    ]
    cursor = await db.vaidyas.aggregate(pipeline)
    docs = await cursor.to_list(length=50)
    merged: dict[str, int | None] = {name: None for name in DEFAULT_SPECIALIZATIONS}
    for d in docs:
        merged[d["_id"]] = d["count"]
    return [{"specialization": k, "count": v} for k, v in merged.items()]