from __future__ import annotations

import hashlib
import logging
import re
import time

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.regulatory_chunk import RegulatoryChunk
from app.models.regulatory_document import RegulatoryDocument
from app.models.regulatory_document_version import RegulatoryDocumentVersion
from app.services.regulatory.embedding_service import embed_text

logger = logging.getLogger(__name__)

_EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b")
_URL_RE = re.compile(r"\bhttps?://\S+", re.IGNORECASE)
_PHONE_RE = re.compile(r"(?<!\w)\+?\d[\d ().-]{7,}\d(?!\w)")
_TOKEN_RE = re.compile(r"\b(?:bearer\s+\S+|AIza[\w-]{20,}|sk-[\w-]{16,})\b", re.IGNORECASE)
_CREDENTIAL_RE = re.compile(
    r"\b(password|passcode|api[_-]?key|access[_-]?token|refresh[_-]?token|authorization)\s*[:=]\s*\S+",
    re.IGNORECASE,
)
_LONG_NUMBER_RE = re.compile(r"\b\d{6,}\b")


def _query_log_values(question: str) -> tuple[str, str]:
    """Return a bounded, common-PII-redacted query preview and stable fingerprint."""
    redacted = _TOKEN_RE.sub("[REDACTED]", question)
    redacted = _CREDENTIAL_RE.sub(lambda match: f"{match.group(1)}=[REDACTED]", redacted)
    redacted = _EMAIL_RE.sub("[EMAIL]", redacted)
    redacted = _URL_RE.sub("[URL]", redacted)
    redacted = _PHONE_RE.sub("[PHONE]", redacted)
    redacted = _LONG_NUMBER_RE.sub("[NUMBER]", redacted)
    preview = " ".join(redacted.split())[:240]
    fingerprint = hashlib.sha256(question.encode("utf-8")).hexdigest()[:16]
    return preview, fingerprint


def retrieve(db: Session, question: str, framework: str | None, *, limit: int = 6) -> list[dict[str, object]]:
    started_at = time.perf_counter()
    vector = embed_text(question, task_type="RETRIEVAL_QUERY")
    distance = RegulatoryChunk.embedding.cosine_distance(vector)
    statement = (
        select(RegulatoryChunk, RegulatoryDocumentVersion, RegulatoryDocument, distance.label("distance"))
        .join(RegulatoryDocumentVersion, RegulatoryChunk.document_version_id == RegulatoryDocumentVersion.id)
        .join(RegulatoryDocument, RegulatoryDocumentVersion.document_id == RegulatoryDocument.id)
        .where(RegulatoryChunk.embedding.is_not(None))
        .order_by(distance)
        .limit(limit)
    )
    if framework:
        statement = statement.where(RegulatoryDocument.framework == framework.upper())
    rows = db.execute(statement).all()
    matches = [{
        "chunk": chunk, "version": version, "document": document,
        "similarity": 1.0 - float(distance_value),
    } for chunk, version, document, distance_value in rows]

    query_preview, query_fingerprint = _query_log_values(question)
    logger.info(
        "regulatory_retrieval_completed query_preview=%r query_fingerprint=%s framework=%s elapsed_ms=%.1f chunk_count=%d",
        query_preview,
        query_fingerprint,
        framework.upper() if framework else "ALL",
        (time.perf_counter() - started_at) * 1000,
        len(matches),
    )
    for match in matches:
        chunk = match["chunk"]
        document = match["document"]
        similarity = float(match["similarity"])
        logger.info(
            "regulatory_retrieved_chunk title=%r framework=%s provision=%r page=%s similarity=%.6f distance=%.6f",
            document.title,
            document.framework,
            chunk.provision_reference,
            chunk.page_number if chunk.page_number is not None else "unknown",
            similarity,
            1.0 - similarity,
        )
    return matches
