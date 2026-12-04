"""Add Gemini embedding storage for regulatory chunks.

Revision ID: b718c510d974
Revises: a23bba3ef78d
Create Date: 2026-12-03
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector


revision: str = "b718c510d974"
down_revision: Union[str, None] = "a23bba3ef78d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("regulatory_chunks", sa.Column("embedding", Vector(768), nullable=True))


def downgrade() -> None:
    op.drop_column("regulatory_chunks", "embedding")
