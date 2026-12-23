from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
import html
import re
from urllib.parse import quote_plus
import feedparser
import httpx
from app.core.config import settings

OPENALEX_URL = "https://api.openalex.org/works/https://doi.org/{doi}"
PIB_ENGLISH_RSS_URL = "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1"

THE_HINDU_FEEDS = [
    ("The Hindu — Health", "https://www.thehindu.com/sci-tech/health/feeder/default.rss"),
    ("The Hindu — Fitness", "https://www.thehindu.com/life-and-style/fitness/feeder/default.rss"),
]

GOOGLE_NEWS_RSS_BASE = "https://news.google.com/rss/search?q={query}&hl=en-IN&gl=IN&ceid=IN:en"

# Strict word-boundary regex for authentic Ayurveda & Ayush relevance
AYURVEDA_CORE_RE = re.compile(
    r"\b("
    r"ayurved\w*|ayush|ministry\s+of\s+ayush|national\s+ayush\s+mission|"
    r"panchakarma|vaidya\w*|bams|ccras|ncism|aiia|all\s+india\s+institute\s+of\s+ayurveda|"
    r"national\s+institute\s+of\s+ayurveda|itrai|itra\s+jamnagar|"
    r"rasayana|tridosha|prakriti|dinacharya|ritucharya|viruddha\s+ahara|"
    r"charaka|sushruta|ashtanga\s+hridaya|dravyaguna|kayachikitsa|shalakya|"
    r"ashwagandha|triphala|chyawanprash|giloy|guduchi|brahmi|shatavari|"
    r"guggul\w*|shilajit|haritaki|bibhitaki|amalaki|trikatu|dashamoola|"
    r"kottakkal|arya\s+vaidya|pharmacopoeia\s+commission\s+for\s+indian\s+medicine|"
    r"medicinal\s+plants\s+board|nmpb"
    r")\b",
    re.IGNORECASE,
)

# Reject non-medical noise, stock-ticker promos, astrology, or pure ad/PR copy
NOISE_EXCLUDE_RE = re.compile(
    r"\b("
    r"horoscope|zodiac|astrology|tarot|share\s+price|stock\s+market|ipo|quarterly\s+results|"
    r"q[1-4]\s+fy|dividend|coupon|discount\s+code|sponsored|celebrity\s+gossip|box\s+office"
    r")\b",
    re.IGNORECASE,
)

TRUSTED_NEWS_PUBLISHERS = (
    "the hindu",
    "indian express",
    "times of india",
    "hindustan times",
    "livemint",
    "mint",
    "ndtv",
    "economic times",
    "business standard",
    "deccan herald",
    "india today",
    "news18",
    "firstpost",
    "financial express",
    "down to earth",
    "the print",
    "scroll",
    "the wire",
    "tribune",
    "pti",
    "ani",
    "dd news",
    "pib",
    "reuters",
    "bbc",
    "world health organization",
)

BLOCKED_PR_PUBLISHERS = (
    "pr newswire",
    "globenewswire",
    "business wire",
    "ein presswire",
    "openpr",
    "issuewire",
    "accesswire",
)

BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
}


def is_authentic_ayurveda_text(title: str, summary: str = "") -> bool:
    """Returns True only if the item is explicitly about Ayurveda/Ayush and not promotional/noise."""
    combined = f"{title} {summary}"
    if NOISE_EXCLUDE_RE.search(combined):
        return False
    return bool(AYURVEDA_CORE_RE.search(combined))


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
    cleaned = re.sub(r"<[^>]+>", " ", text or "")
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _parse_rss_date(raw: str | None) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    try:
        dt = parsedate_to_datetime(raw)
        return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return datetime.now(timezone.utc)


def _title_digest(title: str) -> str:
    norm = re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()
    return hashlib.sha1(norm.encode("utf-8")).hexdigest()[:16]


def _split_google_news_title(raw_title: str, source_obj: dict | None) -> tuple[str, str]:
    publisher = ""
    if isinstance(source_obj, dict):
        publisher = (source_obj.get("title") or "").strip()

    title = raw_title.strip()
    if " - " in title:
        head, tail = title.rsplit(" - ", 1)
        if not publisher:
            publisher = tail.strip()
        if publisher and tail.strip().lower() == publisher.lower():
            title = head.strip()
    return title, publisher or "Indian Health News"


def _is_trusted_publisher(publisher: str) -> bool:
    pub_low = publisher.lower()
    if any(bad in pub_low for bad in BLOCKED_PR_PUBLISHERS):
        return False
    return any(good in pub_low for good in TRUSTED_NEWS_PUBLISHERS)


async def _fetch_rss_entries(url: str, timeout: float = 15.0) -> list:
    try:
        async with httpx.AsyncClient(
            timeout=timeout, headers=BROWSER_HEADERS, follow_redirects=True
        ) as client:
            resp = await client.get(url)
            if resp.status_code != 200:
                return []
            feed = feedparser.parse(resp.text)
            return list(feed.entries or [])
    except httpx.HTTPError:
        return []


