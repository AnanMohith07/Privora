from typing import Literal

from pydantic import BaseModel, Field


Framework = Literal["GDPR", "CCPA", "DPDP"]


class AskRequest(BaseModel):
    question: str = Field(min_length=8, max_length=2000)
    framework: Framework | None = None


class Citation(BaseModel):
    framework: str
    document_title: str
    document_key: str
    source_url: str
    version_label: str
    provision_reference: str
    page_number: int | None


class SourceExcerpt(Citation):
    excerpt: str
    similarity: float


class AskResponse(BaseModel):
    answer: str
    framework: str | None
    relevant_provisions: list[str]
    citations: list[Citation]
    source_excerpts: list[SourceExcerpt]
    sufficient_information: bool
    disclaimer: str


class IngestResponse(BaseModel):
    message: str
    framework: Framework
    document_version_id: str
    version_label: str
    chunks_created: int
    duplicate: bool
