# SeekAyurveda Backend API Contract (v1)

Base URL (Local): `http://127.0.0.1:8000`
Swagger Interactive Docs: `/docs`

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