from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field

RitucharyaSeason = Literal["Grishma", "Varsha", "Sharad", "Hemanta", "Shishira", "Vasanta"]
ViruddhaSeverity = Literal["high", "moderate"]
IngredientCategory = Literal[
    "vegetable",
    "fruit",
    "leafy_herb",
    "dairy",
    "spice_condiment",
    "grain_lentil",
    "protein",
    "packaged_box",
    "beverage_other",
]


class DetectedItemDetail(BaseModel):
    name: str
    raw_label: str | None = None
    category: IngredientCategory = "vegetable"
    zone: str | None = None
    confidence: Literal["high", "medium"] = "high"
    from_packaging_label: bool = False


class DetectIngredientsResponse(BaseModel):
    detected_ingredients: list[str] = Field(default_factory=list)
    detailed_items: list[DetectedItemDetail] = Field(default_factory=list)
    unidentifiable_containers: list[str] = Field(default_factory=list)
    image_url: str | None = None
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    metadata: dict[str, Any] = Field(default_factory=dict)


class WeatherSnapshot(BaseModel):
    temperature_c: float
    humidity_pct: float | None = None
    weather_code: int | None = None
    condition: str
    city: str | None = None
    lat: float
    lng: float
    cached: bool = False


class ViruddhaWarning(BaseModel):
    pair: list[str]
    severity: ViruddhaSeverity
    reason: str
    suggestion: str


class MatchedRecipe(BaseModel):
    id: str | None = None
    priority_rank: int = Field(default=1, ge=1)
    priority_score: float = Field(default=0.0, ge=0.0, le=100.0)
    health_score: int = Field(default=80, ge=0, le=100)
    dosha_match_score: int = Field(default=75, ge=0, le=100)
    weather_ritucharya_score: int = Field(default=75, ge=0, le=100)
    title: str
    description: str = ""
    meal_type: list[str] = Field(default_factory=list)
    dosha_tags: list[str] = Field(default_factory=list)
    ritucharya_tags: list[str] = Field(default_factory=list)
    matched_ingredients: list[str] = Field(default_factory=list)
    missing_ingredients: list[str] = Field(default_factory=list)
    missing_count: int = Field(default=0, ge=0)
    match_percentage: float = Field(default=0.0, ge=0.0, le=100.0)
    prep_time_mins: int | None = None
    steps: list[str] = Field(default_factory=list)
    ayurvedic_benefits: str | None = None
    viruddha_safe: bool = True
    ranking_reason: str | None = None
    source: Literal["db_verified", "ai_generated"] = "db_verified"


class PantryRecipeRequest(BaseModel):
    ingredients: list[str] = Field(..., min_length=1, max_length=60)
    lat: float | None = Field(default=None, ge=6.0, le=38.0)
    lng: float | None = Field(default=None, ge=68.0, le=98.0)
    city: str | None = Field(default=None, max_length=100)
    dosha: str | None = Field(default=None, max_length=30)
    meal_type: str | None = Field(default=None, max_length=40)
    max_recipes: int = Field(default=5, ge=1, le=8)
    save_log: bool = True
    metadata: dict[str, Any] = Field(default_factory=dict)


class PantryRecipeResponse(BaseModel):
    log_id: str | None = None
    normalized_ingredients: list[str] = Field(default_factory=list)
    dosha_used: str | None = None
    weather: WeatherSnapshot | None = None
    ritucharya_tag: RitucharyaSeason
    ritucharya_advice: str
    viruddha_warnings: list[ViruddhaWarning] = Field(default_factory=list)
    total_recipes: int = 0
    matched_recipes: list[MatchedRecipe] = Field(default_factory=list)
    ai_generated_recipe: MatchedRecipe | None = None
    is_bookmarked: bool = False
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class PantryBookmarkItem(BaseModel):
    log_id: str
    ingredients: list[str] = Field(default_factory=list)
    dosha_used: str | None = None
    ritucharya_tag: str
    top_recipe_title: str | None = None
    matched_recipes: list[MatchedRecipe] = Field(default_factory=list)
    ai_generated_recipe: MatchedRecipe | None = None
    is_bookmarked: bool = True
    created_at: datetime


class BookmarkToggleRequest(BaseModel):
    is_bookmarked: bool | None = None


class BookmarkToggleResponse(BaseModel):
    log_id: str
    is_bookmarked: bool
    updated_at: datetime


class SaveRecipeBookmarkRequest(BaseModel):
    recipe_key: str | None = Field(default=None, max_length=150)
    title: str = Field(..., min_length=2, max_length=200)
    description: str = ""
    ayurvedic_benefits: str | None = None
    meal_type: list[str] = Field(default_factory=list)
    dosha_tags: list[str] = Field(default_factory=list)
    ritucharya_tags: list[str] = Field(default_factory=list)
    matched_ingredients: list[str] = Field(default_factory=list)
    missing_ingredients: list[str] = Field(default_factory=list)
    prep_time_mins: int | None = None
    steps: list[str] = Field(default_factory=list)
    source: Literal["db_verified", "ai_generated"] = "db_verified"
    dosha_used: str | None = None
    ritucharya_tag: str | None = None


class SavedRecipeBookmark(BaseModel):
    id: str
    recipe_key: str
    title: str
    description: str = ""
    ayurvedic_benefits: str | None = None
    meal_type: list[str] = Field(default_factory=list)
    dosha_tags: list[str] = Field(default_factory=list)
    ritucharya_tags: list[str] = Field(default_factory=list)
    matched_ingredients: list[str] = Field(default_factory=list)
    missing_ingredients: list[str] = Field(default_factory=list)
    prep_time_mins: int | None = None
    steps: list[str] = Field(default_factory=list)
    source: Literal["db_verified", "ai_generated"] = "db_verified"
    dosha_used: str | None = None
    ritucharya_tag: str | None = None
    created_at: datetime


class DeleteRecipeBookmarkResponse(BaseModel):
    id: str
    deleted: bool = True