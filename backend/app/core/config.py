from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "SeekAyurveda API"
    ENVIRONMENT: str = "development"
    FRONTEND_URL: str = "http://localhost:5173"
    GOOGLE_CLIENT_ID: str = ""
    
    MONGO_URI: str
    MONGO_DB_NAME: str = "seekayurveda"

    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    CRON_SECRET: str = "dev-cron-secret"

    # Google OAuth 2.0 Web Client ID (must match frontend VITE_GOOGLE_CLIENT_ID)
    GOOGLE_CLIENT_ID: str = ""

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    CLOUDINARY_URL: str = ""

    NOMINATIM_USER_AGENT: str = "SeekAyurveda/1.0 (contact@seekayurveda.local)"

    # Optional Redis cache (falls back gracefully to MongoDB api_cache if unset/unreachable)
    REDIS_URL: str | None = None
    ADMIN_OVERVIEW_CACHE_TTL: int = 90

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        origins = [url.strip().rstrip("/") for url in self.FRONTEND_URL.split(",") if url.strip()]
        if self.ENVIRONMENT == "development":
            for local in (
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:4173",
                "http://127.0.0.1:4173",
            ):
                if local not in origins:
                    origins.append(local)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()