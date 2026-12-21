import asyncio
from fastapi import UploadFile
from google.genai import types
from pydantic import BaseModel, Field
from app.core.ai_client import generate_structured
from app.core.storage import process_upload_image, upload_webp_to_cloudinary
from app.models.scanner import ExtractIngredientsResponse, ProductCategory


class LabelExtractionOutput(BaseModel):
    product_name: str | None = None
    brand_name: str | None = None
    is_ayurvedic: bool = True
    product_category: ProductCategory = "ayurvedic"
    non_ayurvedic_reason: str | None = None
    raw_ingredients: list[str] = Field(default_factory=list)
    ocr_confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    unreadable_text_detected: bool = False


SYSTEM_PROMPT = (
    "You are a precise OCR extractor and classifier for product labels in India. "
    "Read all provided label photos and extract product_name, brand_name, and every visible ingredient "
    "as clean individual strings. "
    "CRITICAL FORMATTING RULE: If the label prints a Hindi/Sanskrit common name alongside its botanical/Latin name "
    "(e.g., 'Akarkara - Anacyclus pyrethrum', 'Laung (Syzygium aromaticum)', 'Arakh (Salvadora persica)'), "
    "KEEP THEM TOGETHER as a SINGLE entry formatted as 'Common Name (Botanical Name)' — NEVER split them into two separate list items. "
    "Strip trailing dosages like '100 mg', '2% v/w', or 'q.s.'. Do NOT invent ingredients not visible on the label. "
    "Classify product_category strictly as one of: "
    "'ayurvedic' (labeled Ayurvedic Medicine / Ayurvedic Proprietary Medicine / AYUSH licensed / classical Ayurvedic formulation), "
    "'homoeopathic' (labeled Homoeopathic Medicine, mother tincture Ø, potencies like 3X/6C, brands like Lord's/SBL/Schwabe), "
    "'allopathic' (Rx / Schedule H / synthetic pharmaceutical drugs), "
    "'cosmetic_non_ayurvedic' (conventional synthetic cosmetic with no Ayurvedic formulation claim), or 'food_or_other'. "
    "Set is_ayurvedic=true ONLY when product_category is 'ayurvedic'; otherwise set is_ayurvedic=false and explain briefly "
    "in non_ayurvedic_reason why it is not an Ayurvedic product. "
    "Still extract raw_ingredients even when is_ayurvedic is false. "
    "Set unreadable_text_detected=true if any part of the ingredient panel is blurry, cropped, or obscured."
)


async def extract_ingredients_from_images(files: list[UploadFile]) -> ExtractIngredientsResponse:
    processed = [await process_upload_image(f) for f in files]

    contents: list = [
        types.Part.from_bytes(data=item.webp_bytes, mime_type="image/webp")
        for item in processed
    ]
    contents.append(
        "Extract product name, brand name, product category (Ayurvedic vs non-Ayurvedic), "
        "and the full visible ingredient list from these label photo(s)."
    )

    upload_tasks = [upload_webp_to_cloudinary(item.webp_bytes, folder="seekayurveda/scans") for item in processed]
    extracted, uploaded_urls = await asyncio.gather(
        generate_structured(
            contents=contents,
            response_schema=LabelExtractionOutput,
            system_instruction=SYSTEM_PROMPT,
        ),
        asyncio.gather(*upload_tasks),
    )

    seen: set[str] = set()
    clean_ingredients: list[str] = []
    for item in extracted.raw_ingredients:
        cleaned = item.strip().strip(",;.")
        key = cleaned.lower()
        if cleaned and key not in seen:
            seen.add(key)
            clean_ingredients.append(cleaned)

    is_ayurvedic = extracted.is_ayurvedic and extracted.product_category == "ayurvedic"
    non_ayurvedic_reason = (
        None
        if is_ayurvedic
        else (
            extracted.non_ayurvedic_reason
            or f"Detected as '{extracted.product_category.replace('_', ' ')}' rather than an Ayurvedic product."
        )
    )

    blur_warning = any(p.is_blurry for p in processed) or extracted.unreadable_text_detected
    image_urls = [url for url in uploaded_urls if url]

    return ExtractIngredientsResponse(
        product_name=extracted.product_name,
        brand_name=extracted.brand_name,
        is_ayurvedic=is_ayurvedic,
        product_category=extracted.product_category,
        non_ayurvedic_reason=non_ayurvedic_reason,
        raw_ingredients=clean_ingredients,
        ocr_confidence=round(extracted.ocr_confidence, 2),
        blur_warning=blur_warning,
        unreadable_text_detected=extracted.unreadable_text_detected,
        image_urls=image_urls,
        metadata={
            "sharpness_scores": [p.sharpness_score for p in processed],
            "image_count": len(processed),
        },
    )