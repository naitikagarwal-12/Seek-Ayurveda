from datetime import datetime, timedelta, timezone
import re
import httpx
from pymongo.asynchronous.database import AsyncDatabase
from app.core.config import settings
from app.models.common import GeoPoint
from app.models.vaidya import VaidyaAddress, VaidyaCard, VaidyaContact, VaidyaSearchResponse

OVERPASS_ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
)

LIVE_AYURVEDA_NAME_RE = re.compile(
    r"\b(ayurved\w*|vaidya\w*|panchakarma|patanjali\s+chikitsalaya|kottakkal|"
    r"arya\s+vaidya|ayush|chikitsalaya|aushadhalaya|bams|rasashala)\b",
    re.IGNORECASE,
)

CLINIC_OR_HOSPITAL_RE = re.compile(
    r"\b(clinic|hospital|centre|center|chikitsalaya|dispensary|panchakarma|"
    r"vaidya|doctor|dr\.|aushadhalaya|wellness|nursing|institute|college|health)\b",
    re.IGNORECASE,
)

LIVE_CACHE_TTL_HOURS = 24


def serialize_vaidya(doc: dict) -> VaidyaCard:
    distance_m = doc.get("distance_m")
    return VaidyaCard(
        id=str(doc["_id"]),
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
        distance_km=round(distance_m / 1000.0, 2) if distance_m is not None else None,
        source=doc.get("source", "unknown"),
        attribution=doc.get("attribution"),
        schema_version=doc.get("schema_version", 1),
        metadata=doc.get("metadata") or {},
    )


def _build_base_query(specialization: str | None, teleconsult_only: bool) -> dict:
    query: dict = {"verified": True}
    if specialization and specialization.strip():
        query["specializations"] = {
            "$regex": f"^{re.escape(specialization.strip())}$",
            "$options": "i",
        }
    if teleconsult_only:
        query["teleconsultation_available"] = True
    return query


async def _run_geonear(
    db: AsyncDatabase,
    lng: float,
    lat: float,
    radius_km: int,
    base_query: dict,
    page: int,
    limit: int,
) -> tuple[list[dict], int]:
    skip = (page - 1) * limit
    pipeline = [
        {
            "$geoNear": {
                "near": {"type": "Point", "coordinates": [lng, lat]},
                "distanceField": "distance_m",
                "maxDistance": radius_km * 1000,
                "query": base_query,
                "spherical": True,
            }
        },
        {
            "$facet": {
                "items": [{"$skip": skip}, {"$limit": limit}],
                "meta": [{"$count": "total"}],
            }
        },
    ]
    cursor = await db.vaidyas.aggregate(pipeline)
    results = await cursor.to_list(length=1)
    if not results:
        return [], 0
    items = results[0].get("items", [])
    total = results[0]["meta"][0]["total"] if results[0].get("meta") else 0
    return items, total


def _clean_text(val: str | None, fallback: str, max_len: int) -> str:
    text = re.sub(r"\s+", " ", (val or "")).strip()
    if len(text) < 2:
        text = fallback
    return text[:max_len]


