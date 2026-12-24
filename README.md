# SeekAyurveda

**Ancient Ayurvedic wisdom, engineered for modern wellness.**

SeekAyurveda is a full-stack wellness platform that audits Ayurvedic formulations for ingredient purity, aligns everyday meals with your Prakriti (Dosha) and local weather (Ritucharya), locates verified NCISM-registered Vaidyas with real-time GPS tracking, surfaces evidence-badged Ayurvedic research and official policy updates, and provides a role-protected Admin Panel for moderation and system health.

- **Production Backend API:** `https://seekayurveda-api.onrender.com`
- **Interactive API Docs (Swagger):** `https://seekayurveda-api.onrender.com/docs`
- **API Contract:** [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md)
- **Repository:** `https://github.com/pankaj-choudhary786/Seek_Ayurveda`

> **Educational Disclaimer:** SeekAyurveda provides educational ingredient auditing, seasonal nutrition references, and published research summaries—not medical diagnoses, prescriptions, or regulatory certifications. Always consult a registered Vaidya for medical decisions.

---

## Core Modules

| Module | Route | Highlights |
| --- | --- | --- |
| **Landing Experience** | `/` | Full-bleed atmospheric hero with Three.js aura particles, self-hosted Borel cursive wordmark, smooth bottom surface fade, theme-aware GSAP scroll progress bar, jumbled-width modular bento cards with radial outward hover fill (desktop/tablet) + one-card-at-a-time snap carousel (mobile), and responsive slide-over sidebar navigation. |
| **Auth & Prakriti Profile** | `/auth`, `/profile`, `/dosha-quiz` | Split-screen sign-in/sign-up with JWT + Argon2 auth, regex password validation checklist, silent token refresh, Google OAuth (`@react-oauth/google` → `/api/v1/auth/google`), 10-question Prakriti assessment quiz, and editable Health Profile. |
| **Product Safety Scanner** | `/scanner` | Multi-photo label upload (1–3 photos) with Vision OCR, blur warnings, RapidFuzz + Open Beauty Facts + PubChem fallback matching, deterministic 0–100 Safety Score gauge, Dosha insights, non-Ayurvedic analysis blocker, and paginated scan history. |
| **Ayush Pantry** | `/pantry` | Fridge photo detection, live Open-Meteo weather & Ritucharya season guidance, Viruddha Ahara incompatibility alerts, priority-ranked matched recipes (`priority_score`, `dosha_match_score`, `health_score`, missing ingredients), and bookmark toggling. |
| **Vaidya-Locator** | `/vaidyas` | MongoDB `$geoNear` + Nominatim + live Overpass OSM search by GPS, city, or pincode with India bounds validation, progressive radius expansion (`15 → 50 → 200 km`), specialization filters, teleconsultation fallback, **hybrid live map** (Google Maps JS SDK with optional key, or free **Leaflet + OpenStreetMap** multi-pin map with live GPS marker when unset), turn-by-turn **Google Maps Directions**, and clinic self-registration. |
| **Information Hub** | `/info-hub` | 3-tab MongoDB-backed hub covering **Daily Authentic News** (`daily_news`), **Research Papers** (`research_paper` via Europe PMC / OpenAlex), and **PIB / Govt. of India Advisories** (`govt_news`) with evidence badges (`verified_news`, `human_clinical_trial`, `systematic_review`, `animal_or_lab_study`, `official_policy`). |
| **AyurSaathi Assistant** | `/ayursaathi` & FAB | Botpress Webchat integration bridge with dynamic `/api/v1/ayursaathi/context` injection (Dosha, allergies, recent scans) and persistent Q&A bookmarks. |
| **Contact & Support Mail** | `/contact` | Glassmorphic support form with optional attachment preview and unified, responsive, dark-mode-ready Nodemailer serverless functions (`frontend/api/contact.js` and `frontend/api/reply.js`) using an integrated overlaid botanical banner (zero banner attachments). |
| **Admin Panel** | `/admin/*` | Role-protected (`role: "admin"`) moderation suite with live KPIs & Recharts visualizations (`/admin`), Vaidya verification queue (`/admin/vaidyas`), Ingredient KB moderation (`/admin/ingredients`), User directory & role management (`/admin/users`), and Info Hub sync / Redis health monitor (`/admin/info-hub`). |
| **404 Error Page** | `*` | Full-screen forest-green responsive Not Found page with lotus-compass emblem and quick-route navigation. |

