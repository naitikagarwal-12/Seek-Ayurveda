# SeekAyurveda

Full-stack web application for Ayurvedic product ingredient auditing, Dosha-matched meal planning, nearby Vaidya discovery, research/news tracking, and admin moderation.

- **Backend API:** `https://seekayurveda-api.onrender.com`
- **API Docs (Swagger):** `https://seekayurveda-api.onrender.com/docs`
- **API Contract:** [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md)
- **Repository:** `https://github.com/pankaj-choudhary786/Seek_Ayurveda`

> **Note:** Content on this platform is for educational reference only. It is not medical advice or a diagnosis. Consult a registered Vaidya for clinical decisions.

---

## Features

| Feature | Routes | What It Does |
| --- | --- | --- |
| **Landing & Navigation** | `/` | Intro hero with Three.js canvas, GSAP scroll progress bar, responsive feature cards, slide-over sidebar, and light/dark theme toggle. |
| **Auth & Dosha Profile** | `/auth`, `/profile`, `/dosha-quiz` | Email/password signup and login (Argon2 + JWT with silent refresh), Google OAuth (`@react-oauth/google`), 10-question Prakriti quiz, and editable health profile. |
| **Product Safety Scanner** | `/scanner` | Label photo upload (1–3 images) with Gemini Vision OCR, RapidFuzz matching, Open Beauty Facts and PubChem fallbacks, 0–100 safety score, Dosha notes, non-Ayurvedic blocker, and scan history. |
| **Ayush Pantry** | `/pantry` | Fridge image ingredient detection, Open-Meteo weather and Ritucharya season mapping, Viruddha Ahara checks, ranked recipe matching, and per-recipe bookmarks. |
| **Vaidya-Locator** | `/vaidyas` | Search by GPS, city, or pincode using MongoDB `$geoNear`, Nominatim, and Overpass (OpenStreetMap). Supports radius expansion (`15 / 50 / 200 km`), teleconsult fallback, hybrid map (Leaflet + OSM by default, or Google Maps JS SDK when a key is provided), Google Maps directions links, and clinic self-registration. |
| **Information Hub** | `/info-hub` | Tabs for daily news, research papers (Europe PMC, OpenAlex), and government advisories (PIB RSS) with evidence tags. |
| **AyurSaathi** | `/ayursaathi` | Botpress Webchat bridge with `/api/v1/ayursaathi/context` injection and saved Q&A bookmarks. |
| **Contact & Mail** | `/contact` | Support form backed by Vercel serverless Nodemailer functions (`frontend/api/contact.js`, `frontend/api/reply.js`) using responsive HTML templates with dark-mode support and an inline hosted banner (no banner attachments). |
| **Admin Panel** | `/admin/*` | Role-protected (`role: "admin"`) views for overview KPIs/charts, Vaidya verification, ingredient KB review, user role management, and Info Hub sync status. |
| **404 Page** | `*` | Responsive fallback page with quick links back into the app. |

---

## Tech Stack

**Frontend (`frontend/`)**
- React 19, Vite 8, React Router 7
- Tailwind CSS 3, `@tailwindcss/forms`, Lucide React
- Axios (`src/api/client.js` with envelope unwrapping and `401` token refresh)
- `@react-oauth/google`, Leaflet, Recharts, GSAP, Three.js
- Nodemailer (Vercel serverless functions in `frontend/api/`)

