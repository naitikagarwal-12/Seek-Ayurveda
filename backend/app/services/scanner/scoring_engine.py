import re
from app.models.scanner import AnalyzedIngredient, SafetyGrade
from app.utils.normalizer import normalize_ingredient

_AGGRAVATE_TOKENS = ("aggravate", "increase", "elevate", "provoke")
_BALANCE_TOKENS = ("pacif", "balanc", "cool", "reduc", "calm", "sooth", "tridosha")


def grade_from_score(score: int) -> SafetyGrade:
    if score >= 80:
        return "safe"
    if score >= 50:
        return "moderate"
    if score >= 25:
        return "caution"
    return "high_risk"


def _evaluate_dosha_insights(
    analyzed_items: list[AnalyzedIngredient],
    ayurvedic_props_map: dict[str, dict | None],
    dosha_profile: dict | None,
) -> tuple[str | None, list[str]]:
    primary = (dosha_profile or {}).get("primary")
    if not primary:
        return None, []

    dosha_lower = primary.lower()
    insights: list[str] = []

    for item in analyzed_items:
        props = ayurvedic_props_map.get(item.raw_name)
        if not props:
            continue
        effect = (props.get("dosha_effect") or "").strip()
        if not effect:
            continue

        label = item.display_name or item.raw_name
        for clause in effect.split(";"):
            clause_clean = clause.strip()
            clause_low = clause_clean.lower()
            mentions_dosha = (
                dosha_lower in clause_low
                or "tridosha" in clause_low
                or "all three doshas" in clause_low
            )
            if not mentions_dosha:
                continue

            if any(tok in clause_low for tok in _AGGRAVATE_TOKENS):
                insights.append(f"{primary} caution: {label} — {clause_clean}.")
            elif any(tok in clause_low for tok in _BALANCE_TOKENS):
                insights.append(f"{primary}-friendly: {label} — {clause_clean}.")

    return primary, list(dict.fromkeys(insights))


def compute_safety_score_and_alerts(
    analyzed_items: list[AnalyzedIngredient],
    contraindications_map: dict[str, list[str]],
    health_profile: dict | None = None,
    dosha_profile: dict | None = None,
    ayurvedic_props_map: dict[str, dict | None] | None = None,
) -> tuple[int, SafetyGrade, list[str], str | None, list[str]]:
    seen_keys: set[str] = set()
    verified_penalty = 0
    ai_estimate_penalty = 0
    has_schedule_e1 = False
    alerts: list[str] = []

    is_pregnant = bool((health_profile or {}).get("is_pregnant", False))
    allergies = [normalize_ingredient(a) for a in (health_profile or {}).get("allergies", []) if a]
    conditions = [normalize_ingredient(c) for c in (health_profile or {}).get("conditions", []) if c]

    for item in analyzed_items:
        dedupe_key = item.matched_canonical or normalize_ingredient(item.raw_name)
        if dedupe_key not in seen_keys:
            seen_keys.add(dedupe_key)
            if item.verification_tier == "ai_estimated":
                ai_estimate_penalty += int(item.score_penalty)
            else:
                verified_penalty += int(item.score_penalty)

        if item.risk_level == "medical_supervision_required" and item.verification_tier == "db_verified":
            has_schedule_e1 = True
            alerts.append(
                f"Medical supervision required: '{item.display_name or item.raw_name}' is a regulated Schedule E(1) substance."
            )

        contras = [c.lower() for c in contraindications_map.get(item.raw_name, [])]

        if is_pregnant and "pregnancy" in contras:
            alerts.append(
                f"Pregnancy alert: '{item.display_name or item.raw_name}' is contraindicated during pregnancy."
            )

        haystack = " ".join(
            [
                normalize_ingredient(item.raw_name),
                normalize_ingredient(item.display_name or ""),
                normalize_ingredient(item.matched_canonical or ""),
                " ".join(contras),
            ]
        )
        for allergy in allergies:
            if len(allergy) >= 3 and re.search(rf"\b{re.escape(allergy)}\b", haystack):
                alerts.append(f"Allergy alert: '{item.raw_name}' may conflict with your '{allergy}' allergy.")

        for cond in conditions:
            cond_token = cond.replace(" ", "_")
            if cond in contras or cond_token in contras:
                alerts.append(
                    f"Health profile alert: '{item.display_name or item.raw_name}' has a caution for '{cond}'."
                )

    total_penalty = verified_penalty + min(ai_estimate_penalty, 15)
    score = max(0, min(100, 100 - total_penalty))
    if has_schedule_e1:
        score = min(score, 45)

    dosha_used, dosha_insights = _evaluate_dosha_insights(
        analyzed_items=analyzed_items,
        ayurvedic_props_map=ayurvedic_props_map or {},
        dosha_profile=dosha_profile,
    )

    unique_alerts = list(dict.fromkeys(alerts))
    return score, grade_from_score(score), unique_alerts, dosha_used, dosha_insights