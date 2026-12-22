import asyncio
from typing import Literal
from fastapi import UploadFile
from google.genai import types
from pydantic import BaseModel, Field
from app.core.ai_client import generate_structured
from app.core.storage import process_upload_image, upload_webp_to_cloudinary
from app.models.pantry import DetectedItemDetail, DetectIngredientsResponse, IngredientCategory
from app.utils.normalizer import normalize_pantry_item

_INDIAN_SYNONYMS: dict[str, str] = {
    "dhania": "coriander",
    "dhaniya": "coriander",
    "cilantro": "coriander",
    "coriander leaves": "coriander",
    "pudina": "mint",
    "mint leaves": "mint",
    "kadi patta": "curry leaves",
    "curry leaf": "curry leaves",
    "haldi": "turmeric",
    "turmeric powder": "turmeric",
    "jeera": "cumin",
    "cumin seeds": "cumin",
    "adrak": "ginger",
    "lasun": "garlic",
    "lahsun": "garlic",
    "dahi": "curd",
    "yogurt": "curd",
    "yoghurt": "curd",
    "doodh": "milk",
    "makkhan": "butter",
    "fresh cream": "cream",
    "amul cream": "cream",
    "chaas": "buttermilk",
    "tamatar": "tomato",
    "tomatoes": "tomato",
    "pyaz": "onion",
    "pyaaz": "onion",
    "onions": "onion",
    "aloo": "potato",
    "potatoes": "potato",
    "palak": "spinach",
    "bhindi": "okra",
    "lady finger": "okra",
    "baingan": "brinjal",
    "eggplant": "brinjal",
    "gajar": "carrot",
    "carrots": "carrot",
    "matar": "peas",
    "green pea": "peas",
    "green peas": "peas",
    "pea": "peas",
    "gobhi": "cauliflower",
    "gobi": "cauliflower",
    "patta gobhi": "cabbage",
    "mooli": "radish",
    "nimbu": "lemon",
    "lemons": "lemon",
    "mirchi": "green chili",
    "hari mirch": "green chili",
    "green chillies": "green chili",
    "green chilies": "green chili",
    "lal mirch": "red chili powder",
    "chat masala": "chaat masala",
    "chunky chat masala": "chaat masala",
    "kela": "banana",
    "bananas": "banana",
    "seb": "apple",
    "apples": "apple",
    "kheera": "cucumber",
    "lauki": "bottle gourd",
    "karela": "bitter gourd",
    "shimla mirch": "capsicum",
    "bell pepper": "capsicum",
    "eggs": "egg",
    "paneer": "paneer",
    "cottage cheese": "paneer",
    "mint chutney": "green chutney",
    "coriander chutney": "green chutney",
}

_IGNORED_TOKENS = {
    "water",
    "water bottle",
    "beverage",
    "soda",
    "soft drink",
    "cola",
    "cold drink",
    "plastic box",
    "steel container",
    "container",
    "box",
    "jar",
    "bottle",
    "bowl",
    "plate",
    "tiffin",
    "utensil",
}


class DetectedPantryItem(BaseModel):
    canonical_name: str = Field(..., max_length=60)
    raw_label: str | None = Field(default=None, max_length=100)
    category: IngredientCategory
    zone: str | None = Field(default=None, max_length=50)
    confidence: Literal["high", "medium"] = "high"
    from_packaging_label: bool = False


class PantryVisionOutput(BaseModel):
    items: list[DetectedPantryItem] = Field(default_factory=list)
    unidentifiable_containers: list[str] = Field(default_factory=list, max_length=10)
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    scene_notes: str | None = None


