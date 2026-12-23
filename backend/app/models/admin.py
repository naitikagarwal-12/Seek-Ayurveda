from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class DoshaDistribution(BaseModel):
    Vata: int = 0
    Pitta: int = 0
    Kapha: int = 0
    Unassessed: int = 0


class SafetyGradeDistribution(BaseModel):
    safe: int = 0
    moderate: int = 0
    caution: int = 0
    high_risk: int = 0


class AdminOverviewResponse(BaseModel):
    total_users: int = 0
    new_users_7d: int = 0
    new_users_30d: int = 0
    dosha_distribution: DoshaDistribution = Field(default_factory=DoshaDistribution)
    total_scans: int = 0
    blocked_scans: int = 0
    avg_safety_score: float | None = None
    safety_grade_distribution: SafetyGradeDistribution = Field(default_factory=SafetyGradeDistribution)
    total_saved_pantry_meals: int = 0
    verified_vaidyas: int = 0
    pending_vaidyas: int = 0
    total_ingredients: int = 0
    unverified_ingredients: int = 0
    total_articles: int = 0
    last_info_hub_sync: datetime | None = None
    api_cache_entries: int = 0
    cache_backend: str = "mongodb_fallback"
    cached_hit: bool = False
    generated_at: datetime


class AdminVaidyaItem(BaseModel):
    id: str
    external_id: str | None = None
    name: str
    facility_type: str = "clinic"
    qualifications: list[str] = Field(default_factory=list)
    registration_number: str | None = None
    specializations: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)
    address: dict[str, Any] = Field(default_factory=dict)
    location: dict[str, Any] = Field(default_factory=dict)
    contact: dict[str, Any] = Field(default_factory=dict)
    teleconsultation_available: bool = False
    consultation_fee_inr: int | None = None
    verified: bool = False
    source: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class VaidyaVerifyRequest(BaseModel):
    verified: bool
    note: str | None = Field(default=None, max_length=400)


class AdminIngredientItem(BaseModel):
    id: str
    canonical_name: str
    display_name: str | None = None
    risk_level: str = "caution"
    score_penalty: int = 0
    source: str = "manual"
    verified: bool = False
    reason: str | None = None
    updated_at: datetime | None = None


class IngredientModerationRequest(BaseModel):
    verified: bool | None = None
    risk_level: Literal["safe", "caution", "harmful", "medical_supervision_required"] | None = None
    score_penalty: int | None = Field(default=None, ge=0, le=50)
    reason: str | None = Field(default=None, max_length=500)


class AdminUserItem(BaseModel):
    id: str
    email: str
    full_name: str
    role: Literal["user", "vaidya", "admin"] = "user"
    dosha_primary: str | None = None
    dosha_secondary: str | None = None
    auth_provider: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class UserRoleUpdateRequest(BaseModel):
    role: Literal["user", "vaidya", "admin"]


class InfoHubStatusResponse(BaseModel):
    total_articles: int = 0
    daily_news_count: int = 0
    research_paper_count: int = 0
    govt_news_count: int = 0
    last_article_created_at: datetime | None = None
    last_published_at: datetime | None = None
    redis_status: str = "fallback_mongodb"
    mongodb_status: str = "connected"


class AdminScanSummary(BaseModel):
    scan_id: str
    product_name: str
    brand_name: str | None = None
    product_category: str = "ayurvedic"
    is_ayurvedic: bool = True
    analysis_blocked: bool = False
    safety_score: int | None = None
    safety_grade: str | None = None
    ocr_confidence: float | None = None
    blur_warning: bool = False
    created_at: datetime | None = None


class AdminScansMonitorResponse(BaseModel):
    total_scans: int = 0
    high_risk_count: int = 0
    caution_count: int = 0
    blur_warning_count: int = 0
    blur_warning_rate_pct: float = 0.0
    recent: list[AdminScanSummary] = Field(default_factory=list)
