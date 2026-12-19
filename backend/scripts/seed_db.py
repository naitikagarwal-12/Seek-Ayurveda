"""Idempotent MongoDB Atlas index creator and JSON dataset seeder."""

import asyncio
from datetime import datetime, timezone
import json
import os
from pathlib import Path
from dotenv import load_dotenv
from pymongo import AsyncMongoClient, DESCENDING, GEOSPHERE, UpdateOne

load_dotenv()

DATA_DIR = Path(__file__).parent.parent / "data"


async def create_all_indexes(db) -> None:
    # 1. users
    await db.users.create_index("email", unique=True)

    # 2. ingredients_kb
    await db.ingredients_kb.create_index("canonical_name", unique=True)
    await db.ingredients_kb.create_index("aliases")
    await db.ingredients_kb.create_index("risk_level")

    # 3. product_scans
    await db.product_scans.create_index([("user_id", 1), ("created_at", DESCENDING)])

    # 4. recipes
    await db.recipes.create_index("slug", unique=True)
    await db.recipes.create_index("core_ingredients")
    await db.recipes.create_index("dosha_suitability")
    await db.recipes.create_index("ideal_weather")

    # 5. pantry_logs
    await db.pantry_logs.create_index([("user_id", 1), ("created_at", DESCENDING)])

    # 6. vaidyas (2dsphere geo index + filters)
    await db.vaidyas.create_index("external_id", unique=True)
    await db.vaidyas.create_index([("location", GEOSPHERE)])
    await db.vaidyas.create_index("specializations")
    await db.vaidyas.create_index([("verified", 1), ("teleconsultation_available", 1), ("address.state", 1)])

    # 7. news_articles
    await db.news_articles.create_index("external_id", unique=True)
    await db.news_articles.create_index([("published_at", DESCENDING)])
    await db.news_articles.create_index("topics")
    await db.news_articles.create_index("article_type")

    # 8. ayursaathi_bookmarks
    await db.ayursaathi_bookmarks.create_index([("user_id", 1), ("created_at", DESCENDING)])

    # 9. api_cache (MongoDB auto-deletes expired docs via TTL index)
    await db.api_cache.create_index("cache_key", unique=True)
    await db.api_cache.create_index("expires_at", expireAfterSeconds=0)

    print("All MongoDB indexes verified/created.")


async def seed_collection(db, collection_name: str, filename: str, unique_key: str) -> None:
    records = json.loads((DATA_DIR / filename).read_text(encoding="utf-8"))
    now = datetime.now(timezone.utc)
    ops = []

    for record in records:
        doc = dict(record)
        doc.setdefault("schema_version", 1)
        doc.setdefault("metadata", {})
        doc["updated_at"] = now
        ops.append(
            UpdateOne(
                {unique_key: doc[unique_key]},
                {"$set": doc, "$setOnInsert": {"created_at": now}},
                upsert=True,
            )
        )

    if ops:
        result = await db[collection_name].bulk_write(ops, ordered=False)
        print(
            f"[{collection_name}] total={len(ops)} | upserted={result.upserted_count} | modified={result.modified_count}"
        )


async def main() -> None:
    mongo_uri = os.environ["MONGO_URI"]
    db_name = os.getenv("MONGO_DB_NAME", "seekayurveda")

    client = AsyncMongoClient(mongo_uri, serverSelectionTimeoutMS=10000)
    try:
        await client.admin.command("ping")
        db = client[db_name]

        await create_all_indexes(db)
        await seed_collection(db, "ingredients_kb", "ingredients_kb.json", "canonical_name")
        await seed_collection(db, "vaidyas", "vaidyas.json", "external_id")
        await seed_collection(db, "recipes", "recipes.json", "slug")
        print("Seeding complete.")
    finally:
        await client.close()


if __name__ == "__main__":
    asyncio.run(main())