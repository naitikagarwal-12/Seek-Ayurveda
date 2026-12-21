import re
from pymongo.asynchronous.database import AsyncDatabase
from rapidfuzz import fuzz, process
from app.models.scanner import AnalyzedIngredient
from app.utils.normalizer import extract_lookup_candidates, normalize_ingredient

FUZZY_THRESHOLD = 88.0


def _build_kb_index(docs: list[dict]) -> tuple[dict[str, dict], list[str]]:
    lookup: dict[str, dict] = {}
    for doc in docs:
        canonical = normalize_ingredient(doc.get("canonical_name", ""))
        if canonical:
            lookup[canonical] = doc
        for alias in doc.get("aliases") or []:
            norm_alias = normalize_ingredient(alias)
            if norm_alias and norm_alias not in lookup:
                lookup[norm_alias] = doc
    keys_by_len = sorted(lookup.keys(), key=len, reverse=True)
    return lookup, keys_by_len


def _match_single(
    raw_name: str,
    lookup: dict[str, dict],
    keys_by_len: list[str],
) -> tuple[dict, float] | None:
    candidates = extract_lookup_candidates(raw_name)
    if not candidates:
        return None

    for cand in candidates:
        if cand in lookup:
            return lookup[cand], 100.0

    for cand in candidates:
        if " " not in cand:
            continue
        for key in keys_by_len:
            if len(key) < 4:
                continue
            if re.search(rf"\b{re.escape(key)}\b", cand):
                return lookup[key], 96.0

    long_keys = [k for k in keys_by_len if len(k) >= 4]
    if not long_keys:
        return None

    best_doc: dict | None = None
    best_score = 0.0
    for cand in candidates:
        if len(cand) < 4:
            continue
        match = process.extractOne(cand, long_keys, scorer=fuzz.token_sort_ratio, score_cutoff=FUZZY_THRESHOLD)
        if match and match[1] > best_score:
            best_score = float(match[1])
            best_doc = lookup[match[0]]

    if best_doc is not None:
        return best_doc, round(best_score, 1)
    return None


async def match_ingredients_in_db(
    db: AsyncDatabase,
    raw_ingredients: list[str],
) -> tuple[dict[str, tuple[AnalyzedIngredient, list[str], dict | None, str]], list[str]]:
    """Returns ({raw_name: (AnalyzedIngredient, contraindications, ayurvedic_properties, category)}, unmatched_list)."""
    docs = await db.ingredients_kb.find(
        {},
        {
            "canonical_name": 1,
            "display_name": 1,
            "aliases": 1,
            "category": 1,
            "risk_level": 1,
            "score_penalty": 1,
            "reason": 1,
            "contraindications": 1,
            "ayurvedic_properties": 1,
            "source": 1,
            "source_url": 1,
        },
    ).to_list(length=5000)

    lookup, keys_by_len = _build_kb_index(docs)
    matched: dict[str, tuple[AnalyzedIngredient, list[str], dict | None, str]] = {}
    unmatched: list[str] = []

    for raw in raw_ingredients:
        hit = _match_single(raw, lookup, keys_by_len)
        if hit is None:
            unmatched.append(raw)
            continue

        doc, score = hit
        analyzed = AnalyzedIngredient(
            raw_name=raw,
            matched_canonical=doc["canonical_name"],
            display_name=doc.get("display_name") or doc["canonical_name"].title(),
            match_score=score,
            risk_level=doc["risk_level"],
            score_penalty=int(doc["score_penalty"]),
            reason=doc["reason"],
            source=doc.get("source"),
            source_url=doc.get("source_url"),
            verification_tier="db_verified",
        )
        matched[raw] = (
            analyzed,
            list(doc.get("contraindications") or []),
            doc.get("ayurvedic_properties"),
            str(doc.get("category") or "chemical"),
        )

    return matched, unmatched