from pydantic import BaseModel, Field
from app.core.ai_client import generate_structured
from app.models.info_hub import EvidenceLevel

RESEARCH_LEVELS = {"human_clinical_trial", "systematic_review", "animal_or_lab_study"}


class ArticleSummaryOutput(BaseModel):
    ai_summary: str = Field(..., min_length=20, max_length=600)
    key_takeaways: list[str] = Field(..., min_length=2, max_length=4)
    evidence_level: EvidenceLevel
    topics: list[str] = Field(..., min_length=1, max_length=5)


SYSTEM_PROMPT = (
    "You are a careful biomedical science and Indian health news editor for SeekAyurveda. "
    "Summarize the provided research abstract, official government press release, or daily health news item "
    "in clear, neutral, reader-friendly English.\n"
    "RULES:\n"
    "1. NEVER invent statistics, dosages, study sizes, or facts not present in the provided text.\n"
    "2. For 'research_paper': NEVER overstate lab or animal findings as proven human cures. "
    "Classify evidence_level as 'human_clinical_trial', 'systematic_review', or 'animal_or_lab_study'.\n"
    "3. For 'govt_news': Summarize the official Ministry of Ayush / Government of India policy, advisory, or initiative. "
    "Set evidence_level strictly to 'official_policy'.\n"
    "4. For 'daily_news': Summarize the headline/excerpt objectively as a brief daily wellness or Ayurveda news update. "
    "Set evidence_level strictly to 'verified_news'.\n"
    "5. Do not copy long verbatim passages from copyrighted sources."
)


async def summarize_article(item: dict) -> ArticleSummaryOutput:
    prompt = (
        f"Article Type: {item['article_type']}\n"
        f"Title: {item['title']}\n"
        f"Source/Journal: {item['journal_or_publisher']}\n"
        f"Publication Types: {', '.join(item.get('pub_types') or [])}\n\n"
        f"Text to summarize:\n{item['abstract_text'][:3500]}"
    )
    result = await generate_structured(
        contents=prompt,
        response_schema=ArticleSummaryOutput,
        system_instruction=SYSTEM_PROMPT,
        temperature=0.1,
    )

    # Deterministic badge enforcement per tab
    article_type = item.get("article_type")
    if article_type == "govt_news":
        result.evidence_level = "official_policy"
    elif article_type == "daily_news":
        result.evidence_level = "verified_news"
    elif article_type == "research_paper" and result.evidence_level not in RESEARCH_LEVELS:
        result.evidence_level = "animal_or_lab_study"

    return result