def _parse_osm_element(elem: dict, city_hint: str | None = None) -> dict | None:
    tags = elem.get("tags") or {}
    name = re.sub(r"\s+", " ", (tags.get("name") or "")).strip()
    if len(name) < 3:
        return None

    amenity = (tags.get("amenity") or "").lower()
    healthcare = (tags.get("healthcare") or "").lower()
    speciality = (tags.get("healthcare:speciality") or "").lower()

    is_explicit_ayush = "ayurveda" in speciality or "ayush" in speciality
    has_ayur_name = bool(LIVE_AYURVEDA_NAME_RE.search(name))
    if not (is_explicit_ayush or has_ayur_name):
        return None

    # Exclude generic retail shops unless clearly an Ayurvedic clinic/chikitsalaya
    if not is_explicit_ayush and amenity not in ("clinic", "hospital", "doctors") and not healthcare:
        if not CLINIC_OR_HOSPITAL_RE.search(name):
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
    elif amenity == "hospital" or healthcare == "hospital" or "hospital" in name_low:
        facility_type = "hospital"
    elif amenity == "doctors" or healthcare == "doctor" or name_low.startswith("dr.") or name_low.startswith("vaidya "):
        facility_type = "practitioner"
    else:
        facility_type = "clinic"

    specializations = ["General Ayurveda"]
    if "panchakarma" in name_low or "panchakarma" in speciality:
        specializations.append("Panchakarma")
    if "skin" in name_low or "derma" in name_low:
        specializations.append("Skin Care")
    if "joint" in name_low or "ortho" in name_low or "spine" in name_low:
        specializations.append("Joint Care")

    street_parts = [
        tags.get("addr:housenumber"),
        tags.get("addr:street"),
        tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
    ]
    raw_line1 = ", ".join(p.strip() for p in street_parts if p and p.strip())
    line1 = _clean_text(
        tags.get("addr:full") or raw_line1,
        fallback=f"{name}, Nearby Area",
        max_len=250,
    )
    city = _clean_text(
        tags.get("addr:city")
        or tags.get("addr:town")
        or tags.get("addr:district")
        or city_hint,
        fallback="Local Area",
        max_len=100,
    )
    state = _clean_text(tags.get("addr:state"), fallback="India", max_len=100)

    raw_pin = re.sub(r"\D+", "", tags.get("addr:postcode") or "")
    pincode = raw_pin[:10] if len(raw_pin) == 6 else None

    phone = tags.get("phone") or tags.get("contact:phone") or tags.get("mobile")
    website = tags.get("website") or tags.get("contact:website")
    if website and not website.startswith(("http://", "https://")):
        website = f"https://{website}"
    timings = tags.get("opening_hours")

    now = datetime.now(timezone.utc)
    elem_type = elem.get("type", "node")
    elem_id = elem.get("id")
    return {
        "external_id": f"osm_live_{elem_type}_{elem_id}",
        "name": name[:150],
        "facility_type": facility_type,
        "qualifications": ["Ayurvedic Practice (OSM Live)"],
        "specializations": specializations,
        "languages": ["Hindi", "English"],
        "address": {
            "line1": line1,
            "city": city,
            "state": state,
            "pincode": pincode,
        },
        "location": {
            "type": "Point",
            "coordinates": [round(el_lng, 6), round(el_lat, 6)],
        },
        "contact": {
            "phone": phone.strip() if isinstance(phone, str) and phone.strip() else None,
            "website": website.strip() if isinstance(website, str) and website.strip() else None,
            "timings": timings.strip() if isinstance(timings, str) and timings.strip() else None,
        },
        "teleconsultation_available": False,
        "consultation_fee_inr": None,
        "verified": True,
        "source": "openstreetmap_live",
        "attribution": "© OpenStreetMap contributors (ODbL)",
        "schema_version": 1,
        "metadata": {"osm_type": elem_type, "osm_id": elem_id},
        "created_at": now,
        "updated_at": now,
    }


async def _fetch_and_cache_live_osm_vaidyas(
    db: AsyncDatabase,
    lng: float,
    lat: float,
    radius_km: int,
    city_hint: str | None = None,
) -> int:
    """
    Fetches live Ayurvedic clinics/hospitals near (lat, lng) from OpenStreetMap Overpass API
    and upserts them into db.vaidyas. Uses a 24h geo-cell cache to keep lookups fast.
    Fails silently on timeout/rate-limit so MongoDB fallback always works.
    """
    search_radius_km = max(15, min(radius_km, 50))
    cell_key = f"{round(lat, 2)}:{round(lng, 2)}:{search_radius_km}"
    now = datetime.now(timezone.utc)

    cached = await db.vaidya_live_cache.find_one({"cache_key": cell_key})
    if cached:
        fetched_at = cached.get("fetched_at")
        if fetched_at:
            if fetched_at.tzinfo is None:
                fetched_at = fetched_at.replace(tzinfo=timezone.utc)
            if now - fetched_at < timedelta(hours=LIVE_CACHE_TTL_HOURS):
                return 0

    radius_m = search_radius_km * 1000
    overpass_ql = (
        f"[out:json][timeout:8];"
        f"("
        f'nwr["healthcare:speciality"~"ayurveda|ayush",i](around:{radius_m},{lat},{lng});'
        f'nwr["amenity"~"clinic|hospital|doctors"]["name"~"ayurved|vaidya|panchakarma|patanjali|kottakkal|ayush",i](around:{radius_m},{lat},{lng});'
        f'nwr["healthcare"]["name"~"ayurved|vaidya|panchakarma|patanjali|kottakkal|ayush",i](around:{radius_m},{lat},{lng});'
        f'nwr["name"~"ayurved.*(clinic|hospital|centre|center|chikitsalaya|panchakarma|dispensary)|patanjali chikitsalaya|panchakarma",i](around:{radius_m},{lat},{lng});'
        f");"
        f"out center 40;"
    )

    elements: list[dict] = []
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}
    for endpoint in OVERPASS_ENDPOINTS:
        try:
            async with httpx.AsyncClient(timeout=10.0, headers=headers) as client:
                resp = await client.post(endpoint, data={"data": overpass_ql})
                if resp.status_code == 200:
                    data = resp.json()
                    elements = data.get("elements") or []
                    break
        except (httpx.HTTPError, ValueError):
            continue

    inserted = 0
    for elem in elements:
        doc = _parse_osm_element(elem, city_hint=city_hint)
        if not doc:
            continue
        res = await db.vaidyas.update_one(
            {"external_id": doc["external_id"]},
            {"$setOnInsert": doc},
            upsert=True,
        )
        if res.upserted_id is not None:
            inserted += 1

    await db.vaidya_live_cache.update_one(
        {"cache_key": cell_key},
        {"$set": {"cache_key": cell_key, "fetched_at": now, "found_count": len(elements)}},
        upsert=True,
    )
    return inserted


