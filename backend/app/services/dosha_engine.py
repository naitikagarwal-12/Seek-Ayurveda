from datetime import datetime, timezone
from app.models.user import DoshaProfile, DoshaQuizAnswer, DoshaScores

LABEL_MAP = {"vata": "Vata", "pitta": "Pitta", "kapha": "Kapha"}


def compute_dosha_profile(answers: list[DoshaQuizAnswer]) -> DoshaProfile:
    totals = {"vata": 0, "pitta": 0, "kapha": 0}
    for ans in answers:
        totals[ans.choice] += ans.weight

    grand_total = sum(totals.values())
    if grand_total == 0:
        raise ValueError("Quiz answers cannot sum to zero.")

    # Normalize into clean integer percentages summing to 100
    vata_pct = round(totals["vata"] * 100 / grand_total)
    pitta_pct = round(totals["pitta"] * 100 / grand_total)
    kapha_pct = max(0, 100 - vata_pct - pitta_pct)

    ranked = sorted(
        [("vata", vata_pct), ("pitta", pitta_pct), ("kapha", kapha_pct)],
        key=lambda item: item[1],
        reverse=True,
    )
    primary_key, primary_val = ranked[0]
    secondary_key, secondary_val = ranked[1]

    # Dual-dosha if secondary is within 15 percentage points of primary and at least 25%
    secondary_label = (
        LABEL_MAP[secondary_key]
        if (primary_val - secondary_val) <= 15 and secondary_val >= 25
        else None
    )

    return DoshaProfile(
        primary=LABEL_MAP[primary_key],
        secondary=secondary_label,
        scores=DoshaScores(vata=vata_pct, pitta=pitta_pct, kapha=kapha_pct),
        assessed_at=datetime.now(timezone.utc),
    )