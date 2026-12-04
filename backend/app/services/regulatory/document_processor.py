from __future__ import annotations

import hashlib
import re
import uuid
from datetime import date, datetime, timezone
from pathlib import Path

from pypdf import PdfReader
from sqlalchemy.orm import Session

from app.models.regulatory_chunk import RegulatoryChunk
from app.models.regulatory_document import RegulatoryDocument
from app.models.regulatory_document_version import RegulatoryDocumentVersion
from app.services.regulatory.chunking import chunk_pages

FRAMEWORKS = {"GDPR", "CCPA", "DPDP"}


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
) -> tuple[RegulatoryDocumentVersion, bool]:
    framework = framework.upper()
    if framework not in FRAMEWORKS:
        raise ValueError("framework must be GDPR, CCPA, or DPDP")
    pdf_path = Path(path)
    raw = pdf_path.read_bytes()
    checksum = sha256(raw)
    pages = extract_pdf(pdf_path)
    stable_source = source_identity or source_url or pdf_path.name
    document_key = document_key or f"uploaded-{framework.lower()}-{hashlib.sha256(stable_source.encode('utf-8')).hexdigest()[:20]}"
    doc = db.query(RegulatoryDocument).filter_by(document_key=document_key).first()
    if doc is None:
        doc = RegulatoryDocument(
            document_key=document_key, title=title or pdf_path.stem,
            framework=framework, jurisdiction={"GDPR": "European Union", "CCPA": "California, United States", "DPDP": "India"}[framework],
        document_type=document_type, source_id=source_id or f"uploaded-{framework.lower()}",
            official_url=source_url or f"urn:privora:uploaded:{stable_source}",
        )
        db.add(doc)
        db.flush()
    existing = db.query(RegulatoryDocumentVersion).filter_by(document_id=doc.id, content_checksum=checksum).first()
    if existing:
        return existing, False

    previous = db.query(RegulatoryDocumentVersion).filter_by(document_id=doc.id).order_by(RegulatoryDocumentVersion.created_at.desc()).first()
    version = RegulatoryDocumentVersion(
        document_id=doc.id, version_label=version_label or f"sha256:{checksum}",
        publication_date=publication_date, effective_from=effective_from,
        retrieved_at=datetime.now(timezone.utc), source_url=source_url or doc.official_url,
        content_checksum=checksum, source_language=source_language,
        extraction_status="extracted", is_consolidated=is_consolidated,
        supersedes_version_id=previous.id if previous else None,
    )
    db.add(version)
    db.flush()
    chunks = chunk_pages(pages)
    chunk_ids: list[uuid.UUID] = []
    for item in chunks:
        normalized = re.sub(r"\s+", " ", item.text).strip()
        chunk_id = uuid.uuid4()
        parent_chunk_id = chunk_ids[item.parent_chunk_index] if item.parent_chunk_index is not None else None
        db.add(RegulatoryChunk(
            id=chunk_id, document_version_id=version.id, parent_chunk_id=parent_chunk_id,
            provision_type=item.provision_type,
            provision_reference=item.provision_reference, original_text=item.text,
            normalized_text=normalized, chunk_index=item.chunk_index,
            page_number=item.page_number, paragraph_reference=item.paragraph_reference,
            content_checksum=sha256(item.text.encode("utf-8")),
        ))
        chunk_ids.append(chunk_id)
    db.commit()
    db.refresh(version)
    return version, True