async def search_vaidyas(
    db: AsyncDatabase,
    lng: float | None = None,
    lat: float | None = None,
    specialization: str | None = None,
    radius_km: int = 15,
    teleconsult_only: bool = False,
    page: int = 1,
    limit: int = 20,
    city_hint: str | None = None,
) -> VaidyaSearchResponse:
    skip = (page - 1) * limit

    # Mode 1: Direct teleconsultation filter
    if teleconsult_only:
        query = _build_base_query(specialization, teleconsult_only=True)
        total = await db.vaidyas.count_documents(query)
        docs = await db.vaidyas.find(query).sort("name", 1).skip(skip).limit(limit).to_list(length=limit)
        return VaidyaSearchResponse(
            items=[serialize_vaidya(d) for d in docs],
            total=total,
            fallback_mode="teleconsultation",
        )

    # Mode 2: Geo search (DB first + Live OSM enrichment if local area has < 5 clinics)
    if lng is not None and lat is not None:
        base_query = _build_base_query(specialization, teleconsult_only=False)
        docs, total = await _run_geonear(db, lng, lat, radius_km, base_query, page, limit)

        if page == 1 and total < 5:
            added = await _fetch_and_cache_live_osm_vaidyas(
                db=db,
                lng=lng,
                lat=lat,
                radius_km=max(radius_km, 25),
                city_hint=city_hint,
            )
            if added > 0:
                docs, total = await _run_geonear(db, lng, lat, radius_km, base_query, page, limit)

        if total > 0:
            return VaidyaSearchResponse(
                items=[serialize_vaidya(d) for d in docs],
                total=total,
                search_center=[lng, lat],
                applied_radius_km=radius_km,
                radius_expanded=False,
                fallback_mode="nearby",
            )

        # Progressive expansion: requested -> 50 km -> 200 km
        radii = sorted({r for r in (50, 200) if r > radius_km})
        for r in radii:
            docs, total = await _run_geonear(db, lng, lat, r, base_query, page, limit)
            if total > 0:
                return VaidyaSearchResponse(
                    items=[serialize_vaidya(d) for d in docs],
                    total=total,
                    search_center=[lng, lat],
                    applied_radius_km=r,
                    radius_expanded=True,
                    fallback_mode="radius_expanded",
                )

        # Fallback: 0 physical clinics within 200 km -> return verified teleconsultation Vaidyas
        tele_query = _build_base_query(specialization, teleconsult_only=True)
        total = await db.vaidyas.count_documents(tele_query)
        docs = await db.vaidyas.find(tele_query).sort("name", 1).skip(skip).limit(limit).to_list(length=limit)
        return VaidyaSearchResponse(
            items=[serialize_vaidya(d) for d in docs],
            total=total,
            search_center=[lng, lat],
            applied_radius_km=200,
            radius_expanded=True,
            fallback_mode="teleconsultation",
        )

    # Mode 3: General directory listing when no coordinates or city were provided
    query = _build_base_query(specialization, teleconsult_only=False)
    total = await db.vaidyas.count_documents(query)
    docs = await db.vaidyas.find(query).sort("name", 1).skip(skip).limit(limit).to_list(length=limit)
    return VaidyaSearchResponse(
        items=[serialize_vaidya(d) for d in docs],
        total=total,
        fallback_mode="directory",
    )


async def list_specializations(db: AsyncDatabase) -> list[dict]:
    pipeline = [
        {"$match": {"verified": True}},
        {"$unwind": "$specializations"},
        {"$group": {"_id": "$specializations", "count": {"$sum": 1}}},
        {"$sort": {"count": -1, "_id": 1}},
    ]
    cursor = await db.vaidyas.aggregate(pipeline)
    docs = await cursor.to_list(length=100)
    return [{"specialization": d["_id"], "count": d["count"]} for d in docs]