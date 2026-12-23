"""
One-time offline CLI script to promote an existing user to admin or create a
new administrator account securely using Argon2 (pwdlib).

Usage (from backend/):
    python -m scripts.create_admin --email admin@seekayurveda.local --name "SeekAyurveda Admin"
    python -m scripts.create_admin --email admin@seekayurveda.local --password "StrongPassword!123"
"""

import argparse
import asyncio
from datetime import datetime, timezone
import getpass
from pymongo import AsyncMongoClient
from app.core.config import settings
from app.core.security import hash_password


async def seed_admin(email: str, full_name: str, password: str | None) -> None:
    clean_email = email.strip().lower()
    now = datetime.now(timezone.utc)
    client = AsyncMongoClient(settings.MONGO_URI, serverSelectionTimeoutMS=5000)
    db = client[settings.MONGO_DB_NAME]

    try:
        await client.admin.command("ping")
        existing = await db.users.find_one({"email": clean_email})

        if existing:
            updates: dict = {"role": "admin", "updated_at": now}
            if password:
                updates["password_hash"] = hash_password(password)
            await db.users.update_one({"_id": existing["_id"]}, {"$set": updates})
            print(f"[OK] Promoted existing user '{clean_email}' to role='admin'.")
            return

        if not password:
            password = getpass.getpass(f"Enter password for new admin '{clean_email}': ")
        if len(password) < 8:
            raise ValueError("Password must be at least 8 characters long.")

        doc = {
            "email": clean_email,
            "full_name": full_name.strip() or "SeekAyurveda Admin",
            "password_hash": hash_password(password),
            "role": "admin",
            "dosha_profile": {"primary": None, "secondary": None, "scores": None, "assessed_at": None},
            "health_profile": {
                "allergies": [],
                "dietary_preference": "vegetarian",
                "conditions": [],
                "is_pregnant": False,
            },
            "default_location": None,
            "schema_version": 1,
            "metadata": {"auth_provider": "email", "seeded_via_cli": True},
            "created_at": now,
            "updated_at": now,
        }
        await db.users.insert_one(doc)
        print(f"[OK] Created new admin account '{clean_email}'.")
    finally:
        await client.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or promote a SeekAyurveda admin user.")
    parser.add_argument("--email", required=True, help="Admin email address")
    parser.add_argument("--name", default="SeekAyurveda Admin", help="Full name for new admin user")
    parser.add_argument("--password", default=None, help="Password (optional; prompted interactively if new)")
    args = parser.parse_args()
    asyncio.run(seed_admin(args.email, args.name, args.password))


if __name__ == "__main__":
    main()
