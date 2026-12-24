import logging
import time

import httpx
from fastapi import HTTPException

from app.core.config import settings

logger = logging.getLogger("hrms.ai")


async def chat_completion(messages: list[dict[str, str]]) -> str:
    if not settings.llm_api_key:
        raise HTTPException(status_code=503, detail="AI is disabled until an LLM API key is configured.")
    base_url = settings.llm_base_url.rstrip("/")
    start = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
            response = await client.post(
                f"{base_url}/chat/completions",
                headers={"Authorization": f"Bearer {settings.llm_api_key}", "Content-Type": "application/json"},
                json={"model": settings.llm_model, "temperature": 0, "messages": messages},
            )
            response.raise_for_status()
            content = response.json().get("choices", [{}])[0].get("message", {}).get("content", "")
            logger.info("LLM request completed in %.2f seconds", time.perf_counter() - start)
            return str(content)
    except httpx.TimeoutException as exc:
        logger.warning("LLM request timed out after %.2f seconds", time.perf_counter() - start)
        raise HTTPException(status_code=504, detail="The AI request timed out. Please try again.") from exc
    except (httpx.HTTPError, ValueError, KeyError, IndexError) as exc:
        logger.warning("LLM provider request failed after %.2f seconds", time.perf_counter() - start)
        raise HTTPException(status_code=502, detail="The AI service is unavailable. Core HRMS features are still available.") from exc