async def fetch_pib_ayush_news(limit: int = 5) -> list[dict]:
    """
    Fetches official Government of India Ayurveda / Ministry of Ayush press releases ONLY.
    Tier 1: Official PIB English RSS.
    Tier 2 Fallback: Google News India RSS strictly scoped to pib.gov.in / ddnews.gov.in / ayush.gov.in.
    """
    items: list[dict] = []
    seen_ids: set[str] = set()

    # Tier 1: Direct PIB English RSS
    pib_entries = await _fetch_rss_entries(PIB_ENGLISH_RSS_URL, timeout=15.0)
    for entry in pib_entries:
        title = _strip_html(entry.get("title") or "")
        summary = _strip_html(entry.get("summary") or entry.get("description") or "")
        link = (entry.get("link") or "").strip()
        if not title or not link:
            continue
        if not is_authentic_ayurveda_text(title, summary):
            continue

        ext_id = f"pib:{hashlib.sha1(link.encode('utf-8')).hexdigest()[:16]}"
        if ext_id in seen_ids:
            continue
        seen_ids.add(ext_id)

        items.append(
            {
                "external_id": ext_id,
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
            return items

    # Tier 2 Fallback: Official government portals via Google News India RSS (strictly Ayurveda/Ayush)
    if len(items) < limit:
        govt_query = quote_plus(
            '(Ayurveda OR Ayurvedic OR "Ministry of Ayush" OR AYUSH OR CCRAS OR AIIA OR Panchakarma) '
            '(site:pib.gov.in OR site:ddnews.gov.in OR site:ayush.gov.in) when:30d'
        )
        gn_entries = await _fetch_rss_entries(GOOGLE_NEWS_RSS_BASE.format(query=govt_query), timeout=15.0)
        for entry in gn_entries:
            raw_title = _strip_html(entry.get("title") or "")
            link = (entry.get("link") or "").strip()
            if not raw_title or not link:
                continue

            title, publisher = _split_google_news_title(raw_title, entry.get("source"))
            summary = _strip_html(entry.get("summary") or entry.get("description") or "")
            if not is_authentic_ayurveda_text(title, summary):
                continue

            ext_id = f"govt:{_title_digest(title)}"
            if ext_id in seen_ids:
                continue
            seen_ids.add(ext_id)

            items.append(
                {
                    "external_id": ext_id,
                    "article_type": "govt_news",
                    "title": title,
                    "abstract_text": summary if len(summary) > len(title) else title,
                    "authors": [publisher],
                    "journal_or_publisher": f"{publisher} (Govt. of India)",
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


async def fetch_daily_health_news(limit: int = 5) -> list[dict]:
    """
    Fetches daily authentic Indian Ayurveda news ONLY from verified publishers.
    General non-Ayurveda health/fitness articles are strictly filtered out.
    """
    items: list[dict] = []
    seen_ids: set[str] = set()

    queries = [
        '(Ayurveda OR Ayurvedic OR "Ministry of Ayush" OR Panchakarma OR CCRAS OR AIIA) -site:pib.gov.in when:14d',
        '(Ashwagandha OR Triphala OR Giloy OR Brahmi OR "Ayurvedic medicine" OR "Ayurveda research") -site:pib.gov.in when:30d',
    ]

    # Stream A: Verified Indian news outlets via Google News India RSS (strict Ayurveda)
    for raw_query in queries:
        if len(items) >= limit:
            break
        gn_entries = await _fetch_rss_entries(
            GOOGLE_NEWS_RSS_BASE.format(query=quote_plus(raw_query)), timeout=15.0
        )
        for entry in gn_entries:
            raw_title = _strip_html(entry.get("title") or "")
            link = (entry.get("link") or "").strip()
            if not raw_title or not link:
                continue

            title, publisher = _split_google_news_title(raw_title, entry.get("source"))
            if not _is_trusted_publisher(publisher):
                continue

            summary = _strip_html(entry.get("summary") or entry.get("description") or "")
            if not is_authentic_ayurveda_text(title, summary):
                continue

            ext_id = f"news:{_title_digest(title)}"
            if ext_id in seen_ids:
                continue
            seen_ids.add(ext_id)

            items.append(
                {
                    "external_id": ext_id,
                    "article_type": "daily_news",
                    "title": title,
                    "abstract_text": summary if len(summary) > len(title) else title,
                    "authors": [publisher],
                    "journal_or_publisher": publisher,
                    "published_at": _parse_rss_date(entry.get("published")),
                    "source_url": link,
                    "doi": None,
                    "is_open_access": True,
                    "pub_types": ["verified_news"],
                }
            )
            if len(items) >= limit:
                break

    # Stream B: The Hindu Health & Fitness RSS — ONLY if explicitly Ayurveda-related
    for pub_name, feed_url in THE_HINDU_FEEDS:
        if len(items) >= limit:
            break
        entries = await _fetch_rss_entries(feed_url, timeout=15.0)
        for entry in entries:
            title = _strip_html(entry.get("title") or "")
            summary = _strip_html(entry.get("summary") or entry.get("description") or "")
            link = (entry.get("link") or "").strip()
            if not title or not link:
                continue
            if not is_authentic_ayurveda_text(title, summary):
                continue

            ext_id = f"news:{_title_digest(title)}"
            if ext_id in seen_ids:
                continue
            seen_ids.add(ext_id)

            items.append(
                {
                    "external_id": ext_id,
                    "article_type": "daily_news",
                    "title": title,
                    "abstract_text": f"{title}. {summary}".strip(),
                    "authors": [pub_name],
                    "journal_or_publisher": pub_name,
                    "published_at": _parse_rss_date(entry.get("published")),
                    "source_url": link,
                    "doi": None,
                    "is_open_access": True,
                    "pub_types": ["verified_news"],
                }
            )
            if len(items) >= limit:
                break

    return items