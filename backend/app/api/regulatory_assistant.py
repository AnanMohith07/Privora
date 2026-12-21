from __future__ import annotations

import os
import tempfile
import hashlib
from pathlib import Path
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.database import get_db
from app.models.user import User
from app.schemas.regulatory_assistant import AskRequest, AskResponse, Framework, IngestResponse
from app.services.regulatory.answer_service import answer_question
from app.services.regulatory.document_processor import find_existing_version, ingest_pdf, prepare_pdf
from app.services.regulatory.embedding_service import embed_texts

router = APIRouter()
MAX_PDF_BYTES = 25 * 1024 * 1024


@router.post("/ingest", response_model=IngestResponse)
def ingest_document(
    framework: Framework = Form(...),
    file: UploadFile = File(...),
    title: str | None = Form(default=None, max_length=500),
    version_label: str | None = Form(default=None, max_length=200),
    source_url: str = Form(..., min_length=8, max_length=2048),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    if file.content_type != "application/pdf" and not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(status_code=415, detail="Upload a PDF document")
    parsed_source = urlparse(source_url)
    if parsed_source.scheme != "https" or not parsed_source.netloc:
        raise HTTPException(status_code=422, detail="source_url must be an HTTPS official source URL")
    content = file.file.read(MAX_PDF_BYTES + 1)
    if len(content) > MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail="PDF must be 25 MB or smaller")
    if not content.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid PDF")
    descriptor, temp_name = tempfile.mkstemp(suffix=".pdf")
    try:
        with os.fdopen(descriptor, "wb") as temp_file:
            temp_file.write(content)
        prepared = prepare_pdf(Path(temp_name))
        document_key = (
            f"uploaded-{framework.lower()}-"
            f"{hashlib.sha256(source_url.encode('utf-8')).hexdigest()[:20]}"
        )
        # Preserve the checksum fast path without holding this read transaction through
        # embedding generation. ingest_pdf repeats the check to cover concurrent uploads.
        db.rollback()
        existing = find_existing_version(db, document_key, prepared.checksum)
        if existing is not None:
            response = IngestResponse(
                message="This document version is already indexed.",
                framework=framework,
                document_version_id=str(existing.id),
                version_label=existing.version_label,
                chunks_created=0,
                duplicate=True,
            )
            db.rollback()
            return response
        db.rollback()
        texts = [chunk.normalized_text or chunk.text for chunk in prepared.parsed.chunks]
        # No database transaction is open while waiting on Gemini.
        vectors = []
        for start in range(0, len(texts), 32):
            vectors.extend(embed_texts(texts[start:start + 32], task_type="RETRIEVAL_DOCUMENT"))
        version, created = ingest_pdf(
            db, Path(temp_name), framework, title=title,
            source_url=source_url, source_identity=source_url,
            document_key=document_key,
            version_label=version_label,
            prepared=prepared,
            embeddings=vectors,
        )
        response = IngestResponse(
            message="Document ingested." if created else "This document version is already indexed.",
            framework=framework, document_version_id=str(version.id),
            version_label=version.version_label,
            chunks_created=len(prepared.parsed.chunks) if created else 0,
            duplicate=not created,
        )
        db.commit()
        return response
    except HTTPException:
        db.rollback()
        raise
    except ValueError as error:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(error)) from error
    except Exception as error:
        db.rollback()
        raise HTTPException(status_code=502, detail="PDF ingestion or embedding generation failed") from error
    finally:
        try:
            os.unlink(temp_name)
        except OSError:
            pass


@router.post("/ask", response_model=AskResponse)
def ask(
    request: AskRequest,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    return answer_question(db, request.question, request.framework)
