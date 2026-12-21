import re
import unicodedata

_DOSAGE_RE = re.compile(
    r"\b\d+(?:\.\d+)?\s*(?:%|mg|g|gm|gms|ml|mcg|iu|w/w|w/v|v/v|ppm)\b",
    flags=re.IGNORECASE,
)
_NOISE_PHRASES_RE = re.compile(
    r"\b(?:q\.?\s*s\.?|approx\.?|extract|ext\.?|powder|churna|oil|taila\s+base|base|excipients?)\b",
    flags=re.IGNORECASE,
)
_PAREN_RE = re.compile(r"\(([^)]+)\)")
_NON_ALNUM_RE = re.compile(r"[^a-z0-9\s\-]")
_SPACE_RE = re.compile(r"\s+")


def normalize_ingredient(raw: str) -> str:
    text = unicodedata.normalize("NFKD", raw or "").encode("ascii", "ignore").decode("ascii")
    text = text.lower()
    text = _DOSAGE_RE.sub(" ", text)
    text = re.sub(r"\bq\.?\s*s\.?\b", " ", text)
    text = _NON_ALNUM_RE.sub(" ", text)
    text = _SPACE_RE.sub(" ", text).strip(" -")
    return text


def extract_lookup_candidates(raw: str) -> list[str]:
    """Produces deduplicated normalized candidates from raw label entries (handles parenthetical synonyms)."""
    if not raw or not raw.strip():
        return []

    raw_clean = raw.strip()
    paren_parts = _PAREN_RE.findall(raw_clean)
    without_parens = _PAREN_RE.sub(" ", raw_clean)

    candidates: list[str] = []
    for chunk in [without_parens, *paren_parts, raw_clean]:
        norm = normalize_ingredient(chunk)
        if norm and norm not in candidates:
            candidates.append(norm)
        stripped = _SPACE_RE.sub(" ", _NOISE_PHRASES_RE.sub(" ", norm)).strip(" -")
        if stripped and len(stripped) >= 3 and stripped not in candidates:
            candidates.append(stripped)

    return candidates


def normalize_pantry_item(raw: str) -> str:
    text = unicodedata.normalize("NFKD", raw or "").encode("ascii", "ignore").decode("ascii")
    text = _NON_ALNUM_RE.sub(" ", text.lower())
    return _SPACE_RE.sub(" ", text).strip(" -")