"""add_uuid_defaults

Revision ID: e6609e4485ac
Revises: b08afa18ccf0
Create Date: 2026-07-14 01:00:09.071173

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e6609e4485ac'
down_revision: Union[str, None] = 'b08afa18ccf0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


_TABLES_WITH_UUID_PK = [
    "artifact",
    "chat_session",
    "command",
    "credential",
    "default_models",
    "episode",
    "episode_profile",
    "model",
    "note",
    "notebook",
    "provider_configs",
    "reference",
    "refers_to",
    "source",
    "source_embedding",
    "source_insight",
    "speaker_profile",
    "transformation",
]


def upgrade() -> None:
    """Add defaults to primary-key columns missing a server default.

    The initial PostgreSQL baseline migration created most UUID primary keys
    without a server default.  This means raw SQL INSERT statements that omit
    the id column (e.g. create_insight_command) fail with a not-null violation.
    Singleton tables with text primary keys also need their fixed default so
    ORM upserts work on a fresh database.  Adding the defaults at the database
    level lets both ORM and raw SQL inserts work.

    Explicit ``ALTER TABLE ... ALTER COLUMN ... SET DEFAULT`` statements are used
    because ``op.alter_column(server_default=...)`` is not always rendered by the
    PostgreSQL dialect for existing UUID columns.
    """
    for table in _TABLES_WITH_UUID_PK:
        op.execute(
            sa.text(
                f'ALTER TABLE {table} ALTER COLUMN id SET DEFAULT gen_random_uuid()'
            )
        )

    # Singleton configuration tables use text primary keys with fixed values.
    op.execute(
        sa.text(
            "ALTER TABLE content_settings ALTER COLUMN id SET DEFAULT 'sunrise_note:content_settings'"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE default_prompts ALTER COLUMN id SET DEFAULT 'sunrise_note:default_prompts'"
        )
    )


def downgrade() -> None:
    for table in _TABLES_WITH_UUID_PK:
        op.execute(sa.text(f"ALTER TABLE {table} ALTER COLUMN id DROP DEFAULT"))

    op.execute(
        sa.text("ALTER TABLE content_settings ALTER COLUMN id DROP DEFAULT")
    )
    op.execute(
        sa.text("ALTER TABLE default_prompts ALTER COLUMN id DROP DEFAULT")
    )
