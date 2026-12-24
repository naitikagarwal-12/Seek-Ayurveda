from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator
from app.models.common import GeoPoint


class VaidyaAddress(BaseModel):
    line1: str = Field(..., min_length=2, max_length=250)
    city: str = Field(..., min_length=2, max_length=100)
    state: str = Field(..., min_length=2, max_length=100)
    pincode: str | None = Field(default=None, max_length=10)


class VaidyaContact(BaseModel):
    phone: str | None = None
    website: str | None = None
    timings: str | None = None


class VaidyaCard(BaseModel):
    id: str
    external_id: str
    name: str
    facility_type: Literal["practitioner", "clinic", "hospital", "panchakarma_center"]
    qualifications: list[str] = Field(default_factory=list)
    specializations: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)
    address: VaidyaAddress
    location: GeoPoint
    contact: VaidyaContact
    teleconsultation_available: bool = False
    consultation_fee_inr: int | None = None
    verified: bool = True
    distance_km: float | None = None
    source: str
    attribution: str | None = None
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)


class VaidyaSearchResponse(BaseModel):
    items: list[VaidyaCard]
    total: int
    search_center: list[float] | None = None
    applied_radius_km: int | None = None
    radius_expanded: bool = False
    resolved_city: str | None = None
    resolved_state: str | None = None
    fallback_notice: str | None = None
    fallback_mode: Literal[
        "live_city",
        "live_gps",
        "nearby_city",
        "nearby",
        "radius_expanded",
        "teleconsultation",
        "directory",
    ] = "live_city"


class VaidyaRegisterRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=150)
    facility_type: Literal["practitioner", "clinic", "hospital", "panchakarma_center"] = "practitioner"
    qualifications: list[str] = Field(default_factory=lambda: ["BAMS"])
    registration_number: str = Field(..., min_length=3, max_length=80)
    specializations: list[str] = Field(..., min_length=1, max_length=10)
    languages: list[str] = Field(default_factory=lambda: ["Hindi", "English"])
    address: VaidyaAddress
    longitude: float = Field(..., ge=68.0, le=98.0)
    latitude: float = Field(..., ge=6.0, le=38.0)
    contact: VaidyaContact = Field(default_factory=VaidyaContact)
    teleconsultation_available: bool = False
    consultation_fee_inr: int | None = Field(default=None, ge=0, le=20000)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("specializations")
    @classmethod
    def clean_specs(cls, v: list[str]) -> list[str]:
        return [s.strip() for s in v if s.strip()]


class VaidyaRegisterResponse(BaseModel):
    id: str
    external_id: str
    verified: bool
    message: str
    created_at: datetime