SYSTEM_PROMPT = (
    "You are an exhaustive Indian kitchen, fridge, and pantry inventory inspector for SeekAyurveda. "
    "You will receive a full overview photo followed by zoomed section crops of the exact same photo. "
    "Inspect EVERY SINGLE ZONE systematically so nothing visible is missed:\n"
    "1. Top shelf, middle shelves, bottom shelves, and EVERY crisper drawer (check both left and right sides, "
    "including items tucked near edges like carrots, cut lemons, and cut vegetables).\n"
    "2. Door racks and front-of-bin items: check BOTH front and back rows of every door bin (butter tubs, cheese boxes, "
    "cream tetra packs, milk cartons, spice cartons, jars, bread, cut lemons).\n"
    "3. PACKAGED BOXES, CARTONS, POUCHES & JARS: Read the EXACT printed words on every box/tub/jar and preserve the "
    "exact spice or dairy type—NEVER substitute a different product name (e.g., 'MDH Chat Masala' MUST be 'chaat masala', "
    "not 'garam masala'; small blue 'Amul Fresh Cream' tetra pack MUST be 'cream', not 'milk'; white Amul butter tub MUST be 'butter'). "
    "Set from_packaging_label=true for packaged/labeled items.\n"
    "4. JARS, BOWLS & TRANSPARENT BOXES: Look inside every glass jar, open bowl, and clear plastic box "
    "(e.g., green mint/coriander chutney in glass jars/bowls, shelled peas, cucumbers, chopped leafy herbs, pickles/chutneys).\n"
    "5. INDIAN FRIDGE ACCURACY: Smooth round red/pink fruits stored in a refrigerator crisper drawer are usually 'apple' "
    "(do not call them 'onion' unless papery dry skins or onion layers are unmistakably visible). "
    "Distinguish small cut wedges of pumpkin/ash gourd next to whole gourds.\n"
    "6. DEDUPLICATION: Because zoomed crops overlap with the overview, list each distinct ingredient ONCE.\n"
    "7. STRICT HONESTY ON OPAQUE CONTAINERS: Never guess what is inside a closed opaque steel dabba, covered pot, "
    "or solid mug. Note them briefly in unidentifiable_containers.\n"
    "8. NAMING: Put a clean lowercase recipe ingredient name in canonical_name (use 'peas' for green peas). "
    "Skip plain water bottles and generic non-cooking soft drinks/sodas—never output vague words like 'beverage'."
)


def _canonicalize_item(raw: str) -> str:
    norm = normalize_pantry_item(raw)
    if not norm:
        return ""
    return _INDIAN_SYNONYMS.get(norm, norm)


async def detect_pantry_ingredients(file: UploadFile) -> DetectIngredientsResponse:
    processed = await process_upload_image(file, include_zoom_crops=True)

    contents: list = [
        "Full overview photo of the fridge/pantry:",
        types.Part.from_bytes(data=processed.webp_bytes, mime_type="image/webp"),
    ]
    for zone_label, crop_bytes in processed.zoom_crops:
        contents.append(f"Zoomed high-detail crop ({zone_label.replace('_', ' ')}):")
        contents.append(types.Part.from_bytes(data=crop_bytes, mime_type="image/webp"))

    contents.append(
        "Scan the overview and every zoomed crop thoroughly. Extract ALL visible produce, dairy, spices, "
        "condiments, items inside transparent boxes, and labeled packaged boxes/jars/bottles."
    )

    extracted, image_url = await asyncio.gather(
        generate_structured(
            contents=contents,
            response_schema=PantryVisionOutput,
            system_instruction=SYSTEM_PROMPT,
        ),
        upload_webp_to_cloudinary(processed.webp_bytes, folder="seekayurveda/pantry"),
    )

    by_canonical: dict[str, DetectedItemDetail] = {}
    for item in extracted.items:
        canon = _canonicalize_item(item.canonical_name)
        if not canon or len(canon) < 2 or canon in _IGNORED_TOKENS:
            continue

        detail = DetectedItemDetail(
            name=canon,
            raw_label=item.raw_label.strip() if item.raw_label else None,
            category=item.category,
            zone=item.zone.strip() if item.zone else None,
            confidence=item.confidence,
            from_packaging_label=item.from_packaging_label,
        )

        existing = by_canonical.get(canon)
        if existing is None or (existing.confidence == "medium" and detail.confidence == "high"):
            by_canonical[canon] = detail

    # High-confidence items first, preserving detection order within each tier
    detailed_items = sorted(
        by_canonical.values(),
        key=lambda d: 0 if d.confidence == "high" else 1,
    )
    detected_ingredients = [d.name for d in detailed_items]

    return DetectIngredientsResponse(
        detected_ingredients=detected_ingredients,
        detailed_items=detailed_items,
        unidentifiable_containers=[c.strip() for c in extracted.unidentifiable_containers if c.strip()],
        image_url=image_url,
        confidence=round(extracted.confidence, 2),
        metadata={
            "sharpness_score": processed.sharpness_score,
            "is_blurry": processed.is_blurry,
            "zoom_crops_used": len(processed.zoom_crops),
            "total_detected": len(detected_ingredients),
            "scene_notes": extracted.scene_notes,
        },
    )