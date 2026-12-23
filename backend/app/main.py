from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.cache import redis_cache
from app.core.config import settings
from app.core.database import db_manager
from app.core.rate_limit import limiter
from app.routers import admin, auth, auth_google, ayursaathi, health, info_hub, pantry, scanner, vaidyas
from app.utils.exceptions import register_exception_handlers


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db_manager.connect()
    await redis_cache.connect()
    try:
        yield
    finally:
        await redis_cache.close()
        await db_manager.close()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    lifespan=lifespan,
)

app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(auth_google.router)
app.include_router(vaidyas.router)
app.include_router(info_hub.router)
app.include_router(scanner.router)
app.include_router(pantry.router)
app.include_router(ayursaathi.router)
app.include_router(admin.router)

@app.get("/", tags=["System"])
async def root():
    return {
        "success": True,
        "data": {"service": settings.APP_NAME, "docs": "/docs"},
        "error": None,
    }


@app.head("/", include_in_schema=False)
async def root_head():
    return None