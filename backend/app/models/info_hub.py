from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field

ArticleType = Literal["research_paper", "govt_news"]
EvidenceLevel = Literal[
    "human_clinical_trial",
    "systematic_review",
    "animal_or_lab_study",
    "official_policy",
]


class ResearchArticleCard(BaseModel):
    id: str
    external_id: str
    article_type: ArticleType
    title: str
    authors: list[str] = Field(default_factory=list)
    journal_or_publisher: str
    published_at: datetime
    source_url: str
    doi: str | None = None
    ai_summary: str
    key_takeaways: list[str] = Field(default_factory=list)
    evidence_level: EvidenceLevel
    topics: list[str] = Field(default_factory=list)
    is_open_access: bool = True
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)


class SyncResultResponse(BaseModel):
    papers_fetched: int
    pib_items_fetched: int
    newly_inserted: int
    skipped_existing: int
    errors: list[str] = Field(default_factory=list)
    synced_at: datetime