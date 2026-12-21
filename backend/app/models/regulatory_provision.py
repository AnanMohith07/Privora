import uuid

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, ForeignKeyConstraint, Index, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class RegulatoryProvision(Base):
    """A structural provision occurrence within one source document version."""

    __tablename__ = "regulatory_provisions"
    __table_args__ = (
        UniqueConstraint("document_version_id", "ordinal", name="uq_regulatory_provisions_version_ordinal"),
        UniqueConstraint("document_version_id", "id", name="uq_regulatory_provisions_version_id_id"),
        Index("ix_regulatory_provisions_version_parent_ordinal", "document_version_id", "parent_provision_id", "ordinal"),
        Index("ix_regulatory_provisions_version_reference", "document_version_id", "provision_reference"),
        ForeignKeyConstraint(
            ["document_version_id", "parent_provision_id"],
            ["regulatory_provisions.document_version_id", "regulatory_provisions.id"],
            name="fk_reg_provisions_parent_version",
            ondelete="CASCADE",
        ),
        CheckConstraint(
            "parent_provision_id IS NULL OR parent_provision_id <> id",
            name="ck_regulatory_provisions_not_own_parent",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_version_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("regulatory_document_versions.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    parent_provision_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    provision_reference: Mapped[str] = mapped_column(String(240), nullable=False)
    provision_type: Mapped[str] = mapped_column(String(40), nullable=False)
    ordinal: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    document_version: Mapped["RegulatoryDocumentVersion"] = relationship(
        back_populates="provisions", foreign_keys=[document_version_id],
    )
    parent: Mapped["RegulatoryProvision | None"] = relationship(
        "RegulatoryProvision",
        primaryjoin="and_(RegulatoryProvision.document_version_id == remote(RegulatoryProvision.document_version_id), "
        "RegulatoryProvision.parent_provision_id == remote(RegulatoryProvision.id))",
        foreign_keys="RegulatoryProvision.parent_provision_id",
        remote_side="RegulatoryProvision.id",
        back_populates="children",
    )
    children: Mapped[list["RegulatoryProvision"]] = relationship(
        "RegulatoryProvision",
        primaryjoin="and_(RegulatoryProvision.document_version_id == remote(RegulatoryProvision.document_version_id), "
        "RegulatoryProvision.id == remote(RegulatoryProvision.parent_provision_id))",
        foreign_keys="RegulatoryProvision.parent_provision_id",
        back_populates="parent",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    chunks: Mapped[list["RegulatoryChunk"]] = relationship(back_populates="provision")
