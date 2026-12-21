from pydantic import BaseModel, Field
from app.core.ai_client import generate_structured
from app.models.info_hub import EvidenceLevel


class ArticleSummaryOutput(BaseModel):
    ai_summary: str = Field(..., min_length=20, max_length=600)
    key_takeaways: list[str] = Field(..., min_length=2, max_length=4)
    evidence_level: EvidenceLevel
    topics: list[str] = Field(..., min_length=1, max_length=5)


SYSTEM_PROMPT = (
    "You are a careful biomedical science communicator for SeekAyurveda. "
    "Summarize the provided research abstract or official government press release in clear, neutral English. "
    "NEVER overstate lab or animal findings as proven human cures. "
    "Classify evidence_level strictly as one of: "
    "'human_clinical_trial', 'systematic_review', 'animal_or_lab_study', or 'official_policy'. "
    "Do not copy long verbatim passages from copyrighted abstracts."
)


async def summarize_article(item: dict) -> ArticleSummaryOutput:
    prompt = (
        f"Article Type: {item['article_type']}\n"
        f"Title: {item['title']}\n"
        f"Source/Journal: {item['journal_or_publisher']}\n"
        f"Publication Types: {', '.join(item.get('pub_types') or [])}\n\n"
        f"Text to summarize:\n{item['abstract_text'][:3500]}"
    )
    return await generate_structured(
        contents=prompt,
        response_schema=ArticleSummaryOutput,
        system_instruction=SYSTEM_PROMPT,
        temperature=0.1,
    )