"""initial

Revision ID: 0001
Revises:
Create Date: 2024-01-01 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "generated_images",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("arabic_word", sa.Text, nullable=False, index=True),
        sa.Column("entries_json", sa.Text, nullable=False),
        sa.Column("full_prompt", sa.Text, nullable=False),
        sa.Column("image_base64", sa.Text, nullable=False),
        sa.Column("status", sa.String(20), nullable=False, default="draft"),
        sa.Column("review_notes", sa.Text, nullable=True),
        sa.Column("s3_keys", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("generated_images")
