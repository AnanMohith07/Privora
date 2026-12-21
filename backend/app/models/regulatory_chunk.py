import uuid

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from pgvector.sqlalchemy import Vector

from app.database import Base


class RegulatoryChunk(Base):
    EMBEDDING_DIMENSIONS = 768
    __tablename__ = "regulatory_chunks"
    __table_args__ = (
        UniqueConstraint("document_version_id", "chunk_index", name="uq_regulatory_chunks_version_index"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_version_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regulatory_document_versions.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    rule_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    provision_type: Mapped[str] = mapped_column(String(40), nullable=False)
    provision_reference: Mapped[str] = mapped_column(String(240), nullable=False, index=True)
    parent_chunk_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regulatory_chunks.id", ondelete="CASCADE"), nullable=True, index=True,
    )
    provision_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regulatory_provisions.id", ondelete="SET NULL"), nullable=True, index=True,
    )
    continuation_of_chunk_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regulatory_chunks.id", ondelete="SET NULL"), nullable=True, index=True,
    )
    quality_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    quality_warnings: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    original_text: Mapped[str] = mapped_column(Text, nullable=False)
    normalized_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    page_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    paragraph_reference: Mapped[str | None] = mapped_column(String(240), nullable=True)
    content_checksum: Mapped[str] = mapped_column(String(128), nullable=False)
    embedding: Mapped[list[float] | None] = mapped_column(Vector(EMBEDDING_DIMENSIONS), nullable=True)
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    document_version: Mapped["RegulatoryDocumentVersion"] = relationship(back_populates="chunks")
    provision: Mapped["RegulatoryProvision | None"] = relationship(back_populates="chunks")
    parent: Mapped["RegulatoryChunk | None"] = relationship(
        remote_side="RegulatoryChunk.id", back_populates="children", foreign_keys=[parent_chunk_id],
    )
    children: Mapped[list["RegulatoryChunk"]] = relationship(
        back_populates="parent", foreign_keys=[parent_chunk_id], cascade="all, delete-orphan", passive_deletes=True,
    )
    continuation_of: Mapped["RegulatoryChunk | None"] = relationship(
        "RegulatoryChunk",
        remote_side="RegulatoryChunk.id",
        foreign_keys=[continuation_of_chunk_id],
        back_populates="continuations",
    )
    continuations: Mapped[list["RegulatoryChunk"]] = relationship(
        "RegulatoryChunk",
        foreign_keys=[continuation_of_chunk_id],
        back_populates="continuation_of",
    )
