"""Pre-seed validator for all JSON datasets in backend/data/."""

import json
import sys
from pathlib import Path

DATA_DIR = Path(__file__).parent.parent / "data"
VALID_RISK_LEVELS = {"safe", "caution", "harmful", "medical_supervision_required"}
VALID_DOSHAS = {"Vata", "Pitta", "Kapha"}


def load_json(filename: str) -> list:
    path = DATA_DIR / filename
    if not path.exists():
        raise FileNotFoundError(f"Missing data file: {path}")
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data:
        raise ValueError(f"{filename} must be a non-empty JSON array.")
    return data


def validate_ingredients() -> list[str]:
    errors = []
    items = load_json("ingredients_kb.json")
    seen = set()
    for i, item in enumerate(items):
        key = item.get("canonical_name", "").strip().lower()
        if not key:
            errors.append(f"ingredients_kb[{i}]: missing canonical_name")
        elif key in seen:
            errors.append(f"ingredients_kb[{i}]: duplicate canonical_name '{key}'")
        seen.add(key)

        if item.get("risk_level") not in VALID_RISK_LEVELS:
            errors.append(f"ingredients_kb[{i}] ({key}): invalid risk_level '{item.get('risk_level')}'")
        penalty = item.get("score_penalty")
        if not isinstance(penalty, int) or not (0 <= penalty <= 50):
            errors.append(f"ingredients_kb[{i}] ({key}): score_penalty must be int 0..50")
    return errors


def validate_vaidyas() -> list[str]:
    errors = []
    items = load_json("vaidyas.json")
    seen = set()
    for i, item in enumerate(items):
        ext_id = item.get("external_id", "").strip()
        if not ext_id or ext_id in seen:
            errors.append(f"vaidyas[{i}]: missing or duplicate external_id '{ext_id}'")
        seen.add(ext_id)

        loc = item.get("location", {})
        coords = loc.get("coordinates", [])
        if loc.get("type") != "Point" or len(coords) != 2:
            errors.append(f"vaidyas[{i}] ({ext_id}): invalid GeoJSON Point")
        else:
            lng, lat = coords
            if not (68.0 <= lng <= 98.0 and 6.0 <= lat <= 38.0):
                errors.append(
                    f"vaidyas[{i}] ({ext_id}): coordinates [{lng}, {lat}] outside India bounds (check [lng, lat] order!)"
                )
    return errors


def validate_recipes() -> list[str]:
    errors = []
    items = load_json("recipes.json")
    seen = set()
    for i, item in enumerate(items):
        slug = item.get("slug", "").strip()
        if not slug or slug in seen:
            errors.append(f"recipes[{i}]: missing or duplicate slug '{slug}'")
        seen.add(slug)

        if not item.get("core_ingredients"):
            errors.append(f"recipes[{i}] ({slug}): empty core_ingredients")
        doshas = set(item.get("dosha_suitability", []))
        if not doshas or not doshas.issubset(VALID_DOSHAS):
            errors.append(f"recipes[{i}] ({slug}): invalid dosha_suitability {doshas}")
    return errors


def validate_rules() -> list[str]:
    errors = []
    va = load_json("viruddha_ahara.json")
    for i, rule in enumerate(va):
        if not rule.get("group_a") or not rule.get("group_b") or not rule.get("reason"):
            errors.append(f"viruddha_ahara[{i}]: missing group_a, group_b, or reason")

    rc = load_json("ritucharya_rules.json")
    if not any(r.get("condition", {}).get("default") for r in rc):
        errors.append("ritucharya_rules: must include one default fallback rule")
    return errors


def main() -> None:
    all_errors = (
        validate_ingredients()
        + validate_vaidyas()
        + validate_recipes()
        + validate_rules()
    )
    if all_errors:
        print("VALIDATION FAILED:")
        for err in all_errors:
            print(f"  - {err}")
        sys.exit(1)

    print("ALL DATA FILES VALIDATED SUCCESSFULLY.")


if __name__ == "__main__":
    main()