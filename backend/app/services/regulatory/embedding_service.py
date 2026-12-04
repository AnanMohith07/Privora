from __future__ import annotations

import os
from functools import lru_cache

from fastapi import HTTPException
from google import genai

DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSIONS = 768


@lru_cache(maxsize=1)
def client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Regulatory assistant is not configured (GEMINI_API_KEY missing)")
    return genai.Client(api_key=api_key)


def embed_text(text: str, *, task_type: str) -> list[float]:
    return embed_texts([text], task_type=task_type)[0]


def embed_texts(texts: list[str], *, task_type: str) -> list[list[float]]:
    if not texts:
        return []
    model = os.getenv("GEMINI_EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL)
    try:
        result = client().models.embed_content(
            model=model,
            contents=texts,
            config={"task_type": task_type, "output_dimensionality": EMBEDDING_DIMENSIONS},
        )
        vectors = [embedding.values for embedding in result.embeddings]
        if len(vectors) != len(texts) or any(len(vector) != EMBEDDING_DIMENSIONS for vector in vectors):
            raise ValueError("Embedding model returned an unexpected vector size")
        return [list(vector) for vector in vectors]
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail="Could not generate a regulatory text embedding") from error
