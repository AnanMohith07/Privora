from __future__ import annotations

import hashlib
import re
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Sequence

from pypdf import PdfReader
from sqlalchemy.orm import Session

from app.models.regulatory_chunk import RegulatoryChunk
from app.models.regulatory_document import RegulatoryDocument
from app.models.regulatory_document_version import RegulatoryDocumentVersion
from app.models.regulatory_provision import RegulatoryProvision
from app.services.regulatory.chunking import ChunkingResult, parse_pages

FRAMEWORKS = {"GDPR", "CCPA", "DPDP"}
EMBEDDING_DIMENSIONS = 768


@dataclass(frozen=True)
class PreparedRegulatoryDocument:
    checksum: str
    parsed: ChunkingResult


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def extract_pdf(path: str | Path) -> list[tuple[int, str]]:
    reader = PdfReader(str(path))
    pages: list[tuple[int, str]] = []
    for number, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        if text.strip():
            pages.append((number, text))
    if not pages:
        raise ValueError("No extractable text was found in the PDF")
    return pages


def prepare_pdf(path: str | Path) -> PreparedRegulatoryDocument:
    """Read and parse a PDF before any database transaction is opened."""
    pdf_path = Path(path)
    raw = pdf_path.read_bytes()
    parsed = parse_pages(extract_pdf(pdf_path))
    validate_chunking_result(parsed)
    return PreparedRegulatoryDocument(checksum=sha256(raw), parsed=parsed)


def validate_chunking_result(parsed: ChunkingResult) -> None:
    provision_by_index = {provision.occurrence_index: provision for provision in parsed.provisions}
    if len(provision_by_index) != len(parsed.provisions):
        raise ValueError("Parser output contains duplicate provision occurrence identities")
    ordinals = [provision.ordinal for provision in parsed.provisions]
    if len(set(ordinals)) != len(ordinals):
        raise ValueError("Parser output contains duplicate provision ordinals")
    for provision in parsed.provisions:
        if provision.parent_occurrence_index is not None:
            parent = provision_by_index.get(provision.parent_occurrence_index)
            if parent is None:
                raise ValueError("Parser output references a missing structural parent")
            if parent.occurrence_index == provision.occurrence_index:
                raise ValueError("Parser output contains a self-parented provision")
            if parent.ordinal >= provision.ordinal:
                raise ValueError("Parser output is not in parent-before-child provision order")

    chunks_by_index = {chunk.chunk_index: chunk for chunk in parsed.chunks}
    if len(chunks_by_index) != len(parsed.chunks) or set(chunks_by_index) != set(range(len(parsed.chunks))):
        raise ValueError("Parser output chunk indices must be sequential and unique")

    first_chunk_by_occurrence: dict[int, int] = {}
    for chunk in parsed.chunks:
        first_chunk_by_occurrence.setdefault(chunk.provision_occurrence_index, chunk.chunk_index)

    last_chunk_by_occurrence: dict[int, int] = {}
    for chunk in parsed.chunks:
        provision = provision_by_index.get(chunk.provision_occurrence_index)
        if provision is None:
            raise ValueError("Parser output chunk references a missing provision occurrence")
        parent_occurrence = provision.parent_occurrence_index
        expected_parent_occurrence = None
        while parent_occurrence is not None:
            if parent_occurrence in first_chunk_by_occurrence:
                expected_parent_occurrence = parent_occurrence
                break
            parent_occurrence = provision_by_index[parent_occurrence].parent_occurrence_index
        if expected_parent_occurrence is None:
            if chunk.parent_chunk_index is not None:
                raise ValueError("Parser output has a chunk parent without an emitted structural ancestor")
        else:
            parent_chunk = chunks_by_index.get(chunk.parent_chunk_index)
            if (
                parent_chunk is None
                or parent_chunk.provision_occurrence_index != expected_parent_occurrence
                or parent_chunk.chunk_index >= chunk.chunk_index
            ):
                raise ValueError("Parser structural parent and legacy nearest-ancestor chunk mapping disagree")
        previous = last_chunk_by_occurrence.get(chunk.provision_occurrence_index)
        if chunk.continuation_of_chunk_index != previous:
            raise ValueError("Parser continuation must reference the immediately preceding chunk of its provision")
        if chunk.continuation_of_chunk_index is not None:
            predecessor = chunks_by_index.get(chunk.continuation_of_chunk_index)
            if predecessor is None or predecessor.provision_occurrence_index != chunk.provision_occurrence_index:
                raise ValueError("Parser continuation crosses provision occurrences")
            if predecessor.chunk_index >= chunk.chunk_index:
                raise ValueError("Parser continuation creates a cycle or forward reference")
        last_chunk_by_occurrence[chunk.provision_occurrence_index] = chunk.chunk_index


def _validate_embeddings(embeddings: Sequence[Sequence[float]] | None, chunk_count: int) -> None:
    if embeddings is None:
        return
    if len(embeddings) != chunk_count:
        raise ValueError("Embedding count does not match parsed chunk count")
    if any(len(vector) != EMBEDDING_DIMENSIONS for vector in embeddings):
        raise ValueError(f"Regulatory embeddings must contain {EMBEDDING_DIMENSIONS} dimensions")


def find_existing_version(db: Session, document_key: str, checksum: str) -> RegulatoryDocumentVersion | None:
    """Read-only checksum preflight; ingestion repeats this check inside its write transaction."""
    doc = db.query(RegulatoryDocument).filter_by(document_key=document_key).first()
    if doc is None:
        return None
    return db.query(RegulatoryDocumentVersion).filter_by(
        document_id=doc.id, content_checksum=checksum,
    ).first()


