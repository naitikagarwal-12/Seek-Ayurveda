from datetime import datetime, timezone
import math
import re
import time
import httpx
from pymongo.asynchronous.database import AsyncDatabase
from app.core.config import settings
from app.models.common import GeoPoint
from app.models.vaidya import VaidyaAddress, VaidyaCard, VaidyaContact, VaidyaSearchResponse

NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search"
NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse"

OVERPASS_ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)

# Lightweight in-memory TTL cache (no Redis required)
_LIVE_CACHE: dict[str, tuple[float, dict]] = {}
_GEO_CACHE: dict[str, tuple[float, dict | None]] = {}
LIVE_CACHE_TTL_SECONDS = 1200  # 20 minutes
GEO_CACHE_TTL_SECONDS = 3600   # 60 minutes
MAX_CACHE_ENTRIES = 120

AYURVEDA_NAME_RE = re.compile(
    r"\b("
    r"ayurved\w*|vaidya\w*|panchakarma|patanjali\s+(chikitsalaya|arogya|mega|clinic|center|centre)|"
    r"kottakkal|arya\s+vaidya|ayush|chikitsalaya|aushadhalaya|rasashala|bams|"
    r"jiva\s+ayurved\w*|sri\s+sri\s+tattva|baidyanath\s+chikitsalaya|kerala\s+ayurved\w*"
    r")\b",
    re.IGNORECASE,
)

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
    "convenience",
    "department_store",
    "mall",
    "bus_stop",
    "fuel",
    "bank",
    "atm",
    "place_of_worship",
    "park",
    "parking",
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


def _clamp_bbox(
    center_lat: float,
    center_lng: float,
    raw_bbox: list[float] | None = None,
    min_half_deg: float = 0.08,
    max_half_deg: float = 0.22,
) -> tuple[float, float, float, float]:
    """
    Returns (south, west, north, east) clamped to a city-appropriate window
    (~18 km to ~48 km across) so Overpass covers the entire city without timing out.
    """
    if raw_bbox and len(raw_bbox) == 4:
        south, north, west, east = raw_bbox
        lat_half = max(min_half_deg, min(max_half_deg, (north - south) / 2.0 + 0.02))
        lng_half = max(min_half_deg, min(max_half_deg, (east - west) / 2.0 + 0.02))
    else:
        lat_half = 0.14
        lng_half = 0.14

    south = max(6.0, round(center_lat - lat_half, 5))
    north = min(38.0, round(center_lat + lat_half, 5))
    west = max(68.0, round(center_lng - lng_half, 5))
    east = min(98.0, round(center_lng + lng_half, 5))
    return south, west, north, east


def _extract_city_state(address: dict, fallback_city: str | None = None) -> tuple[str | None, str | None]:
    city = (
        address.get("city")
        or address.get("town")
        or address.get("municipality")
        or address.get("state_district")
        or address.get("county")
        or address.get("suburb")
        or address.get("village")
        or fallback_city
    )
    state = address.get("state")
    if city:
        city = re.sub(r"\s+District$", "", city.strip(), flags=re.IGNORECASE)
    return (city.strip() if city else None), (state.strip() if state else None)


async def resolve_india_city_or_pincode(
    city: str | None = None, pincode: str | None = None
) -> dict | None:
    """Forward geocodes an Indian city or 6-digit pincode via Nominatim (cached)."""
    query_text = (pincode or city or "").strip()
    if not query_text:
        return None

    cache_key = f"fwd:{query_text.lower()}"
    cached = _cache_get(_GEO_CACHE, cache_key)
    if cached is not None:
        return cached

    params = {
        "q": f"{query_text}, India",
        "format": "jsonv2",
        "addressdetails": 1,
        "countrycodes": "in",
        "limit": 1,
    }
    headers = {
        "User-Agent": settings.NOMINATIM_USER_AGENT,
        "Accept-Language": "en",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0, headers=headers) as client:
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
            raw_bb = [float(x) for x in top.get("boundingbox", [])] if top.get("boundingbox") else None
            resolved_city, resolved_state = _extract_city_state(
                top.get("address") or {}, fallback_city=city
            )
            info = {
                "lat": lat,
                "lng": lng,
                "bbox": _clamp_bbox(lat, lng, raw_bb),
                "city": resolved_city or query_text,
                "state": resolved_state or "India",
            }
            _cache_set(_GEO_CACHE, cache_key, info, GEO_CACHE_TTL_SECONDS)
            return info
    except (httpx.HTTPError, ValueError, KeyError):
        return None


