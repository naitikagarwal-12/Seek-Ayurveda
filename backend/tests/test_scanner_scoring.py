from app.models.scanner import AnalyzeIngredientsRequest, AnalyzedIngredient
from app.routers.scanner import _detect_non_ayurvedic_payload
from app.services.scanner.matcher_service import _build_kb_index, _match_single
from app.services.scanner.scoring_engine import compute_safety_score_and_alerts, grade_from_score
from app.utils.normalizer import extract_lookup_candidates, normalize_ingredient


def test_normalizer_handles_parentheses_and_dosages():
    assert normalize_ingredient("  Til Taila, q.s. ") == "til taila"
    candidates = extract_lookup_candidates("Haridra (Curcuma longa)")
    assert "haridra" in candidates
    assert "curcuma longa" in candidates


def test_matcher_whole_word_and_fuzzy_behavior():
    docs = [
        {"canonical_name": "sodium lauryl sulfate", "aliases": ["sls"], "risk_level": "caution", "score_penalty": 14, "reason": "Surfactant"},
        {"canonical_name": "aconitum ferox", "aliases": ["vatsanabha"], "risk_level": "medical_supervision_required", "score_penalty": 45, "reason": "Schedule E(1)"},
    ]
    lookup, keys_by_len = _build_kb_index(docs)

    hit_uk = _match_single("Sodium Lauryl Sulphate", lookup, keys_by_len)
    assert hit_uk is not None
    assert hit_uk[0]["canonical_name"] == "sodium lauryl sulfate"
    assert hit_uk[1] >= 88.0

    # Short alias 'sls' must NOT substring-match inside unrelated words
    assert _match_single("Basil Seed Extract", lookup, keys_by_len) is None
    hit_exact = _match_single("SLS", lookup, keys_by_len)
    assert hit_exact is not None and hit_exact[1] == 100.0


def test_schedule_e1_enforces_hard_ceiling_only_when_db_verified():
    items = [
        AnalyzedIngredient(
            raw_name="Vatsanabha 2%",
            matched_canonical="aconitum ferox",
            display_name="Vatsanabha",
            match_score=100.0,
            risk_level="medical_supervision_required",
            score_penalty=45,
            reason="Schedule E(1) substance.",
            verification_tier="db_verified",
        ),
        AnalyzedIngredient(
            raw_name="Methylparaben",
            matched_canonical="methylparaben",
            display_name="Methylparaben",
            match_score=100.0,
            risk_level="caution",
            score_penalty=12,
            reason="Preservative.",
            verification_tier="db_verified",
        ),
    ]
    score, grade, alerts, _, _ = compute_safety_score_and_alerts(items, {})
    assert score == 43
    assert grade == "caution"
    assert any("Schedule E(1)" in a for a in alerts)


def test_ai_estimated_penalties_are_capped_at_15():
    items = [
        AnalyzedIngredient(
            raw_name=f"Unknown Herb {i}",
            matched_canonical=f"unknown herb {i}",
            display_name=f"Unknown Herb {i}",
            match_score=0.0,
            risk_level="caution",
            score_penalty=10,
            reason="[AI Estimate] Test",
            verification_tier="ai_estimated",
        )
        for i in range(6)
    ]
    score, grade, _, _, _ = compute_safety_score_and_alerts(items, {})
    assert score == 85
    assert grade == "safe"


def test_dosha_insights_and_personal_health_alerts():
    items = [
        AnalyzedIngredient(
            raw_name="Haridra",
            matched_canonical="curcuma longa",
            display_name="Haridra / Turmeric",
            match_score=100.0,
            risk_level="safe",
            score_penalty=0,
            reason="Safe herb.",
            verification_tier="db_verified",
        ),
        AnalyzedIngredient(
            raw_name="Til Taila",
            matched_canonical="sesamum indicum",
            display_name="Sesame Oil",
            match_score=100.0,
            risk_level="safe",
            score_penalty=0,
            reason="Base oil.",
            verification_tier="db_verified",
        ),
    ]
    contras = {"Haridra": ["pregnancy"], "Til Taila": ["sesame"]}
    ayur_props = {"Haridra": {"dosha_effect": "Tridoshaghna; balances Kapha and Pitta"}}
    health = {"is_pregnant": True, "allergies": ["sesame"], "conditions": []}
    dosha = {"primary": "Vata"}

    score, grade, alerts, dosha_used, insights = compute_safety_score_and_alerts(
        analyzed_items=items,
        contraindications_map=contras,
        health_profile=health,
        dosha_profile=dosha,
        ayurvedic_props_map=ayur_props,
    )
    assert score == 100 and grade == grade_from_score(100)
    assert dosha_used == "Vata"
    assert len(insights) == 1 and "Vata-friendly" in insights[0]
    assert any("Pregnancy alert" in a for a in alerts)
    assert any("Allergy alert" in a for a in alerts)


def test_non_ayurvedic_blocker_catches_homoeopathic_and_allopathic():
    homoeo = AnalyzeIngredientsRequest(
        product_name="Glow Care",
        brand_name="LORD'S",
        ingredients=["Berb. Aqui", "Hydrastis", "Ledum Pal"],
    )
    blocked, cat, _ = _detect_non_ayurvedic_payload(homoeo, homoeo.ingredients)
    assert blocked is True and cat == "homoeopathic"

    allo = AnalyzeIngredientsRequest(
        product_name="Pain Relief Tab",
        ingredients=["Paracetamol", "Caffeine"],
    )
    blocked2, cat2, _ = _detect_non_ayurvedic_payload(allo, allo.ingredients)
    assert blocked2 is True and cat2 == "allopathic"

    ayur = AnalyzeIngredientsRequest(
        product_name="Dant Kanti",
        ingredients=["Neem", "Haldi", "Laung"],
    )
    blocked3, cat3, _ = _detect_non_ayurvedic_payload(ayur, ayur.ingredients)
    assert blocked3 is False and cat3 == "ayurvedic"