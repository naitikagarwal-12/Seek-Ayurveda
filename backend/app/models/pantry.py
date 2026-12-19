from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field
from app.models.user import DoshaType


class FridgeDetectResponse(BaseModel):
    detected_ingredients: list[str] = Field(default_factory=list)
    image_url: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class WeatherSnapshot(BaseModel):
    city: str | None = None
    temperature_c: float | None = None
    humidity_pct: float | None = None
    is_raining: bool = False
    ritucharya_tag: str = "mild"
    guidance: str = ""
    source: str = "open_meteo"


class IngredientQuantity(BaseModel):
    item: str
    quantity: str


class RecipeCard(BaseModel):
    slug: str | None = None
    title: str
    meal_type: list[str] = Field(default_factory=list)
    prep_minutes: int = 10
    cook_minutes: int = 15
    dietary_tags: list[str] = Field(default_factory=list)
    dosha_suitability: list[str] = Field(default_factory=list)
    core_ingredients: list[str] = Field(default_factory=list)
    matched_ingredients: list[str] = Field(default_factory=list)
    missing_ingredients: list[str] = Field(default_factory=list)
    match_pct: float = Field(default=0.0, ge=0.0, le=100.0)
    ingredient_quantities: list[IngredientQuantity] = Field(default_factory=list)
    steps: list[str] = Field(default_factory=list)
    ayurvedic_benefits: str = ""
    source: Literal["seekayurveda_curated", "ai_generated"] = "seekayurveda_curated"
    metadata: dict[str, Any] = Field(default_factory=dict)


class ViruddhaWarning(BaseModel):
    rule_id: str
    conflicting_items: list[str]
    severity: Literal["medium", "high"]
    reason: str


class PantryRecipeRequest(BaseModel):
    ingredients: list[str] = Field(..., min_length=1, max_length=50)
    lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    lng: float | None = Field(default=None, ge=-180.0, le=180.0)
    city: str | None = None
    dosha: DoshaType | None = None
    meal_type: Literal["breakfast", "lunch", "dinner", "snack"] | None = None
    image_url: str | None = None
    save_log: bool = True
    metadata: dict[str, Any] = Field(default_factory=dict)


class PantryRecipeResponse(BaseModel):
    log_id: str | None = None
    dosha_used: str
    weather_snapshot: WeatherSnapshot
    viruddha_warnings: list[ViruddhaWarning] = Field(default_factory=list)
    matched_recipes: list[RecipeCard] = Field(default_factory=list)
    ai_generated_recipe: RecipeCard | None = None
    is_bookmarked: bool = False
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime