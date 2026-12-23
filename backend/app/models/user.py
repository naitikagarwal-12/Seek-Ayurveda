from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, EmailStr, Field

DoshaType = Literal["Vata", "Pitta", "Kapha"]


class DoshaScores(BaseModel):
    vata: int = Field(..., ge=0, le=100)
    pitta: int = Field(..., ge=0, le=100)
    kapha: int = Field(..., ge=0, le=100)


class DoshaProfile(BaseModel):
    primary: DoshaType | None = None
    secondary: DoshaType | None = None
    scores: DoshaScores | None = None
    assessed_at: datetime | None = None


class HealthProfile(BaseModel):
    allergies: list[str] = Field(default_factory=list)
    dietary_preference: Literal["vegetarian", "vegan", "eggetarian", "non_veg"] = "vegetarian"
    conditions: list[str] = Field(default_factory=list)
    is_pregnant: bool = False


class DefaultLocation(BaseModel):
    city: str | None = None
    state: str | None = None
    coordinates: list[float] | None = Field(
        default=None,
        min_length=2,
        max_length=2,
        description="[longitude, latitude]",
    )


class UserRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=100)
    metadata: dict[str, Any] = Field(default_factory=dict)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class UserProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    health_profile: HealthProfile | None = None
    default_location: DefaultLocation | None = None
    metadata: dict[str, Any] | None = None


class DoshaQuizAnswer(BaseModel):
    question_id: str = Field(..., min_length=1, max_length=50)
    choice: Literal["vata", "pitta", "kapha"]
    weight: int = Field(default=1, ge=1, le=3)


class DoshaQuizRequest(BaseModel):
    answers: list[DoshaQuizAnswer] = Field(..., min_length=5, max_length=30)


class UserPublic(BaseModel):
    id: str
    email: EmailStr
    full_name: str
    role: Literal["user", "vaidya", "admin"] = "user"
    dosha_profile: DoshaProfile = Field(default_factory=DoshaProfile)
    health_profile: HealthProfile = Field(default_factory=HealthProfile)
    default_location: DefaultLocation | None = None
    schema_version: int = 1
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime

class GoogleAuthRequest(BaseModel):
    credential: str | None = Field(default=None, min_length=20)
    id_token: str | None = Field(default=None, min_length=20)
    token: str | None = Field(default=None, min_length=20)
    metadata: dict[str, Any] = Field(default_factory=dict)

    def resolve_token(self) -> str | None:
        return self.credential or self.id_token or self.token


class AuthTokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserPublic