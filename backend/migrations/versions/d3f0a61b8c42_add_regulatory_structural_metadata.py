"""Add version-scoped provision structure and chunk metadata.

Revision ID: d3f0a61b8c42
Revises: b718c510d974
Create Date: 2026-12-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "d3f0a61b8c42"
down_revision: Union[str, None] = "b718c510d974"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "regulatory_provisions",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("document_version_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("parent_provision_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("provision_reference", sa.String(length=240), nullable=False),
        sa.Column("provision_type", sa.String(length=40), nullable=False),
        sa.Column("ordinal", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "parent_provision_id IS NULL OR parent_provision_id <> id",
            name="ck_regulatory_provisions_not_own_parent",
        ),
        sa.ForeignKeyConstraint(
            ["document_version_id"], ["regulatory_document_versions.id"],
            name="fk_reg_provisions_version",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["document_version_id", "parent_provision_id"],
            ["regulatory_provisions.document_version_id", "regulatory_provisions.id"],
            name="fk_reg_provisions_parent_version",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_regulatory_provisions"),
        sa.UniqueConstraint(
            "document_version_id", "id", name="uq_regulatory_provisions_version_id_id",
        ),
        sa.UniqueConstraint(
            "document_version_id", "ordinal", name="uq_regulatory_provisions_version_ordinal",
        ),
    )
    op.create_index(
        "ix_regulatory_provisions_document_version_id", "regulatory_provisions",
        ["document_version_id"], unique=False,
    )
    op.create_index(
        "ix_regulatory_provisions_version_parent_ordinal", "regulatory_provisions",
        ["document_version_id", "parent_provision_id", "ordinal"], unique=False,
    )
    op.create_index(
        "ix_regulatory_provisions_version_reference", "regulatory_provisions",
        ["document_version_id", "provision_reference"], unique=False,
    )

    op.add_column("regulatory_chunks", sa.Column("provision_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("regulatory_chunks", sa.Column("continuation_of_chunk_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("regulatory_chunks", sa.Column("quality_status", sa.String(length=40), nullable=True))
    op.add_column("regulatory_chunks", sa.Column("quality_warnings", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.create_foreign_key(
        "fk_regulatory_chunks_provision_id_regulatory_provisions", "regulatory_chunks", "regulatory_provisions",
        ["provision_id"], ["id"], ondelete="SET NULL",
    )
    op.create_foreign_key(
        "fk_regulatory_chunks_continuation_of_chunk_id_regulatory_chunks", "regulatory_chunks", "regulatory_chunks",
        ["continuation_of_chunk_id"], ["id"], ondelete="SET NULL",
    )
    op.create_index("ix_regulatory_chunks_provision_id", "regulatory_chunks", ["provision_id"], unique=False)
    op.create_index(
        "ix_regulatory_chunks_continuation_of_chunk_id", "regulatory_chunks", ["continuation_of_chunk_id"], unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_regulatory_chunks_continuation_of_chunk_id", table_name="regulatory_chunks")
    op.drop_index("ix_regulatory_chunks_provision_id", table_name="regulatory_chunks")
    op.drop_constraint(
        "fk_regulatory_chunks_continuation_of_chunk_id_regulatory_chunks", "regulatory_chunks", type_="foreignkey",
    )
    op.drop_constraint(
        "fk_regulatory_chunks_provision_id_regulatory_provisions", "regulatory_chunks", type_="foreignkey",
    )
    op.drop_column("regulatory_chunks", "quality_warnings")
    op.drop_column("regulatory_chunks", "quality_status")
    op.drop_column("regulatory_chunks", "continuation_of_chunk_id")
    op.drop_column("regulatory_chunks", "provision_id")
    op.drop_index("ix_regulatory_provisions_version_reference", table_name="regulatory_provisions")
    op.drop_index("ix_regulatory_provisions_version_parent_ordinal", table_name="regulatory_provisions")
    op.drop_index("ix_regulatory_provisions_document_version_id", table_name="regulatory_provisions")
    op.drop_table("regulatory_provisions")
