from datetime import datetime, timezone
import re
import secrets
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from pymongo.asynchronous.database import AsyncDatabase
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.common import APIResponse, MetaInfo, PaginatedData
from app.models.info_hub import ArticleType, EvidenceLevel, ResearchArticleCard, SyncResultResponse
from app.services.info_hub.europe_pmc import fetch_ayurveda_papers
from app.services.info_hub.openalex_pib import (
    enrich_with_openalex,
    fetch_daily_health_news,
    fetch_pib_ayush_news,
)
from app.services.info_hub.summarizer import summarize_article

router = APIRouter(prefix="/api/v1/info-hub", tags=["Information Hub"])


def serialize_article(doc: dict) -> ResearchArticleCard:
    return ResearchArticleCard(
        id=str(doc["_id"]),
        external_id=doc["external_id"],
        article_type=doc["article_type"],
        title=doc["title"],
        authors=doc.get("authors") or [],
        journal_or_publisher=doc.get("journal_or_publisher", ""),
        published_at=doc["published_at"],
        source_url=doc["source_url"],
        doi=doc.get("doi"),
        ai_summary=doc["ai_summary"],
        key_takeaways=doc.get("key_takeaways") or [],
        evidence_level=doc["evidence_level"],
        topics=doc.get("topics") or [],
        is_open_access=bool(doc.get("is_open_access", True)),
        schema_version=doc.get("schema_version", 1),
        metadata=doc.get("metadata") or {},
    )


@router.get("/articles", response_model=APIResponse[PaginatedData[ResearchArticleCard]])
@limiter.limit("60/minute")
async def list_articles(
    request: Request,
    article_type: ArticleType | None = Query(default=None),
    topic: str | None = Query(default=None, max_length=80),
    evidence_level: EvidenceLevel | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=12, ge=1, le=50),
    db: AsyncDatabase = Depends(get_db),
):
    query: dict = {}
    if article_type:
        query["article_type"] = article_type
    if evidence_level:
        query["evidence_level"] = evidence_level
    if topic and topic.strip():
        query["topics"] = {"$regex": re.escape(topic.strip()), "$options": "i"}
    if q and q.strip():
        pattern = re.escape(q.strip())
        query["$or"] = [
            {"title": {"$regex": pattern, "$options": "i"}},
            {"ai_summary": {"$regex": pattern, "$options": "i"}},
            {"topics": {"$regex": pattern, "$options": "i"}},
        ]

    skip = (page - 1) * limit
    total = await db.news_articles.count_documents(query)
    docs = (
        await db.news_articles.find(query)
        .sort("published_at", -1)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )
    return APIResponse(
        data=PaginatedData(
            items=[serialize_article(d) for d in docs],
            total=total,
            page=page,
            limit=limit,
            has_next=(skip + len(docs)) < total,
        ),
        meta=MetaInfo(source_tier="db_verified"),
    )


@router.post("/sync", response_model=APIResponse[SyncResultResponse])
async def sync_info_hub(
    x_cron_secret: str | None = Header(default=None, alias="X-Cron-Secret"),
    max_papers: int = Query(default=5, ge=0, le=10),
    max_news: int = Query(default=5, ge=0, le=10),
    max_pib: int = Query(default=5, ge=0, le=10),
    db: AsyncDatabase = Depends(get_db),
):
    if not x_cron_secret or not secrets.compare_digest(x_cron_secret, settings.CRON_SECRET):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or missing X-Cron-Secret header.",
        )

    errors: list[str] = []
    papers: list[dict] = []
    daily_news: list[dict] = []
    pib_items: list[dict] = []

    if max_papers > 0:
        try:
            papers = await fetch_ayurveda_papers(limit=max_papers)
        except Exception as exc:
            errors.append(f"Europe PMC fetch failed: {type(exc).__name__}")

    if max_news > 0:
        try:
            daily_news = await fetch_daily_health_news(limit=max_news)
        except Exception as exc:
            errors.append(f"Daily news fetch failed: {type(exc).__name__}")

    if max_pib > 0:
        try:
            pib_items = await fetch_pib_ayush_news(limit=max_pib)
        except Exception as exc:
            errors.append(f"Govt/PIB fetch failed: {type(exc).__name__}")

    candidates = papers + daily_news + pib_items
    existing_ids = set()
    if candidates:
        ext_ids = [c["external_id"] for c in candidates]
        existing_docs = await db.news_articles.find(
            {"external_id": {"$in": ext_ids}},
            {"external_id": 1},
        ).to_list(length=len(ext_ids))
        existing_ids = {d["external_id"] for d in existing_docs}

    newly_inserted = 0
    skipped_existing = 0
    now = datetime.now(timezone.utc)

    for item in candidates:
        if item["external_id"] in existing_ids:
            skipped_existing += 1
            continue

        try:
            summary = await summarize_article(item)
        except Exception as exc:
            errors.append(f"Summarize failed for {item['external_id']}: {type(exc).__name__}")
            continue

        metadata: dict = {}
        if item["article_type"] == "research_paper" and item.get("doi"):
            oa = await enrich_with_openalex(item["doi"])
            if oa:
                metadata.update(oa)

        doc = {
            "external_id": item["external_id"],
            "article_type": item["article_type"],
            "title": item["title"],
            "authors": item["authors"],
            "journal_or_publisher": item["journal_or_publisher"],
            "published_at": item["published_at"],
            "source_url": item["source_url"],
            "doi": item.get("doi"),
            "ai_summary": summary.ai_summary,
            "key_takeaways": summary.key_takeaways,
            "evidence_level": summary.evidence_level,
            "topics": summary.topics,
            "is_open_access": item["is_open_access"],
            "schema_version": 1,
            "metadata": metadata,
            "created_at": now,
            "updated_at": now,
        }
        await db.news_articles.update_one(
            {"external_id": doc["external_id"]},
            {"$setOnInsert": doc},
            upsert=True,
        )
        newly_inserted += 1

    return APIResponse(
        data=SyncResultResponse(
            papers_fetched=len(papers),
            daily_news_fetched=len(daily_news),
            pib_items_fetched=len(pib_items),
            newly_inserted=newly_inserted,
            skipped_existing=skipped_existing,
            errors=errors,
            synced_at=now,
        ),
        meta=MetaInfo(source_tier="api_plus_ai_summarized"),
    )