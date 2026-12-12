"""snapshot supplier gstin on invoices

Revision ID: 05915ba39e2c
Revises: f440c7469e90
Create Date: 2026-12-12 16:11:28.221741

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "05915ba39e2c"
down_revision: str | Sequence[str] | None = "f440c7469e90"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add invoices.supplier_gstin and backfill it from each owner's business profile."""
    op.add_column(
        "invoices", sa.Column("supplier_gstin", sa.String(length=15), nullable=True)
    )
    op.execute(
        """
        UPDATE invoices AS i
        SET supplier_gstin = bp.gstin
        FROM business_profiles AS bp
        WHERE bp.user_id = i.user_id
        """
    )


def downgrade() -> None:
    """Drop invoices.supplier_gstin."""
    op.drop_column("invoices", "supplier_gstin")