def ingest_pdf(
    db: Session,
    path: str | Path,
    framework: str,
    *,
    title: str | None = None,
    source_url: str | None = None,
    source_identity: str | None = None,
    document_key: str | None = None,
    source_id: str | None = None,
    document_type: str = "statute",
    version_label: str | None = None,
    publication_date: date | None = None,
    effective_from: date | None = None,
    source_language: str = "en",
    is_consolidated: bool = False,
    prepared: PreparedRegulatoryDocument | None = None,
    embeddings: Sequence[Sequence[float]] | None = None,
) -> tuple[RegulatoryDocumentVersion, bool]:
    """Stage document structure and chunks in the caller's transaction; never commit here."""
    framework = framework.upper()
    if framework not in FRAMEWORKS:
        raise ValueError("framework must be GDPR, CCPA, or DPDP")
    pdf_path = Path(path)
    prepared = prepared or prepare_pdf(pdf_path)
    parsed = prepared.parsed
    validate_chunking_result(parsed)
    _validate_embeddings(embeddings, len(parsed.chunks))

    stable_source = source_identity or source_url or pdf_path.name
    document_key = document_key or (
        f"uploaded-{framework.lower()}-"
        f"{hashlib.sha256(stable_source.encode('utf-8')).hexdigest()[:20]}"
    )
    doc = db.query(RegulatoryDocument).filter_by(document_key=document_key).first()
    if doc is None:
        doc = RegulatoryDocument(
            id=uuid.uuid4(), document_key=document_key, title=title or pdf_path.stem,
            framework=framework,
            jurisdiction={"GDPR": "European Union", "CCPA": "California, United States", "DPDP": "India"}[framework],
            document_type=document_type, source_id=source_id or f"uploaded-{framework.lower()}",
            official_url=source_url or f"urn:privora:uploaded:{stable_source}",
        )
        db.add(doc)
        db.flush()

    existing = db.query(RegulatoryDocumentVersion).filter_by(
        document_id=doc.id, content_checksum=prepared.checksum,
    ).first()
    if existing:
        return existing, False

    previous = db.query(RegulatoryDocumentVersion).filter_by(document_id=doc.id).order_by(
        RegulatoryDocumentVersion.created_at.desc(),
    ).first()
    version = RegulatoryDocumentVersion(
        id=uuid.uuid4(), document_id=doc.id, version_label=version_label or f"sha256:{prepared.checksum}",
        publication_date=publication_date, effective_from=effective_from,
        retrieved_at=datetime.now(timezone.utc), source_url=source_url or doc.official_url,
        content_checksum=prepared.checksum, source_language=source_language,
        extraction_status="extracted", is_consolidated=is_consolidated,
        supersedes_version_id=previous.id if previous else None,
    )
    db.add(version)
    db.flush()

    provision_ids: dict[int, uuid.UUID] = {}
    provision_rows: dict[int, RegulatoryProvision] = {}
    for item in parsed.provisions:
        parent_row = (
            provision_rows.get(item.parent_occurrence_index)
            if item.parent_occurrence_index is not None else None
        )
        if item.parent_occurrence_index is not None and parent_row is None:
            raise ValueError("Structural parent must be inserted before its child")
        provision_id = uuid.uuid4()
        provision_ids[item.occurrence_index] = provision_id
        provision = RegulatoryProvision(
            id=provision_id,
            document_version_id=version.id,
            parent=parent_row,
            provision_reference=item.provision_reference,
            provision_type=item.provision_type,
            ordinal=item.ordinal,
        )
        provision_rows[item.occurrence_index] = provision
        db.add(provision)
    db.flush()

    chunk_ids: dict[int, uuid.UUID] = {}
    for item in parsed.chunks:
        chunk_id = uuid.uuid4()
        chunk_ids[item.chunk_index] = chunk_id
        parent_chunk_id = chunk_ids.get(item.parent_chunk_index) if item.parent_chunk_index is not None else None
        continuation_id = (
            chunk_ids.get(item.continuation_of_chunk_index)
            if item.continuation_of_chunk_index is not None else None
        )
        if item.parent_chunk_index is not None and parent_chunk_id is None:
            raise ValueError("Parser output legacy parent chunk mapping is missing")
        if item.continuation_of_chunk_index is not None and continuation_id is None:
            raise ValueError("Parser output continuation chunk mapping is missing")
        normalized = item.normalized_text or re.sub(r"\s+", " ", item.text).strip()
        db.add(RegulatoryChunk(
            id=chunk_id,
            document_version_id=version.id,
            parent_chunk_id=parent_chunk_id,
            provision_id=provision_ids[item.provision_occurrence_index],
            continuation_of_chunk_id=continuation_id,
            quality_status=item.quality_status,
            quality_warnings=list(item.quality_warnings),
            provision_type=item.provision_type,
            provision_reference=item.provision_reference,
            original_text=item.text,
            normalized_text=normalized,
            chunk_index=item.chunk_index,
            page_number=item.page_number,
            paragraph_reference=item.paragraph_reference,
            content_checksum=sha256(item.text.encode("utf-8")),
            embedding=list(embeddings[item.chunk_index]) if embeddings is not None else None,
        ))
    db.flush()
    return version, True
