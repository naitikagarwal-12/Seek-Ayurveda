from typing import Any, TypeVar
from google import genai
from google.genai import types
from pydantic import BaseModel
from tenacity import retry, stop_after_attempt, wait_exponential
from app.core.config import settings

SchemaT = TypeVar("SchemaT", bound=BaseModel)

_client: genai.Client | None = None


def get_genai_client() -> genai.Client:
    global _client
    if not settings.GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY is not configured.")
    if _client is None:
        _client = genai.Client(api_key=settings.GEMINI_API_KEY)
    return _client


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=10),
    reraise=True,
)
async def generate_structured(
    contents: Any,
    response_schema: type[SchemaT],
    system_instruction: str | None = None,
    temperature: float = 0.1,
) -> SchemaT:
    client = get_genai_client()
    config = types.GenerateContentConfig(
        temperature=temperature,
        response_mime_type="application/json",
        response_schema=response_schema,
        system_instruction=system_instruction,
    )
    response = await client.aio.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=contents,
        config=config,
    )
    if getattr(response, "parsed", None) is not None and isinstance(response.parsed, response_schema):
        return response.parsed
    if not response.text:
        raise ValueError("Gemini returned an empty response.")
    return response_schema.model_validate_json(response.text)