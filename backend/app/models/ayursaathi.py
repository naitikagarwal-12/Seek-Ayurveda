from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field


class RecentScanSummary(BaseModel):
    scan_id: str
    product_name: str
    brand_name: str | None = None
    safety_score: int | None = None
    safety_grade: str | None = None
    created_at: datetime


class AyurSaathiContextResponse(BaseModel):
    user_id: str
    full_name: str
    dosha_profile: dict[str, Any] | None = None
    health_profile: dict[str, Any] = Field(default_factory=dict)
    default_location: dict[str, Any] | None = None
    recent_scans: list[RecentScanSummary] = Field(default_factory=list)
    schema_version: int = 1


class BookmarkCreateRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)
    answer: str = Field(..., min_length=2, max_length=4000)
    topic: str | None = Field(default=None, max_length=100)
    source_citations: list[str] = Field(default_factory=list, max_length=10)
    metadata: dict[str, Any] = Field(default_factory=dict)


class AyurSaathiBookmarkResponse(BaseModel):
    id: str
    question: str
    answer: str
    topic: str | None = None
    source_citations: list[str] = Field(default_factory=list)
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime