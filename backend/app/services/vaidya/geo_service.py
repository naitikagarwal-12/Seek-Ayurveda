import re
from pymongo.asynchronous.database import AsyncDatabase
from app.models.common import GeoPoint
from app.models.vaidya import VaidyaAddress, VaidyaCard, VaidyaContact, VaidyaSearchResponse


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


async def search_vaidyas(
    db: AsyncDatabase,
    lng: float | None = None,
    lat: float | None = None,
    specialization: str | None = None,
    radius_km: int = 15,
    teleconsult_only: bool = False,
    page: int = 1,
    limit: int = 20,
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

    # Mode 2: Geo search with progressive radius (requested -> 50 km -> 200 km -> teleconsult)
    if lng is not None and lat is not None:
        base_query = _build_base_query(specialization, teleconsult_only=False)
        radii = sorted({r for r in (radius_km, 50, 200) if r >= radius_km})

        for r in radii:
            docs, total = await _run_geonear(db, lng, lat, r, base_query, page, limit)
            if total > 0:
                expanded = r > radius_km
                return VaidyaSearchResponse(
                    items=[serialize_vaidya(d) for d in docs],
                    total=total,
                    search_center=[lng, lat],
                    applied_radius_km=r,
                    radius_expanded=expanded,
                    fallback_mode="radius_expanded" if expanded else "nearby",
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