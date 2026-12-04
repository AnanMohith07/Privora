from __future__ import annotations

import json
import logging
import os
import time

from fastapi import HTTPException
from google.genai.errors import APIError

from app.services.regulatory.embedding_service import client
from app.services.regulatory.retrieval_service import retrieve

RETRYABLE_STATUS_CODES = {429, 503}
MAX_GENERATION_ATTEMPTS = 4
logger = logging.getLogger(__name__)


def _status_code(error: APIError) -> int | None:
    # google-genai exposes APIError.code; status_code isn't populated by every SDK version.
    return getattr(error, "code", None) or getattr(error, "status_code", None)


def _generate_with_retry(model: str, prompt: str):
    for attempt in range(MAX_GENERATION_ATTEMPTS):
        try:
            return client().models.generate_content(model=model, contents=prompt)
        except APIError as error:
            if _status_code(error) not in RETRYABLE_STATUS_CODES or attempt == MAX_GENERATION_ATTEMPTS - 1:
                raise
            time.sleep(min(2 ** attempt, 8))


def answer_question(db, question: str, framework: str | None) -> dict[str, object]:
    matches = retrieve(db, question, framework)
    similarities = [float(item["similarity"]) for item in matches]
    highest_similarity = max(similarities) if similarities else None
    lowest_similarity = min(similarities) if similarities else None
    logger.info(
        "regulatory_answer_retrieval chunk_count=%d highest_similarity=%s lowest_similarity=%s evidence_threshold=0.3",
        len(matches),
        f"{highest_similarity:.6f}" if highest_similarity is not None else "none",
        f"{lowest_similarity:.6f}" if lowest_similarity is not None else "none",
    )
    if not matches or highest_similarity < 0.3:
        return {
            "answer": "I could not find enough relevant text in the indexed regulatory documents to answer reliably. Add the official document or ask a narrower question.",
            "framework": framework,
            "relevant_provisions": [],
            "citations": [],
            "source_excerpts": [],
            "sufficient_information": False,
            "disclaimer": "Plain-language information only, not legal advice.",
        }
    context = []
    citations = []
    excerpts = []
    for item in matches:
        chunk, version, document = item["chunk"], item["version"], item["document"]
        citation = {
            "framework": document.framework,
            "document_title": document.title,
            "document_key": document.document_key,
            "source_url": version.source_url,
            "version_label": version.version_label,
            "provision_reference": chunk.provision_reference,
            "page_number": chunk.page_number,
        }
        citations.append(citation)
        excerpts.append({**citation, "excerpt": chunk.original_text, "similarity": round(item["similarity"], 4)})
        context.append({**citation, "text": chunk.original_text})

    logger.info(
        "regulatory_answer_context provisions=%s",
        ", ".join(sorted({str(item["chunk"].provision_reference) for item in matches})),
    )

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Regulatory assistant is not configured (GEMINI_API_KEY missing)")
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    prompt = f"""You explain privacy law in plain language using only the supplied official-source excerpts.
Never add a provision, requirement, exception, deadline, or legal conclusion not stated in these excerpts.
For questions asking for a list, account for every distinct item supported by the excerpts and do not infer missing items.
Clearly distinguish the legal text from its simplified explanation. If the excerpts do not support the answer, explicitly state that the evidence is insufficient and do not guess. Cite claim(s) as [document title, provision, page]. Do not give formal legal advice.

Question: {question}
Retrieved source excerpts (JSON): {json.dumps(context, ensure_ascii=False)}

Begin with exactly one line: `Evidence status: sufficient` or `Evidence status: insufficient`.
Then give a concise plain-text answer with headings: Applicable regulation and provision; What the text requires; Simple explanation; Caveats."""
    try:
        used_model = model
        try:
            response = _generate_with_retry(model, prompt)
        except APIError as primary_error:
            fallback_model = os.getenv("GEMINI_FALLBACK_MODEL", "").strip()
            if (
                _status_code(primary_error) not in RETRYABLE_STATUS_CODES
                or not fallback_model
                or fallback_model == model
            ):
                raise
            used_model = fallback_model
            response = _generate_with_retry(fallback_model, prompt)
        generated_text = response.text
        if not generated_text:
            raise ValueError("Gemini returned an empty answer")
        lines = generated_text.strip().splitlines()
        evidence_status = lines[0].strip().lower() if lines else ""
        if evidence_status == "evidence status: sufficient":
            sufficient_information = True
            answer_text = "\n".join(lines[1:]).strip()
        elif evidence_status == "evidence status: insufficient":
            sufficient_information = False
            answer_text = "\n".join(lines[1:]).strip()
        else:
            sufficient_information = False
            answer_text = "Evidence sufficiency could not be confirmed from the retrieved excerpts.\n\n" + generated_text.strip()
        if not answer_text:
            raise ValueError("Gemini returned an empty answer body")
        logger.info("Regulatory answer generated with Gemini model %s", used_model)
    except Exception as error:
        raise HTTPException(status_code=502, detail="The regulatory explanation service is temporarily unavailable") from error
    return {
        "answer": answer_text,
        "framework": framework or ", ".join(sorted({item["document"].framework for item in matches})),
        "relevant_provisions": sorted({item["chunk"].provision_reference for item in matches}),
        "citations": citations,
        "source_excerpts": excerpts,
        "sufficient_information": sufficient_information,
        "disclaimer": "Plain-language information only, not legal advice. Confirm wording against the linked official source.",
    }
