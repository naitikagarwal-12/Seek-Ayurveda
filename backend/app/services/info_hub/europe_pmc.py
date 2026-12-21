from datetime import datetime, timezone
import httpx

EUROPE_PMC_URL = "https://www.ebi.ac.uk/europepmc/webservices/rest/search"


def _parse_date(raw: str | None) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    for fmt in ("%Y-%m-%d", "%Y-%m", "%Y"):
        try:
            return datetime.strptime(raw[: len(fmt)], fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return datetime.now(timezone.utc)


async def fetch_ayurveda_papers(limit: int = 5) -> list[dict]:
    params = {
        "query": "(TITLE:Ayurveda OR ABSTRACT:Ayurveda) AND HAS_ABSTRACT:Y",
        "resultType": "core",
        "pageSize": min(max(limit, 1), 20),
        "sort": "P_PDATE_D desc",
        "format": "json",
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(EUROPE_PMC_URL, params=params)
        resp.raise_for_status()
        results = resp.json().get("resultList", {}).get("result", [])

    papers: list[dict] = []
    for item in results:
        abstract = (item.get("abstractText") or "").strip()
        title = (item.get("title") or "").strip()
        if not title or not abstract:
            continue

        pmid = item.get("pmid")
        doi = item.get("doi")
        src = item.get("source", "MED")
        epmc_id = item.get("id")

        if pmid:
            external_id = f"pmid:{pmid}"
            source_url = f"https://europepmc.org/article/MED/{pmid}"
        elif doi:
            external_id = f"doi:{doi.lower()}"
            source_url = f"https://doi.org/{doi}"
        else:
            external_id = f"epmc:{src}:{epmc_id}"
            source_url = f"https://europepmc.org/article/{src}/{epmc_id}"

        authors_raw = item.get("authorString") or ""
        authors = [a.strip().rstrip(".") for a in authors_raw.split(",") if a.strip()][:6]

        journal = (
            item.get("journalInfo", {}).get("journal", {}).get("title")
            or item.get("journalTitle")
            or "Peer-Reviewed Biomedical Journal"
        )
        pub_types = item.get("pubTypeList", {}).get("pubType", [])

        papers.append(
            {
                "external_id": external_id,
                "article_type": "research_paper",
                "title": title,
                "abstract_text": abstract,
                "authors": authors,
                "journal_or_publisher": journal,
                "published_at": _parse_date(item.get("firstPublicationDate") or item.get("pubYear")),
                "source_url": source_url,
                "doi": doi,
                "is_open_access": str(item.get("isOpenAccess", "N")).upper() == "Y",
                "pub_types": pub_types,
            }
        )
    return papers