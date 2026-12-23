# SeekAyurveda

**Ancient Ayurvedic wisdom, engineered for modern wellness.**

SeekAyurveda is a full-stack wellness platform that audits Ayurvedic formulations for ingredient purity, aligns everyday meals with your Prakriti (Dosha) and local weather (Ritucharya), helps locate verified NCISM-registered Vaidyas, and surfaces evidence-badged Ayurvedic research and official policy updates.

- **Production Backend API:** `https://seekayurveda-api.onrender.com`
- **Interactive API Docs (Swagger):** `https://seekayurveda-api.onrender.com/docs`
- **API Contract:** [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md)
- **Repository:** `https://github.com/pankaj-choudhary786/Seek_Ayurveda`

> **Educational Disclaimer:** SeekAyurveda provides educational ingredient auditing, seasonal nutrition references, and published research summaries—not medical diagnoses, prescriptions, or regulatory certifications. Always consult a registered Vaidya for medical decisions.

---

## Core Modules

| Module | Route | Highlights |
| --- | --- | --- |
| **Landing Experience** | `/` | Full-bleed atmospheric hero with Three.js aura particles, smooth bottom surface fade, theme-aware GSAP scroll progress bar, jumbled-width modular bento cards with radial outward hover fill (desktop/tablet) + one-card-at-a-time snap carousel (mobile). |
| **Auth & Prakriti Profile** | `/auth`, `/profile`, `/dosha-quiz` | Split-screen sign-in/sign-up with JWT + Argon2 auth, silent token refresh, optional Google OAuth (`@react-oauth/google`), 10-question Prakriti assessment quiz, and editable Health Profile (allergies, conditions, diet, pregnancy safety mode, location). |
| **Product Safety Scanner** | `/scanner` | Multi-photo label upload (1–3 photos) with Vision OCR, blur/unreadable text warnings, RapidFuzz + Open Beauty Facts + PubChem fallback matching, deterministic 0–100 Safety Score gauge, Dosha insights, non-Ayurvedic analysis blocker, and paginated scan history. |
| **Ayush Pantry** | `/pantry` | Fridge photo detection, live Open-Meteo weather & Ritucharya season guidance, Viruddha Ahara incompatibility alerts, priority-ranked matched recipes (`priority_score`, `dosha_match_score`, `health_score`, missing ingredients), and bookmark toggling. |
| **Vaidya-Locator** | `/vaidyas` | MongoDB `$geoNear` + Nominatim search by GPS, city, or pincode with progressive radius expansion (`15 → 50 → 200 km`), specialization filters, teleconsultation fallback, interactive coordinate map, and clinic self-registration. |
| **Information Hub** | `/info-hub` | 3-tab MongoDB-backed hub covering **Daily Authentic News** (`daily_news`), **Research Papers** (`research_paper` via Europe PMC / OpenAlex), and **PIB / Govt. of India Advisories** (`govt_news`) with evidence badges (`verified_news`, `human_clinical_trial`, `systematic_review`, `animal_or_lab_study`, `official_policy`). |
| **AyurSaathi Assistant** | `/ayursaathi` & `⌘K` Dock | Botpress Webchat integration bridge with dynamic `/api/v1/ayursaathi/context` injection (Dosha, allergies, recent scans) and persistent Q&A bookmarks. |
| **Contact & Support** | `/contact` | Glassmorphic support form with optional screenshot preview and Nodemailer serverless handler (`frontend/api/contact.js`) sending dual branded HTML emails (team notification + user confirmation). |

---

## Tech Stack

### Frontend (`frontend/`)
- **Framework:** React 19 + Vite 8 + React Router
- **Styling:** Tailwind CSS 3 + CSS custom properties (Botanical Mist Light Mode & Deep Forest Dark Mode)
- **Data & Auth:** Unified Axios client (`src/api/client.js`) with `{ success, data, error, meta }` envelope unwrapping, JWT attachment, silent `401` refresh, and `@react-oauth/google`
- **Motion & 3D:** GSAP + `ScrollTrigger` choreography and lightweight Three.js ambient canvases (`HeroAuraCanvas`, `StarFieldCanvas`, `PurityLensCanvas`) respecting `prefers-reduced-motion`
- **Icons & Email:** Lucide React, Nodemailer (`frontend/api/contact.js`)

### Backend (`backend/`)
- **Framework:** FastAPI + Pydantic v2 + Uvicorn
- **Database:** MongoDB Atlas (`users`, `ingredients_kb`, `product_scans`, `recipes`, `pantry_logs`, `vaidyas`, `news_articles`, `ayursaathi_bookmarks`, `api_cache`)
- **Security:** Argon2 password hashing, JWT access/refresh tokens, rate limiting, and `X-Cron-Secret` protection for scheduled syncs
- **External Integrations:** Gemini Vision/AI, Cloudinary, RapidFuzz, Open Beauty Facts, PubChem, Open-Meteo, Nominatim, Europe PMC, OpenAlex, and PIB RSS

