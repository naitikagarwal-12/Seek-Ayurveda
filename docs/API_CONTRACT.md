# SeekAyurveda Backend API Contract (v1)

- **Base URL (Production):** `https://seekayurveda-api.onrender.com`
- **Base URL (Local):** `http://127.0.0.1:8000`
- **Swagger Interactive Docs:** `/docs`

## Global Response Envelope
Every endpoint returns this exact structure:
```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {
    "timestamp": "2026-12-19T12:00:00+00:00",
    "source_tier": "db_verified"
  }
}
Errors always return "success": false, "data": null, and "error": { "code": "...", "message": "...", "details": null }.

Authentication Header
Send JWT on protected (and optional-auth) routes:
Authorization: Bearer <access_token>

Endpoints Summary
System
GET /health — Public. Fire silently on React app load to wake the Render free-tier server.

Auth & User Profile (/api/v1/auth)
POST /api/v1/auth/register — Body: { email, password, full_name } → returns tokens + user.

POST /api/v1/auth/login — Body: { email, password } → returns tokens + user.

POST /api/v1/auth/refresh — Body: { refresh_token } → returns new access + refresh tokens.

GET /api/v1/auth/me — [JWT] Returns full user profile (dosha_profile, health_profile, default_location, metadata).

PATCH /api/v1/auth/profile — [JWT] Updates full_name, health_profile, default_location, or metadata.

POST /api/v1/auth/dosha-quiz — [JWT] Body: { answers: [{ question_id, choice: "vata"|"pitta"|"kapha" }] } → deterministic Prakriti score saved to user.

Product Safety Scanner (/api/v1/scanner)
POST /api/v1/scanner/extract — [Optional JWT] multipart/form-data (files: 1–3 images) → { product_name, brand_name, is_ayurvedic, product_category, non_ayurvedic_reason, raw_ingredients, ocr_confidence, blur_warning, unreadable_text_detected, image_urls }.

POST /api/v1/scanner/analyze — [Optional JWT] Body: { product_name, brand_name, is_ayurvedic, product_category, non_ayurvedic_reason, ingredients, image_urls, ocr_confidence, blur_warning, metadata } →

If Ayurvedic: returns deterministic 0–100 safety_score, safety_grade, analyzed_ingredients, dosha_used, dosha_insights, and personal_alerts.

If Non-Ayurvedic: returns analysis_blocked: true, safety_score: null, safety_grade: null, analyzed_ingredients: [], raw_extracted_ingredients, and block_message (UI should display the extracted ingredients + notice and hide the score gauge).

GET /api/v1/scanner/history?page=1&limit=10 — [JWT] Paginated past scored Ayurvedic scans for the logged-in user.

Ayush Pantry (/api/v1/pantry)
POST /api/v1/pantry/detect — [Optional JWT] multipart/form-data (file: 1 fridge photo) → { detected_ingredients, detailed_items, unidentifiable_containers, image_url, confidence }.

POST /api/v1/pantry/recipes — [Optional JWT] Body: { ingredients, lat, lng, city, dosha, meal_type, max_recipes=5, save_log, metadata } → live weather snapshot, ritucharya_tag, viruddha_warnings, total_recipes, and priority-ranked matched_recipes (priority_rank, priority_score, health_score, dosha_match_score, weather_ritucharya_score, matched_ingredients, missing_ingredients, missing_count, ranking_reason).

GET /api/v1/pantry/bookmarks?page=1&limit=10 — [JWT] Saved pantry logs/recipes.

PATCH /api/v1/pantry/bookmarks/{log_id} — [JWT] Toggle is_bookmarked.

Vaidya-Locator (/api/v1/vaidyas)
GET /api/v1/vaidyas/nearby?lat=&lng=&city=&pincode=&specialization=&radius_km=15&teleconsult_only=false&page=1&limit=20 — Public. Uses progressive radius (15 -> 50 -> 200 km) and teleconsult fallback.

GET /api/v1/vaidyas/specializations — Public. Distinct specializations with clinic counts.

POST /api/v1/vaidyas/register — [JWT] Self-register practitioner/clinic (verified: false pending review).

Information Hub (/api/v1/info-hub)
GET /api/v1/info-hub/articles?article_type=&topic=&evidence_level=&q=&page=1&limit=12 — Public. Powers the 3-tab News Hub directly from MongoDB:

article_type tabs: daily_news (Daily Authentic News), research_paper (Journals & Research), govt_news (PIB / Govt. of India Advisories). Omit to fetch all combined.

evidence_level badges: verified_news, human_clinical_trial, systematic_review, animal_or_lab_study, official_policy.

Each item returns { id, external_id, article_type, title, authors, journal_or_publisher, published_at, source_url, doi, ai_summary, key_takeaways, evidence_level, topics, is_open_access, metadata }.

POST /api/v1/info-hub/sync?max_papers=5&max_news=5&max_pib=5 — [X-Cron-Secret header] Daily GitHub Actions cron sync returning { papers_fetched, daily_news_fetched, pib_items_fetched, newly_inserted, skipped_existing, errors, synced_at }.

AyurSaathi Botpress Bridge (/api/v1/ayursaathi)
GET /api/v1/ayursaathi/context — [JWT] Compact user Dosha, allergies, conditions, and last 3 scans to pass into Botpress webchat userData.

POST /api/v1/ayursaathi/bookmarks — [JWT] Save a Botpress Q&A card.

GET /api/v1/ayursaathi/bookmarks — [JWT] List saved bookmarks.