---

## Tech Stack

### Frontend (`frontend/`)
- **Framework:** React 19 + Vite 8 + React Router
- **Styling:** Tailwind CSS 3 + CSS custom properties (Botanical Mist Light Mode & Deep Forest Dark Mode), self-hosted **Borel** cursive wordmark font (`public/fonts/Borel-Regular.ttf`)
- **Data, Maps & Charts:** Unified Axios client (`src/api/client.js`) with `{ success, data, error, meta }` envelope unwrapping, JWT attachment, silent `401` refresh, `@react-oauth/google`, **Leaflet + OpenStreetMap** (with optional Google Maps JS SDK), and `recharts`
- **Motion & 3D:** GSAP + `ScrollTrigger` choreography and lightweight Three.js ambient canvases (`HeroAuraCanvas`, `StarFieldCanvas`, `PurityLensCanvas`) respecting `prefers-reduced-motion`
- **Serverless Email (`frontend/api/`):** Shared helper (`_mail.js`), `contact.js` (`POST /api/contact`), `reply.js` (`POST /api/reply`), and 3 unified responsive HTML templates (`userConfirmation.html`, `supportNotification.html`, `adminReply.html`)

### Backend (`backend/`)
- **Framework:** FastAPI + Pydantic v2 + Uvicorn
- **Database & Cache:** MongoDB Atlas (`users`, `ingredients_kb`, `product_scans`, `recipes`, `pantry_logs`, `vaidyas`, `news_articles`, `ayursaathi_bookmarks`, `api_cache`) + optional async **Redis** (`REDIS_URL`) with graceful MongoDB `api_cache` fallback
- **Security:** Argon2 password hashing (`pwdlib[argon2]`), JWT access/refresh tokens, `require_admin` RBAC dependency, Google ID token verification, rate limiting, and `X-Cron-Secret` protection
- **External Integrations:** Gemini Vision/AI, Cloudinary, RapidFuzz, Open Beauty Facts, PubChem, Open-Meteo, Nominatim, Europe PMC, OpenAlex, and PIB RSS

---

## Repository Structure

```text
Seek_Ayurveda/
├── .github/workflows/
│   └── daily-news-sync.yml        # Scheduled Info Hub ingestion cron
├── backend/
│   ├── app/
│   │   ├── core/                  # Config, MongoDB, Redis/Mongo cache, security, RBAC, AI & storage
│   │   ├── models/                # Pydantic schemas (user, admin, scanner, pantry, vaidya, info_hub)
│   │   ├── routers/               # FastAPI v1 routes (incl. auth_google & admin)
│   │   ├── services/              # OCR, scoring, Dosha, recipes, geo, Info Hub, admin services
│   │   ├── utils/                 # Exceptions & text normalization
│   │   └── main.py
│   ├── data/                      # Curated seed datasets
│   ├── scripts/                   # DB seeding, validation, OSM fetcher & create_admin.py
│   ├── tests/                     # Pytest unit tests
│   ├── .env.example
│   ├── Dockerfile
│   ├── render.yaml
│   └── requirements.txt
├── docs/
│   └── API_CONTRACT.md            # Full v1 API & response envelope specification
├── frontend/
│   ├── api/                       # Vercel serverless Nodemailer handlers & responsive templates
│   │   ├── _mail.js
│   │   ├── contact.js
│   │   ├── reply.js
│   │   └── templates/             # userConfirmation.html, supportNotification.html, adminReply.html
│   ├── public/                    # Botanical assets, email banner & self-hosted Borel font
│   ├── src/
│   │   ├── api/                   # Axios client & endpoint bindings
│   │   ├── components/            # Admin, Auth, Botpress, Home, Layout, Three.js, UI & Vaidya Maps
│   │   ├── context/               # AuthContext, ThemeContext, ToastContext
│   │   ├── data/                  # 10-question Prakriti assessment metadata
│   │   ├── pages/                 # Public routes + pages/admin/*
│   │   └── utils/                 # Formatters, validation regex, safety tones, pagination
│   ├── .env.example
│   ├── Dockerfile
│   ├── vercel.json                # SPA rewrites excluding /api/* & COOP header for Google OAuth
│   └── vite.config.js
├── docker-compose.yml             # Local backend + frontend + optional Redis stack
└── .gitignore
```

---

## Local Setup & Execution

### Option 1: Docker Compose (Recommended Full Stack)

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# Fill in required secrets in both .env files
docker compose up --build
```

### Option 2: Manual Local Setup

#### 1. Backend (FastAPI)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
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

# Create or promote an Admin user (Argon2 hashed, follows users schema)
python -m scripts.create_admin --email your-admin@example.com --name "SeekAyurveda Admin"

# Run unit tests
pytest
```

#### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

On macOS / Linux, replace `Copy-Item` with `cp`. The dev server starts at `http://localhost:5173`.

#### 3. Production Build & Preview (Frontend)

```bash
cd frontend
npm run build
npm run preview
```

---

## Environment Variables

### Frontend (`frontend/.env` locally / Vercel Environment Variables in production)

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Yes | FastAPI base URL without trailing slash (e.g. `https://seekayurveda-api.onrender.com`). |
| `VITE_GOOGLE_CLIENT_ID` | Optional | Google OAuth 2.0 Web Client ID (must match backend `GOOGLE_CLIENT_ID`). |
| `VITE_CONTACT_API_URL` | Optional | Contact endpoint (defaults to `/api/contact` on Vercel). |
| `VITE_BOTPRESS_SCRIPT_URL` | Optional | Botpress Webchat loader script URL. |
| `VITE_BOTPRESS_CONFIG_URL` | Optional | Botpress Webchat config JSON URL. |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional | Google Maps JS API key for Google-styled multi-pin map; leave blank to use the free **Leaflet + OpenStreetMap** multi-pin live map. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SUPPORT_RECEIVER_EMAIL`, `APP_PUBLIC_URL` | For email | Server-side Nodemailer SMTP settings (**do not** prefix with `VITE_`). Use a 16-char Gmail App Password with port `587`. |
| `ADMIN_REPLY_SECRET` | Optional | Shared secret header (`x-admin-reply-secret`) protecting `POST /api/reply`. |

### Backend (`backend/.env` locally / Render Environment Variables in production)

See [`backend/.env.example`](backend/.env.example) for `ENVIRONMENT`, `FRONTEND_URL`, `MONGO_URI`, `MONGO_DB_NAME`, `JWT_SECRET_KEY`, `CRON_SECRET`, `GOOGLE_CLIENT_ID`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CLOUDINARY_URL`, `NOMINATIM_USER_AGENT`, and optional `REDIS_URL` / `ADMIN_OVERVIEW_CACHE_TTL`.

---

## Admin Account Provisioning

There is **no hardcoded default admin password** and no public admin registration route. To provision your admin account securely following the MongoDB `users` schema:

1. Run `python -m scripts.create_admin --email your-admin@example.com --name "SeekAyurveda Admin"` from `backend/` (pointing to your Atlas `MONGO_URI`).
2. Or promote an existing user in MongoDB Atlas (`users` collection) by setting `"role": "admin"`.
3. Sign in at `/admin/login`.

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

See [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) for full request/response details across `/api/v1/auth`, `/api/v1/admin`, `/api/v1/scanner`, `/api/v1/pantry`, `/api/v1/vaidyas`, `/api/v1/info-hub`, and `/api/v1/ayursaathi`.

---

## Security & Production Notes
- Never commit `.env` files, SMTP App Passwords, JWT secrets, OAuth client secrets, or API keys — all `.env` files are excluded via `.gitignore`.
- Admin endpoints enforce `require_admin` RBAC against MongoDB `users`; passwords are hashed with Argon2.
- The frontend and backend contain **zero hardcoded mock datasets**; all views render live API responses with shimmering skeletons, empty states, and normalized error handling.
