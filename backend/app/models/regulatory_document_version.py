import uuid
from datetime import date

from sqlalchemy import Date, DateTime, ForeignKey, ForeignKeyConstraint, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, foreign, mapped_column, relationship

from app.database import Base


class RegulatoryDocumentVersion(Base):
    __tablename__ = "regulatory_document_versions"
    __table_args__ = (
        UniqueConstraint("document_id", "version_label", name="uq_regulatory_document_versions_document_label"),
        UniqueConstraint("document_id", "content_checksum", name="uq_regulatory_document_versions_document_checksum"),
        UniqueConstraint("document_id", "id", name="uq_regulatory_document_versions_document_id_id"),
        ForeignKeyConstraint(
            ["document_id", "supersedes_version_id"],
            ["regulatory_document_versions.document_id", "regulatory_document_versions.id"],
            name="fk_regulatory_document_versions_supersedes_same_document",
            ondelete="RESTRICT",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regulatory_documents.id", ondelete="RESTRICT"), nullable=False, index=True,
    )
    version_label: Mapped[str] = mapped_column(String(200), nullable=False)
    publication_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    effective_from: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    effective_to: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    retrieved_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), nullable=False)
    source_url: Mapped[str] = mapped_column(String(2048), nullable=False)
    content_checksum: Mapped[str] = mapped_column(String(128), nullable=False)
    source_language: Mapped[str] = mapped_column(String(32), nullable=False)
    extraction_status: Mapped[str] = mapped_column(String(40), nullable=False)
    is_consolidated: Mapped[bool] = mapped_column(nullable=False, default=False, server_default="false")
    supersedes_version_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True,
    )
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    document: Mapped["RegulatoryDocument"] = relationship(back_populates="versions")
    supersedes: Mapped["RegulatoryDocumentVersion | None"] = relationship(
        foreign_keys=[supersedes_version_id],
        remote_side="RegulatoryDocumentVersion.id",
        overlaps="document,versions",
    )
    chunks: Mapped[list["RegulatoryChunk"]] = relationship(
        back_populates="document_version", cascade="all, delete-orphan", passive_deletes=True,
    )
    provisions: Mapped[list["RegulatoryProvision"]] = relationship(
        back_populates="document_version", cascade="all, delete-orphan", passive_deletes=True,
    )