async def reverse_geocode_india(lat: float, lng: float) -> dict:
    """Reverse geocodes GPS coordinates to city/state via Nominatim (cached)."""
    cache_key = f"rev:{round(lat, 2)}:{round(lng, 2)}"
    cached = _cache_get(_GEO_CACHE, cache_key)
    if cached is not None:
        return cached

    params = {
        "lat": lat,
        "lon": lng,
        "format": "jsonv2",
        "addressdetails": 1,
        "zoom": 10,
    }
    headers = {
        "User-Agent": settings.NOMINATIM_USER_AGENT,
        "Accept-Language": "en",
    }
    city_name = None
    state_name = None
    raw_bb = None

    try:
        async with httpx.AsyncClient(timeout=10.0, headers=headers) as client:
            resp = await client.get(NOMINATIM_REVERSE_URL, params=params)
            if resp.status_code == 200:
                data = resp.json()
                city_name, state_name = _extract_city_state(data.get("address") or {})
                if data.get("boundingbox"):
                    raw_bb = [float(x) for x in data["boundingbox"]]
    except (httpx.HTTPError, ValueError):
        pass

    info = {
        "lat": lat,
        "lng": lng,
        "bbox": _clamp_bbox(lat, lng, raw_bb, min_half_deg=0.12, max_half_deg=0.20),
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


def _parse_osm_element(
    elem: dict,
    center_lat: float,
    center_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
) -> VaidyaCard | None:
    tags = elem.get("tags") or {}
    name = re.sub(r"\s+", " ", (tags.get("name") or tags.get("name:en") or "")).strip()
    if len(name) < 3:
        return None

    # Exclude non-healthcare POIs (roads, restaurants, transit, etc.)
    if any(k in tags for k in ("highway", "railway", "waterway", "natural", "landuse", "public_transport")):
        return None
    amenity = (tags.get("amenity") or "").lower()
    shop = (tags.get("shop") or "").lower()
    tourism = (tags.get("tourism") or "").lower()
    if amenity in EXCLUDED_OSM_VALUES or shop in EXCLUDED_OSM_VALUES or tourism in EXCLUDED_OSM_VALUES:
        return None

    healthcare = (tags.get("healthcare") or "").lower()
    speciality = (tags.get("healthcare:speciality") or "").lower()

    is_explicit_ayush = any(k in speciality for k in ("ayurved", "ayush", "panchakarma"))
    has_ayur_name = bool(AYURVEDA_NAME_RE.search(name))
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

    name_low = name.lower()
    if "panchakarma" in name_low or "panchakarma" in speciality:
        facility_type = "panchakarma_center"
    elif amenity == "hospital" or healthcare == "hospital" or "hospital" in name_low or "college" in name_low:
        facility_type = "hospital"
    elif (
        amenity == "doctors"
        or healthcare == "doctor"
        or name_low.startswith(("dr.", "dr ", "vaidya "))
    ):
        facility_type = "practitioner"
    else:
        facility_type = "clinic"

    specializations = ["General Ayurveda"]
    if facility_type == "panchakarma_center" or "panchakarma" in name_low:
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
    if amenity == "pharmacy" or shop in ("herbalist", "chemist") or any(
        k in name_low for k in ("aushadhalaya", "pharmacy", "medical", "store", "dispensary")
    ):
        specializations.append("Herbal Dispensary")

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
        specializations=list(dict.fromkeys(specializations)),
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
        distance_km=_haversine_km(center_lat, center_lng, el_lat, el_lng),
        source="openstreetmap_live",
        attribution="© OpenStreetMap contributors (ODbL)",
        schema_version=1,
        metadata={"osm_type": elem_type, "osm_id": elem_id},
    )


async def _query_overpass_live(
    bbox: tuple[float, float, float, float],
    center_lat: float,
    center_lng: float,
    city_hint: str | None = None,
    state_hint: str | None = None,
) -> list[VaidyaCard]:
    south, west, north, east = bbox
    bbox_str = f"{south},{west},{north},{east}"

    overpass_ql = (
        f"[out:json][timeout:15];"
        f"("
        f'nwr["healthcare:speciality"~"ayurved|ayush|panchakarma",i]({bbox_str});'
        f'nwr["amenity"~"clinic|hospital|doctors|pharmacy"]["name"~"ayurved|vaidya|panchakarma|patanjali|kottakkal|ayush|chikitsalaya|aushadhalaya|jiva|baidyanath",i]({bbox_str});'
        f'nwr["healthcare"]["name"~"ayurved|vaidya|panchakarma|patanjali|kottakkal|ayush|chikitsalaya|aushadhalaya|jiva",i]({bbox_str});'
        f'nwr["name"~"ayurved|panchakarma|patanjali chikitsalaya|arya vaidya|kottakkal|aushadhalaya|vaidya.*(clinic|hospital|centre|center)|ayush.*(hospital|clinic|dispensary|centre|center)",i]({bbox_str});'
        f");"
        f"out center 120;"
    )

    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}
    elements: list[dict] = []
    for endpoint in OVERPASS_ENDPOINTS:
        try:
            async with httpx.AsyncClient(timeout=18.0, headers=headers) as client:
                resp = await client.post(endpoint, data={"data": overpass_ql})
                if resp.status_code == 200:
                    data = resp.json()
                    elements = data.get("elements") or []
                    break
        except (httpx.HTTPError, ValueError):
            continue

    cards: list[VaidyaCard] = []
    seen_keys: set[str] = set()
    for elem in elements:
        card = _parse_osm_element(
            elem,
            center_lat=center_lat,
            center_lng=center_lng,
            city_hint=city_hint,
            state_hint=state_hint,
        )
        if not card:
            continue
        # Deduplicate same-name nodes located within ~100m of each other
        dedupe_key = (
            f"{re.sub(r'[^a-z0-9]+', '', card.name.lower())[:28]}:"
            f"{round(card.location.coordinates[1], 3)}:{round(card.location.coordinates[0], 3)}"
        )
        if dedupe_key in seen_keys:
            continue
        seen_keys.add(dedupe_key)
        cards.append(card)

    cards.sort(key=lambda c: c.distance_km if c.distance_km is not None else 9999.0)
    return cards


async def _fetch_verified_self_registered_in_bbox(
    db: AsyncDatabase,
    bbox: tuple[float, float, float, float],
    center_lat: float,
    center_lng: float,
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
    return [serialize_vaidya(d, center_lat=center_lat, center_lng=center_lng) for d in docs]


async def search_vaidyas_live(
    db: AsyncDatabase,
    lng: float | None = None,
    lat: float | None = None,
    city: str | None = None,
    pincode: str | None = None,
    specialization: str | None = None,
    teleconsult_only: bool = False,
    page: int = 1,
    limit: int = 50,
) -> VaidyaSearchResponse:
    skip = (page - 1) * limit

    # Mode 1: Explicit Teleconsultation filter (verified online practitioners)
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
        bbox = loc_info["bbox"]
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
        bbox = loc_info["bbox"]
        resolved_city = loc_info.get("city")
        resolved_state = loc_info.get("state")
        mode = "live_city"
        cache_key = f"city:{(resolved_city or city or pincode or '').lower().strip()}"

    # Mode 4: No location supplied -> do NOT dump pre-saved DB entries
    else:
        return VaidyaSearchResponse(
            items=[],
            total=0,
            fallback_mode="directory",
        )

    cached_bundle = _cache_get(_LIVE_CACHE, cache_key)
    if cached_bundle is not None:
        all_cards: list[VaidyaCard] = list(cached_bundle["cards"])
    else:
        live_osm_cards = await _query_overpass_live(
            bbox=bbox,
            center_lat=lat,
            center_lng=lng,
            city_hint=resolved_city,
            state_hint=resolved_state,
        )
        self_reg_cards = await _fetch_verified_self_registered_in_bbox(
            db=db,
            bbox=bbox,
            center_lat=lat,
            center_lng=lng,
        )
        # Put verified self-registered practitioners first, followed by live OSM sorted by distance
        all_cards = self_reg_cards + live_osm_cards
        _cache_set(_LIVE_CACHE, cache_key, {"cards": all_cards}, LIVE_CACHE_TTL_SECONDS)

    # Filter by specialization if selected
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
        search_center=[round(lng, 6), round(lat, 6)],
        applied_radius_km=None,
        radius_expanded=False,
        resolved_city=resolved_city,
        resolved_state=resolved_state,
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