# SeekAyurveda Backend API

Production FastAPI backend powering **SeekAyurveda**: JWT/Argon2 Auth & Dosha Quiz, Product Safety Scanner (Vision OCR + RapidFuzz + Open Beauty Facts/PubChem + Dosha insights + non-Ayurvedic blocker), Ayush Pantry (multi-crop fridge vision + Open-Meteo weather + Ritucharya/Viruddha Ahara + priority-ranked recipes), Vaidya-Locator (`$geoNear` + Nominatim), Information Hub (Europe PMC/OpenAlex/PIB daily cron), and the AyurSaathi Botpress Bridge.

- **Production Base URL:** `https://seekayurveda-api.onrender.com`
- **Interactive Docs:** `/docs`
- **API Contract:** `../docs/API_CONTRACT.md`

## Local Setup (Windows PowerShell)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env