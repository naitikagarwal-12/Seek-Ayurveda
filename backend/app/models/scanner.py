from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field

RiskLevel = Literal["safe", "caution", "harmful", "medical_supervision_required"]
VerificationTier = Literal["db_verified", "api_fallback", "ai_estimated"]
SafetyGrade = Literal["safe", "moderate", "caution", "high_risk"]


class ExtractIngredientsResponse(BaseModel):
    product_name: str | None = None
    brand_name: str | None = None
    raw_ingredients: list[str] = Field(default_factory=list)
    ocr_confidence: float = Field(..., ge=0.0, le=1.0)
    blur_warning: bool = False
    unreadable_text_detected: bool = False
    image_urls: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class AnalyzeIngredientsRequest(BaseModel):
    product_name: str = Field(default="Unnamed Ayurvedic Product", max_length=200)
    brand_name: str | None = Field(default=None, max_length=150)
    ingredients: list[str] = Field(..., min_length=1, max_length=100)
    image_urls: list[str] = Field(default_factory=list)
    ocr_confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    blur_warning: bool = False
    metadata: dict[str, Any] = Field(default_factory=dict)


class AnalyzedIngredient(BaseModel):
    raw_name: str
    matched_canonical: str | None = None
    display_name: str | None = None
    match_score: float = Field(default=0.0, ge=0.0, le=100.0)
    risk_level: RiskLevel
    score_penalty: int = Field(..., ge=0, le=50)
    reason: str
    source: str | None = None
    source_url: str | None = None
    verification_tier: VerificationTier


class SafetyReportResponse(BaseModel):
    scan_id: str | None = None
    product_name: str
    brand_name: str | None = None
    image_urls: list[str] = Field(default_factory=list)
    ocr_confidence: float
    blur_warning: bool
    raw_extracted_ingredients: list[str]
    analyzed_ingredients: list[AnalyzedIngredient]
    safety_score: int = Field(..., ge=0, le=100)
    safety_grade: SafetyGrade
    personal_alerts: list[str] = Field(default_factory=list)
    disclaimer: str = "Educational ingredient analysis only; not a medical or regulatory certification."
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime