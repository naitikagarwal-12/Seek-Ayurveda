import json
from pathlib import Path
from app.main import app

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


def test_vaidyas_seed_uses_strict_geojson_lng_lat_within_india():
    vaidyas_path = DATA_DIR / "vaidyas.json"
    assert vaidyas_path.exists(), "backend/data/vaidyas.json is missing"

    records = json.loads(vaidyas_path.read_text(encoding="utf-8"))
    assert isinstance(records, list) and len(records) > 0

    seen_ids: set[str] = set()
    for doc in records:
        ext_id = doc["external_id"]
        assert ext_id not in seen_ids, f"Duplicate external_id: {ext_id}"
        seen_ids.add(ext_id)

        loc = doc["location"]
        assert loc["type"] == "Point"
        coords = loc["coordinates"]
        assert isinstance(coords, list) and len(coords) == 2

        lng, lat = float(coords[0]), float(coords[1])
        # Strict India bounds: longitude [68, 98], latitude [6, 38], and lng > lat everywhere in India
        assert 68.0 <= lng <= 98.0, f"Longitude out of India bounds for {ext_id}: {lng}"
        assert 6.0 <= lat <= 38.0, f"Latitude out of India bounds for {ext_id}: {lat}"
        assert lng > lat, f"Coordinates appear swapped [lat, lng] instead of [lng, lat] for {ext_id}"


def test_vaidya_and_core_routes_registered_in_openapi():
    paths = app.openapi()["paths"]

    required_paths = [
        "/health",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/dosha-quiz",
        "/api/v1/vaidyas/nearby",
        "/api/v1/vaidyas/specializations",
        "/api/v1/vaidyas/register",
        "/api/v1/info-hub/articles",
        "/api/v1/info-hub/sync",
        "/api/v1/scanner/extract",
        "/api/v1/scanner/analyze",
        "/api/v1/scanner/history",
        "/api/v1/pantry/detect",
        "/api/v1/pantry/recipes",
        "/api/v1/pantry/bookmarks",
        "/api/v1/ayursaathi/context",
        "/api/v1/ayursaathi/bookmarks",
    ]
    for route in required_paths:
        assert route in paths, f"Missing expected route: {route}"

    nearby_params = {p["name"] for p in paths["/api/v1/vaidyas/nearby"]["get"]["parameters"]}
    assert {"lat", "lng", "city", "pincode", "radius_km", "teleconsult_only"}.issubset(nearby_params)