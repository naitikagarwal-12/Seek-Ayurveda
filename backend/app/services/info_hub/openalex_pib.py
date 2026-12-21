from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
import re
import feedparser
import httpx
from app.core.config import settings

OPENALEX_URL = "https://api.openalex.org/works/https://doi.org/{doi}"
PIB_RSS_URL = "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3"
AYUSH_KEYWORDS = (
    "ayush",
    "ayurveda",
    "ayurvedic",
    "panchakarma",
    "medicinal plant",
    "herbal",
    "siddha",
    "unani",
    "ncism",
    "all india institute of ayurveda",
)


async def enrich_with_openalex(doi: str | None) -> dict:
    """Returns optional citation metadata from OpenAlex (CC0). Fails silently on error."""
    if not doi:
        return {}
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}
    try:
        async with httpx.AsyncClient(timeout=10.0, headers=headers) as client:
            resp = await client.get(OPENALEX_URL.format(doi=doi))
            if resp.status_code != 200:
                return {}
            data = resp.json()
            return {
                "openalex_id": data.get("id"),
                "cited_by_count": data.get("cited_by_count", 0),
                "open_access_status": data.get("open_access", {}).get("oa_status"),
            }
    except (httpx.HTTPError, ValueError):
        return {}


def _strip_html(text: str) -> str:
    return re.sub(r"<[^>]+>", " ", text or "").strip()


def _parse_rss_date(raw: str | None) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    try:
        dt = parsedate_to_datetime(raw)
        return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return datetime.now(timezone.utc)


async def fetch_pib_ayush_news(limit: int = 5) -> list[dict]:
    """Fetches official PIB Government of India press releases filtered for Ayush/Ayurveda."""
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}
    try:
        async with httpx.AsyncClient(timeout=15.0, headers=headers, follow_redirects=True) as client:
            resp = await client.get(PIB_RSS_URL)
            if resp.status_code != 200:
                return []
            feed = feedparser.parse(resp.text)
    except httpx.HTTPError:
        return []

    items: list[dict] = []
    for entry in feed.entries:
        title = (entry.get("title") or "").strip()
        summary = _strip_html(entry.get("summary") or entry.get("description") or "")
        link = (entry.get("link") or "").strip()
        if not title or not link:
            continue

        haystack = f"{title} {summary}".lower()
        if not any(kw in haystack for kw in AYUSH_KEYWORDS):
            continue

        digest = hashlib.sha1(link.encode("utf-8")).hexdigest()[:16]
        items.append(
            {
                "external_id": f"pib:{digest}",
                "article_type": "govt_news",
                "title": title,
                "abstract_text": summary or title,
                "authors": ["Press Information Bureau, Govt. of India"],
                "journal_or_publisher": "PIB / Ministry of Ayush",
                "published_at": _parse_rss_date(entry.get("published")),
                "source_url": link,
                "doi": None,
                "is_open_access": True,
                "pub_types": ["official_policy"],
            }
        )
        if len(items) >= limit:
            break
    return items