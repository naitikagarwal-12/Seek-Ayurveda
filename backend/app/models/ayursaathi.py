from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field


class RecentScanBrief(BaseModel):
    product_name: str
    safety_score: int
    safety_grade: str
    created_at: datetime


class BotpressContextResponse(BaseModel):
    user_id: str
    full_name: str
    primary_dosha: str | None = None
    secondary_dosha: str | None = None
    allergies: list[str] = Field(default_factory=list)
    conditions: list[str] = Field(default_factory=list)
    dietary_preference: str = "vegetarian"
    is_pregnant: bool = False
    recent_scans: list[RecentScanBrief] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class BookmarkCreateRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=500)
    bot_answer: str = Field(..., min_length=3, max_length=4000)
    cited_texts: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class BookmarkResponse(BaseModel):
    id: str
    question: str
    bot_answer: str
    cited_texts: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime