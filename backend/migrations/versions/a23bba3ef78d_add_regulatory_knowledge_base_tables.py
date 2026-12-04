"""add regulatory knowledge base tables

Revision ID: a23bba3ef78d
Revises: 
Create Date: 2026-12-03 09:46:55.144277
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a23bba3ef78d'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "regulatory_documents",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("document_key", sa.String(length=160), nullable=False),
        sa.Column("title", sa.String(length=500), nullable=False),
        sa.Column("framework", sa.String(length=20), nullable=False),
        sa.Column("jurisdiction", sa.String(length=160), nullable=False),
        sa.Column("document_type", sa.String(length=40), nullable=False),
        sa.Column("source_id", sa.String(length=160), nullable=False),
        sa.Column("official_url", sa.String(length=2048), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_regulatory_documents")),
        sa.UniqueConstraint("document_key", name="uq_regulatory_documents_document_key"),
    )
    op.create_index(op.f("ix_regulatory_documents_framework"), "regulatory_documents", ["framework"], unique=False)
    op.create_index(op.f("ix_regulatory_documents_source_id"), "regulatory_documents", ["source_id"], unique=False)
    op.create_table(
        "regulatory_document_versions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("document_id", sa.UUID(), nullable=False),
        sa.Column("version_label", sa.String(length=200), nullable=False),
        sa.Column("publication_date", sa.Date(), nullable=True),
        sa.Column("effective_from", sa.Date(), nullable=True),
        sa.Column("effective_to", sa.Date(), nullable=True),
        sa.Column("retrieved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("source_url", sa.String(length=2048), nullable=False),
        sa.Column("content_checksum", sa.String(length=128), nullable=False),
        sa.Column("source_language", sa.String(length=32), nullable=False),
        sa.Column("extraction_status", sa.String(length=40), nullable=False),
        sa.Column("is_consolidated", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("supersedes_version_id", sa.UUID(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["document_id"], ["regulatory_documents.id"], name=op.f("fk_regulatory_document_versions_document_id_regulatory_documents"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["document_id", "supersedes_version_id"], ["regulatory_document_versions.document_id", "regulatory_document_versions.id"], name="fk_regulatory_document_versions_supersedes_same_document", ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_regulatory_document_versions")),
        sa.UniqueConstraint("document_id", "content_checksum", name="uq_regulatory_document_versions_document_checksum"),
        sa.UniqueConstraint("document_id", "version_label", name="uq_regulatory_document_versions_document_label"),
        sa.UniqueConstraint("document_id", "id", name="uq_regulatory_document_versions_document_id_id"),
    )
    op.create_index(op.f("ix_regulatory_document_versions_document_id"), "regulatory_document_versions", ["document_id"], unique=False)
    op.create_index(op.f("ix_regulatory_document_versions_effective_from"), "regulatory_document_versions", ["effective_from"], unique=False)
    op.create_index(op.f("ix_regulatory_document_versions_effective_to"), "regulatory_document_versions", ["effective_to"], unique=False)
    op.create_table(
        "regulatory_chunks",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("document_version_id", sa.UUID(), nullable=False),
        sa.Column("rule_id", sa.String(length=120), nullable=True),
        sa.Column("provision_type", sa.String(length=40), nullable=False),
        sa.Column("provision_reference", sa.String(length=240), nullable=False),
        sa.Column("parent_chunk_id", sa.UUID(), nullable=True),
        sa.Column("original_text", sa.Text(), nullable=False),
        sa.Column("normalized_text", sa.Text(), nullable=True),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("page_number", sa.Integer(), nullable=True),
        sa.Column("paragraph_reference", sa.String(length=240), nullable=True),
        sa.Column("content_checksum", sa.String(length=128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["document_version_id"], ["regulatory_document_versions.id"], name=op.f("fk_regulatory_chunks_document_version_id_regulatory_document_versions"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["parent_chunk_id"], ["regulatory_chunks.id"], name=op.f("fk_regulatory_chunks_parent_chunk_id_regulatory_chunks"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_regulatory_chunks")),
        sa.UniqueConstraint("document_version_id", "chunk_index", name="uq_regulatory_chunks_version_index"),
    )
    op.create_index(op.f("ix_regulatory_chunks_document_version_id"), "regulatory_chunks", ["document_version_id"], unique=False)
    op.create_index(op.f("ix_regulatory_chunks_parent_chunk_id"), "regulatory_chunks", ["parent_chunk_id"], unique=False)
    op.create_index(op.f("ix_regulatory_chunks_provision_reference"), "regulatory_chunks", ["provision_reference"], unique=False)
    op.create_index(op.f("ix_regulatory_chunks_rule_id"), "regulatory_chunks", ["rule_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_regulatory_chunks_rule_id"), table_name="regulatory_chunks")
    op.drop_index(op.f("ix_regulatory_chunks_provision_reference"), table_name="regulatory_chunks")
    op.drop_index(op.f("ix_regulatory_chunks_parent_chunk_id"), table_name="regulatory_chunks")
    op.drop_index(op.f("ix_regulatory_chunks_document_version_id"), table_name="regulatory_chunks")
    op.drop_table("regulatory_chunks")
    op.drop_index(op.f("ix_regulatory_document_versions_effective_to"), table_name="regulatory_document_versions")
    op.drop_index(op.f("ix_regulatory_document_versions_effective_from"), table_name="regulatory_document_versions")
    op.drop_index(op.f("ix_regulatory_document_versions_document_id"), table_name="regulatory_document_versions")
    op.drop_table("regulatory_document_versions")
    op.drop_index(op.f("ix_regulatory_documents_source_id"), table_name="regulatory_documents")
    op.drop_index(op.f("ix_regulatory_documents_framework"), table_name="regulatory_documents")
    op.drop_table("regulatory_documents")
