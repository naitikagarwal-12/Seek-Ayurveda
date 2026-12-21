import asyncio
from datetime import datetime, timezone
import re
from typing import Literal
from urllib.parse import quote
import httpx
from pydantic import BaseModel, Field
from pymongo.asynchronous.database import AsyncDatabase
from app.core.ai_client import generate_structured
from app.core.config import settings
from app.models.scanner import AnalyzedIngredient, RiskLevel
from app.utils.normalizer import extract_lookup_candidates, normalize_ingredient

PUBCHEM_CID_URL = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{name}/cids/JSON"
PUBCHEM_VIEW_URL = "https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/{cid}/JSON"
OBF_SEARCH_URL = "https://world.openbeautyfacts.org/api/v2/search"

_GHS_HCODE_RE = re.compile(r"^(H[234]\d{2})\b")
_SEVERE_CMR_CODES = {"H340", "H350", "H360"}

AI_PENALTY_BY_RISK: dict[str, int] = {
    "safe": 0,
    "caution": 5,
    "harmful": 15,
}


def _collect_strings(obj, out: list[str], limit: int = 350) -> None:
    if len(out) >= limit:
        return
    if isinstance(obj, dict):
        if "String" in obj and isinstance(obj["String"], str):
            out.append(obj["String"])
        for val in obj.values():
            _collect_strings(val, out, limit)
    elif isinstance(obj, list):
        for item in obj:
            _collect_strings(item, out, limit)


async def _lookup_open_beauty_facts(client: httpx.AsyncClient, clean_name: str) -> dict | None:
    slug = clean_name.replace(" ", "-")
    try:
        resp = await client.get(
            OBF_SEARCH_URL,
            params={
                "ingredients_tags": f"en:{slug}",
                "page_size": 1,
                "fields": "ingredients_analysis_tags",
            },
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        if int(data.get("count", 0)) <= 0:
            return None
    except (httpx.HTTPError, ValueError):
        return None

    flagged_terms = ("paraben", "sulfate", "sulphate", "phthalate", "formaldehyde", "triclosan", "phenoxyethanol")
    is_caution = any(term in clean_name for term in flagged_terms)

    return {
        "canonical_name": clean_name,
        "display_name": clean_name.title(),
        "aliases": [],
        "category": "chemical",
        "risk_level": "caution" if is_caution else "safe",
        "score_penalty": 10 if is_caution else 0,
        "reason": (
            "Recognized cosmetic ingredient in Open Beauty Facts; synthetic category commonly monitored for sensitivity."
            if is_caution
            else "Recognized cosmetic ingredient cataloged in Open Beauty Facts with no major hazard flag."
        ),
        "contraindications": [],
        "ayurvedic_properties": None,
        "source": "open_beauty_facts",
        "source_url": f"https://world.openbeautyfacts.org/ingredient/{slug}",
        "verified": True,
        "metadata": {"obf_product_count": int(data.get("count", 0))},
    }


async def _lookup_pubchem(client: httpx.AsyncClient, clean_name: str) -> dict | None:
    try:
        cid_resp = await client.get(PUBCHEM_CID_URL.format(name=quote(clean_name)))
        if cid_resp.status_code != 200:
            return None
        cids = cid_resp.json().get("IdentifierList", {}).get("CID", [])
        if not cids:
            return None
        cid = int(cids[0])

        await asyncio.sleep(0.25)  # Respect PubChem <= 5 req/sec guideline
        view_resp = await client.get(
            PUBCHEM_VIEW_URL.format(cid=cid),
            params={"heading": "Safety and Hazards"},
        )
        strings: list[str] = []
        if view_resp.status_code == 200:
            _collect_strings(view_resp.json(), strings)
    except (httpx.HTTPError, ValueError):
        return None

    health_codes: dict[str, str] = {}
    for raw_s in strings:
        s = raw_s.strip()
        m = _GHS_HCODE_RE.match(s)
        if not m:
            continue
        code = m.group(1)
        if code.startswith("H3") and code not in health_codes:
            health_codes[code] = s

    severe_hits = [health_codes[c] for c in health_codes if c in _SEVERE_CMR_CODES]
    sample_health = list(health_codes.values())[:2]

    if severe_hits:
        risk_level: RiskLevel = "harmful"
        penalty = 25
        reason = f"PubChem GHS lists severe health hazard ({'; '.join(severe_hits[:2])})."
    elif sample_health:
        risk_level = "caution"
        penalty = 8
        reason = (
            f"Pure-compound PubChem GHS notes health caution ({'; '.join(sample_health)}); "
            "actual risk depends on finished formulation concentration."
        )
    else:
        risk_level = "safe"
        penalty = 0
        reason = "Verified in PubChem with no major human-health GHS hazard warning listed."

    return {
        "canonical_name": clean_name,
        "display_name": clean_name.title(),
        "aliases": [],
        "category": "chemical",
        "risk_level": risk_level,
        "score_penalty": penalty,
        "reason": reason[:350],
        "contraindications": [],
        "ayurvedic_properties": None,
        "source": "pubchem_auto",
        "source_url": f"https://pubchem.ncbi.nlm.nih.gov/compound/{cid}",
        "verified": True,
        "metadata": {"pubchem_cid": cid},
    }


async def _cache_to_kb(db: AsyncDatabase, doc: dict) -> None:
    now = datetime.now(timezone.utc)
    record = dict(doc)
    record["schema_version"] = 1
    record["created_at"] = now
    record["updated_at"] = now
    await db.ingredients_kb.update_one(
        {"canonical_name": record["canonical_name"]},
        {"$setOnInsert": record},
        upsert=True,
    )


class AIIngredientEstimate(BaseModel):
    raw_name: str
    display_name: str
    risk_level: Literal["safe", "caution", "harmful"]
    reason: str = Field(..., max_length=240)
    contraindications: list[str] = Field(default_factory=list)


class AIBatchEstimateOutput(BaseModel):
    estimates: list[AIIngredientEstimate]


AI_ESTIMATE_PROMPT = (
    "You are a balanced Ayurvedic & cosmetic ingredient reference assistant evaluating finished consumer products. "
    "For each ingredient not found in our database, classify risk_level realistically as 'safe', 'caution', or 'harmful': "
    "- Mark standard culinary spices, traditional oral/skin/wellness Ayurvedic herbs (e.g., clove/laung, long pepper/pippali, "
    "akarkara, babool, majuphal, vidang, sphatika/alum, meswak/salvadora, bakul, vajradanti), and benign plant bases as 'safe' "
    "when used in normal consumer formulations — do NOT mark ordinary herbs as 'caution' merely for being warming or astringent in high doses. "
    "- Reserve 'caution' for synthetic irritants, sensitizers, or potent herbs with clear consumer-level cautions. "
    "- Reserve 'harmful' strictly for banned chemicals or known toxic/heavy-metal ingredients. "
    "Give one concise factual sentence in reason."
)


async def _batch_ai_estimate(still_unknown: list[str]) -> dict[str, tuple[AnalyzedIngredient, list[str]]]:
    if not still_unknown:
        return {}

    fallback_map: dict[str, tuple[AnalyzedIngredient, list[str]]] = {}
    if settings.GEMINI_API_KEY:
        try:
            res = await generate_structured(
                contents="Classify these ingredients in a finished consumer Ayurvedic product:\n"
                + "\n".join(f"- {name}" for name in still_unknown),
                response_schema=AIBatchEstimateOutput,
                system_instruction=AI_ESTIMATE_PROMPT,
            )
            by_lower = {e.raw_name.strip().lower(): e for e in res.estimates}
            for raw in still_unknown:
                est = by_lower.get(raw.strip().lower())
                if est:
                    fallback_map[raw] = (
                        AnalyzedIngredient(
                            raw_name=raw,
                            matched_canonical=normalize_ingredient(raw) or None,
                            display_name=est.display_name,
                            match_score=0.0,
                            risk_level=est.risk_level,
                            score_penalty=AI_PENALTY_BY_RISK[est.risk_level],
                            reason=f"[AI Estimate] {est.reason}",
                            source="gemini_estimate",
                            source_url=None,
                            verification_tier="ai_estimated",
                        ),
                        est.contraindications,
                    )
        except Exception:
            pass

    for raw in still_unknown:
        if raw not in fallback_map:
            fallback_map[raw] = (
                AnalyzedIngredient(
                    raw_name=raw,
                    matched_canonical=normalize_ingredient(raw) or None,
                    display_name=raw.title(),
                    match_score=0.0,
                    risk_level="caution",
                    score_penalty=3,
                    reason="Not found in verified Ayurvedic, Open Beauty Facts, or PubChem databases.",
                    source=None,
                    source_url=None,
                    verification_tier="ai_estimated",
                ),
                [],
            )
    return fallback_map


async def resolve_unmatched_ingredients(
    db: AsyncDatabase,
    unmatched: list[str],
) -> dict[str, tuple[AnalyzedIngredient, list[str]]]:
    """Tier 2 (Open Beauty Facts -> PubChem across parsed candidates + DB write-back) -> Tier 3 (batched Gemini estimate)."""
    resolved: dict[str, tuple[AnalyzedIngredient, list[str]]] = {}
    still_unknown: list[str] = []

    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}
    async with httpx.AsyncClient(timeout=8.0, headers=headers) as client:
        for raw in unmatched:
            candidates = [c for c in extract_lookup_candidates(raw) if len(c) >= 3][:3]
            if not candidates:
                still_unknown.append(raw)
                continue

            api_doc: dict | None = None
            # Check Open Beauty Facts across all candidates first (handles 'Common (Botanical)')
            for cand in candidates:
                api_doc = await _lookup_open_beauty_facts(client, cand)
                if api_doc is not None:
                    break

            # Fall back to PubChem only if Open Beauty Facts missed all candidates
            if api_doc is None:
                for cand in candidates:
                    api_doc = await _lookup_pubchem(client, cand)
                    if api_doc is not None:
                        break

            if api_doc is not None:
                await _cache_to_kb(db, api_doc)
                resolved[raw] = (
                    AnalyzedIngredient(
                        raw_name=raw,
                        matched_canonical=api_doc["canonical_name"],
                        display_name=api_doc["display_name"],
                        match_score=100.0,
                        risk_level=api_doc["risk_level"],
                        score_penalty=int(api_doc["score_penalty"]),
                        reason=api_doc["reason"],
                        source=api_doc["source"],
                        source_url=api_doc["source_url"],
                        verification_tier="api_fallback",
                    ),
                    list(api_doc.get("contraindications") or []),
                )
            else:
                still_unknown.append(raw)

    ai_estimates = await _batch_ai_estimate(still_unknown)
    resolved.update(ai_estimates)
    return resolved