---

## Repository Structure

```text
Seek_Ayurveda/
├── .github/workflows/
│   └── daily-news-sync.yml        # Scheduled Info Hub ingestion cron
├── backend/
│   ├── app/
│   │   ├── core/                  # Config, MongoDB, security, rate limit, AI & storage
│   │   ├── models/                # Pydantic schemas (user, scanner, pantry, vaidya, info_hub)
│   │   ├── routers/               # FastAPI v1 routes
│   │   ├── services/              # OCR, scoring, Dosha, recipes, geo, Info Hub pipelines
│   │   ├── utils/                 # Exceptions & text normalization
│   │   └── main.py
│   ├── data/                      # Curated seed datasets (ingredients, recipes, vaidyas, rules)
│   ├── scripts/                   # DB seeding, validation, and OSM Vaidya fetcher
│   ├── tests/                     # Pytest unit tests
│   ├── .env.example
│   ├── render.yaml
│   └── requirements.txt
├── docs/
│   ├── API_CONTRACT.md            # Full v1 API & response envelope specification
│   └── README.md                  # Backend quick reference
├── frontend/
│   ├── api/                       # Vercel serverless Nodemailer contact handler & HTML templates
│   ├── public/                    # Botanical hero & email banner assets
│   ├── src/
│   │   ├── api/                   # Axios client & endpoint bindings
│   │   ├── components/            # Auth, Botpress, Home, Layout, Three.js, and UI primitives
│   │   ├── context/               # AuthContext, ThemeContext, ToastContext
│   │   ├── data/                  # 10-question Prakriti assessment metadata
│   │   ├── pages/                 # All route views
│   │   └── utils/                 # Formatters, safety tones, pagination helpers
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.js
└── .gitignore
```

---

## Local Setup & Execution

### Prerequisites
- **Node.js** 18+ and `npm`
- **Python** 3.11+
- **MongoDB Atlas** connection URI (for running the backend locally)

### 1. Clone the Repository

```bash
git clone https://github.com/pankaj-choudhary786/Seek_Ayurveda.git
cd Seek_Ayurveda
```

### 2. Backend Setup (FastAPI)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Fill in MONGO_URI, JWT_SECRET_KEY, GEMINI_API_KEY, CLOUDINARY_URL, etc.
uvicorn app.main:app --reload --port 8000
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Optional backend tasks:
```bash
# Validate datasets and seed MongoDB
python scripts/validate_data.py
python scripts/seed_db.py

# Run unit tests
pytest
```

### 3. Frontend Setup (React + Vite)

Open a new terminal from the repository root:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
# Edit .env to point VITE_API_BASE_URL to http://127.0.0.1:8000
# or https://seekayurveda-api.onrender.com
npm run dev
```

On macOS / Linux, replace `Copy-Item` with `cp .env.example .env`.

The dev server starts at `http://localhost:5173`.

### 4. Production Build & Preview (Frontend)

```bash
cd frontend
npm run build
npm run preview
```

---

## Environment Variables

### Frontend (`frontend/.env`)

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | FastAPI base URL without trailing slash (`http://localhost:8000` or `https://seekayurveda-api.onrender.com`). |
| `VITE_GOOGLE_CLIENT_ID` | Optional Google OAuth 2.0 Web Client ID for `@react-oauth/google`. |
| `VITE_CONTACT_API_URL` | Contact form endpoint (defaults to `/api/contact` for `frontend/api/contact.js`). |
| `VITE_BOTPRESS_SCRIPT_URL` | Optional Botpress Webchat loader script URL. |
| `VITE_BOTPRESS_CONFIG_URL` | Optional Botpress Webchat config JSON URL. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SUPPORT_RECEIVER_EMAIL`, `APP_PUBLIC_URL` | Server-side Nodemailer SMTP settings (do **not** prefix with `VITE_`). |

### Backend (`backend/.env`)

See [`backend/.env.example`](backend/.env.example) for `MONGO_URI`, `MONGO_DB_NAME`, `JWT_SECRET_KEY`, `CRON_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CLOUDINARY_URL`, and `NOMINATIM_USER_AGENT`.

---

## API Envelope Convention

Every backend endpoint responds with a uniform envelope:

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
```

See [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) for full request/response details across `/api/v1/auth`, `/api/v1/scanner`, `/api/v1/pantry`, `/api/v1/vaidyas`, `/api/v1/info-hub`, and `/api/v1/ayursaathi`.

---

## Security Notes
- Never commit `.env` files, SMTP credentials, JWT secrets, or API keys—all `.env` files are excluded via `.gitignore`.
- The frontend contains **zero hardcoded mock datasets**; all views render live API responses with shimmering skeletons, empty states, and normalized error handling.
