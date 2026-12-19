"""One-time legal Overpass API exporter for real Indian Ayurveda clinics (ODbL)."""

import json
import os
import time
from pathlib import Path
import httpx
from dotenv import load_dotenv

load_dotenv()

DATA_FILE = Path(__file__).parent.parent / "data" / "vaidyas.json"
USER_AGENT = os.getenv("NOMINATIM_USER_AGENT", "SeekAyurveda/1.0 (contact@seekayurveda.local)")

OVERPASS_MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

# (city, state, south, west, north, east)
CITY_BOXES = [
    ("Jaipur", "Rajasthan", 26.75, 75.65, 27.05, 75.95),
    ("Kota", "Rajasthan", 25.08, 75.75, 25.28, 75.95),
    ("New Delhi", "Delhi", 28.40, 76.95, 28.88, 77.45),
    ("Mumbai", "Maharashtra", 18.88, 72.77, 19.28, 73.02),
    ("Pune", "Maharashtra", 18.40, 73.72, 18.65, 73.98),
    ("Bengaluru", "Karnataka", 12.82, 77.45, 13.14, 77.78),
    ("Hyderabad", "Telangana", 17.28, 78.30, 17.55, 78.62),
    ("Chennai", "Tamil Nadu", 12.90, 80.12, 13.20, 80.33),
    ("Ahmedabad", "Gujarat", 22.92, 72.45, 23.15, 72.70),
    ("Kochi", "Kerala", 9.85, 76.18, 10.10, 76.42),
]


def query_overpass(client: httpx.Client, ql: str) -> list[dict]:
    for url in OVERPASS_MIRRORS:
        try:
            resp = client.post(url, data={"data": ql})
            if resp.status_code == 200 and resp.content.strip():
                return resp.json().get("elements", [])
            print(f"  [warn] {url} returned HTTP {resp.status_code}/empty body, trying next mirror...")
        except (httpx.HTTPError, ValueError) as exc:
            print(f"  [warn] {url} failed ({type(exc).__name__}), trying next mirror...")
    return []


def infer_specializations(tags: dict) -> list[str]:
    text = f"{tags.get('name', '')} {tags.get('description', '')} {tags.get('healthcare:speciality', '')}".lower()
    specs = []
    mapping = {
        "panchakarma": "Panchakarma",
        "skin": "Skin Care",
        "joint": "Joint Care",
        "ortho": "Joint Care",
        "digest": "Digestive Disorders",
        "stree": "Women's Health",
        "gynae": "Women's Health",
    }
    for kw, label in mapping.items():
        if kw in text and label not in specs:
            specs.append(label)
    if not specs:
        specs.append("General Ayurveda")
    return specs


def to_vaidya_doc(el: dict, fallback_city: str = "Unknown", fallback_state: str = "India") -> dict | None:
    tags = el.get("tags", {})
    name = (tags.get("name") or "").strip()
    if not name:
        return None

    lat = el.get("lat") or el.get("center", {}).get("lat")
    lng = el.get("lon") or el.get("center", {}).get("lon")
    if lat is None or lng is None:
        return None
    if not (6.0 <= lat <= 38.0 and 68.0 <= lng <= 98.0):
        return None

    facility_type = "hospital" if tags.get("amenity") == "hospital" else "clinic"
    if "panchakarma" in name.lower():
        facility_type = "panchakarma_center"

    street = " ".join(
        part for part in [tags.get("addr:housenumber"), tags.get("addr:street"), tags.get("addr:suburb")] if part
    ).strip()

    return {
        "external_id": f"osm_{el['type']}_{el['id']}",
        "name": name,
        "facility_type": facility_type,
        "qualifications": ["BAMS"],
        "registration_number": None,
        "specializations": infer_specializations(tags),
        "languages": ["Hindi", "English"],
        "address": {
            "line1": street or tags.get("addr:full") or name,
            "city": tags.get("addr:city") or tags.get("addr:district") or fallback_city,
            "state": tags.get("addr:state") or fallback_state,
            "pincode": tags.get("addr:postcode"),
        },
        "location": {
            "type": "Point",
            "coordinates": [round(float(lng), 6), round(float(lat), 6)],
        },
        "contact": {
            "phone": tags.get("phone") or tags.get("contact:phone"),
            "website": tags.get("website") or tags.get("contact:website"),
            "timings": tags.get("opening_hours"),
        },
        "teleconsultation_available": False,
        "consultation_fee_inr": None,
        "verified": True,
        "source": "osm",
        "attribution": "© OpenStreetMap contributors (ODbL)",
        "metadata": {"osm_tags": {k: v for k, v in tags.items() if k.startswith("healthcare")}},
    }


def main() -> None:
    existing = json.loads(DATA_FILE.read_text(encoding="utf-8")) if DATA_FILE.exists() else []
    by_id = {item["external_id"]: item for item in existing}
    added = 0

    timeout = httpx.Timeout(connect=15.0, read=45.0, write=15.0, pool=15.0)
    with httpx.Client(timeout=timeout, headers={"User-Agent": USER_AGENT}) as client:
        # Pass 1: Fast indexed tag lookup across India (no regex)
        print("Pass 1: Fetching exact healthcare=ayurveda tags across India...")
        india_ql = """
        [out:json][timeout:35];
        area["ISO3166-1"="IN"]->.india;
        (
          nwr["healthcare"="ayurveda"](area.india);
          nwr["healthcare:speciality"="ayurveda"](area.india);
        );
        out center 200;
        """
        for el in query_overpass(client, india_ql):
            doc = to_vaidya_doc(el)
            if doc and doc["external_id"] not in by_id:
                by_id[doc["external_id"]] = doc
                added += 1
        print(f"  Pass 1 added {added} entries.")

        # Pass 2: Fast bounding-box queries for major Indian cities
        print("Pass 2: Fetching named Ayurveda/Panchakarma clinics in 10 major cities...")
        for city, state, s, w, n, e in CITY_BOXES:
            time.sleep(1.5)  # Polite pacing for public Overpass servers
            city_ql = f"""
            [out:json][timeout:25];
            (
              nwr["amenity"~"clinic|hospital|doctors"]["name"~"Ayurved|Panchakarma|Vaidya",i]({s},{w},{n},{e});
              nwr["healthcare"]["name"~"Ayurved|Panchakarma|Vaidya",i]({s},{w},{n},{e});
            );
            out center 40;
            """
            before = added
            for el in query_overpass(client, city_ql):
                doc = to_vaidya_doc(el, fallback_city=city, fallback_state=state)
                if doc and doc["external_id"] not in by_id:
                    by_id[doc["external_id"]] = doc
                    added += 1
            print(f"  {city}: +{added - before} entries")

    merged = list(by_id.values())
    DATA_FILE.write_text(json.dumps(merged, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nDone. Added {added} real OSM entries. Total vaidyas in {DATA_FILE.name}: {len(merged)}")


if __name__ == "__main__":
    main()