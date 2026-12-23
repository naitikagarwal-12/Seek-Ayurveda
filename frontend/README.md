# seekAyurveda Frontend

Production-ready React.js (Vite) + Tailwind CSS frontend for **seekAyurveda**, built strictly against the Google Stitch **seekAyurveda Editorial Clinical** design system and the FastAPI + MongoDB API contract.

## Features

- **Website Loader (`BootLoader`)**: Fires `GET /health` silently on initial session load to wake the backend (e.g., Render free tier) with a skip action.
- **Dual Light & Dark Themes**: CSS custom properties + Tailwind `darkMode: 'class'` mapped to the Stitch design tokens (`#F7F5F0` Warm Stone / `#16201C` Obsidian Pine).
- **Ambient Three.js & GSAP**:
  - Subtle margin botanical climber vines (`BotanicalClimberCanvas`) that respond to scroll via GSAP ScrollTrigger and adapt to Light/Dark mode.
  - Interactive 3D Purity Lens & Dosha Tri-Ring Gyroscope (`PurityLensCanvas`) on the landing hero.
  - Animated 0–100 Safety Score radial gauge (`SafetyScoreGauge`), staggered section choreography, and `prefers-reduced-motion` support.
- **Zero Mock Data**: Every data view consumes live `/api/v1/...` endpoints through a single unified Axios client (`src/api/client.js`) with `{ success, data, error, meta }` envelope unwrapping and silent JWT refresh.
- **Modules**:
  - `/` — Editorial Landing Home & 5-module bento overview
  - `/profile` — Auth (Login/Register), 10-question Prakriti Dosha Assessment Quiz, and Health Profile Editor
  - `/scanner` — Multi-photo Label Upload (1–3 photos), OCR chip extraction with `blur_warning`, 0–100 Safety Score report, and paginated Scan History
  - `/pantry` — Ritucharya weather lookup, fridge photo detection, ingredient chips, `viruddha_warnings`, curated/AI recipe cards, detail modal, and Saved Meals
  - `/vaidyas` — GeoJSON `[lng, lat]` architectural map + progressive radius search (`15 → 50 → 200 km`), specializations filter, teleconsult fallback, and practice self-registration modal
  - `/info-hub` — Evidence-badged Europe PMC / OpenAlex / PIB Ayush research feed with filters, search, pagination, and saved bookmarks sidebar
  - `/ayursaathi` — Botpress Webchat integration container with dynamic `/api/v1/ayursaathi/context` injection and persistent Q&A bookmarks (`⌘K` / `Ctrl+K` floating dock globally)

## Setup

```bash
cd frontend
cp .env.example .env
# Edit .env to set VITE_API_BASE_URL (and optional Botpress URLs)
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```