**Backend (`backend/`)**
- FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`
- MongoDB Atlas (`pymongo`), optional Redis (`redis`) with MongoDB `api_cache` fallback
- `pwdlib[argon2]`, `pyjwt`, `google-auth`, `slowapi`
- `google-genai`, `cloudinary`, `rapidfuzz`, `Pillow`, `httpx`, `feedparser`, `tenacity`

---

## Project Structure

```text
Seek_Ayurveda/
├── .github/workflows/
│   └── daily-news-sync.yml        # Scheduled Info Hub sync
├── backend/
│   ├── app/
│   │   ├── core/                  # Config, DB, cache, security, RBAC, AI, storage
│   │   ├── models/                # Pydantic schemas
│   │   ├── routers/               # health, auth, auth_google, scanner, pantry, vaidyas, info_hub, ayursaathi, admin
│   │   ├── services/              # OCR, scoring, Dosha, recipes, geo/OSM, Info Hub, admin
│   │   ├── utils/                 # Exceptions and text helpers
│   │   └── main.py
│   ├── data/                      # Seed datasets
│   ├── scripts/                   # validate_data.py, seed_db.py, create_admin.py, etc.
│   ├── tests/                     # Pytest suite
│   ├── .env.example
│   ├── render.yaml
│   └── requirements.txt
├── docs/
│   └── API_CONTRACT.md            # v1 endpoint & response specification
├── frontend/
│   ├── api/
│   │   ├── _mail.js               # Shared Nodemailer & template helpers
│   │   ├── contact.js             # POST /api/contact
│   │   ├── reply.js               # POST /api/reply
│   │   └── templates/             # userConfirmation.html, supportNotification.html, adminReply.html
│   ├── public/                    # Static assets and Borel font
│   ├── src/
│   │   ├── api/                   # Axios client and endpoint wrappers
│   │   ├── components/            # Admin, auth, botpress, home, layout, three, ui, vaidyas
│   │   ├── context/               # AuthContext, ThemeContext, ToastContext
│   │   ├── data/                  # Dosha quiz definitions
│   │   ├── pages/                 # App pages and pages/admin/*
│   │   └── utils/                 # Validation, formatting, pagination
│   ├── .env.example
│   ├── package.json
│   ├── vercel.json                # SPA rewrites (excluding /api/*) and COOP header for Google OAuth
│   └── vite.config.js
└── .gitignore
```

---

## Local Setup

### Prerequisites
- Node.js 18+ and npm
- Python 3.11+
- MongoDB Atlas URI

### Backend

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

### Frontend
```bash
cd frontend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run dev
```

Frontend runs at `http://localhost:5173`. Production build:
```bash
cd frontend
npm run build
npm run preview
```

---

## Environment Variables

### Frontend (`frontend/.env` / Vercel)

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Yes | FastAPI base URL without trailing slash. |
| `VITE_GOOGLE_CLIENT_ID` | Optional | Google OAuth Web Client ID (must match backend `GOOGLE_CLIENT_ID`). |
| `VITE_CONTACT_API_URL` | Optional | Defaults to `/api/contact`. |
| `VITE_BOTPRESS_SCRIPT_URL` | Optional | Botpress Webchat script URL. |
| `VITE_BOTPRESS_CONFIG_URL` | Optional | Botpress Webchat config URL. |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional | Enables Google Maps JS SDK; when unset, Leaflet + OpenStreetMap is used. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SUPPORT_RECEIVER_EMAIL`, `APP_PUBLIC_URL` | For mail | Server-side Nodemailer settings (do not prefix with `VITE_`). |
| `ADMIN_REPLY_SECRET` | Optional | Protects `POST /api/reply` via the `x-admin-reply-secret` header. |

### Backend (`backend/.env` / Render)

Defined in [`backend/.env.example`](backend/.env.example): `APP_NAME`, `ENVIRONMENT`, `FRONTEND_URL`, `MONGO_URI`, `MONGO_DB_NAME`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `CRON_SECRET`, `GOOGLE_CLIENT_ID`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CLOUDINARY_URL`, `NOMINATIM_USER_AGENT`, `REDIS_URL`, and `ADMIN_OVERVIEW_CACHE_TTL`.

---

## API Response Format

All backend endpoints return:

```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {
    "timestamp": "2026-12-24T12:00:00+00:00",
    "source_tier": "db_verified"
  }
}
```

See [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) for endpoint details.

---

## Deployment

- **Frontend (Vercel):** Set Root Directory to `frontend`, Production Branch to `main`, and add the frontend + SMTP env vars above. `frontend/vercel.json` handles SPA rewrites while keeping `/api/*` routed to serverless functions, and sets `Cross-Origin-Opener-Policy: same-origin-allow-popups` for Google OAuth popups.
- **Backend (Render):** Uses `backend/render.yaml`. Set `FRONTEND_URL` to your deployed frontend origin(s) for CORS, and configure `GOOGLE_CLIENT_ID` to match `VITE_GOOGLE_CLIENT_ID`. `REDIS_URL` is optional and falls back to MongoDB `api_cache`.
- **Secrets:** All `.env` files are ignored via `.gitignore`. Do not commit credentials, SMTP app passwords, or API keys.
