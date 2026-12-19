
from datetime import datetime, timezone
from typing import Any, Generic, Literal, TypeVar
from pydantic import BaseModel, Field, field_validator

T = TypeVar("T")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class MetaInfo(BaseModel):
    timestamp: datetime = Field(default_factory=utc_now)
    source_tier: str | None = None
    extra: dict[str, Any] = Field(default_factory=dict)


class APIResponse(BaseModel, Generic[T]):
    success: bool = True
    data: T | None = None
    error: dict[str, Any] | None = None
    meta: MetaInfo = Field(default_factory=MetaInfo)


class PaginatedData(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    limit: int
    has_next: bool


class GeoPoint(BaseModel):
    type: Literal["Point"] = "Point"
    coordinates: list[float] = Field(
        ...,
        min_length=2,
        max_length=2,
        description="Strict GeoJSON order: [longitude, latitude]",
    )

    @field_validator("coordinates")
    @classmethod
    def validate_lng_lat(cls, v: list[float]) -> list[float]:
        lng, lat = v
        if not (-180.0 <= lng <= 180.0 and -90.0 <= lat <= 90.0):
            raise ValueError("Invalid coordinates; expected [longitude, latitude].")
        return [round(float(lng), 6), round(float(lat), 6)]


class ExtensibleDocument(BaseModel):
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)