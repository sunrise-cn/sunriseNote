"""add notebook_id to episode

Revision ID: 5cacdff71fcd
Revises: e6609e4485ac
Create Date: 2026-07-22 16:30:00.000000

Adds a nullable ``notebook_id`` column to the ``episode`` table so podcast
episodes can be attributed to the notebook they were generated from.

The column is intentionally nullable and no historical data is backfilled:
episodes generated before this migration keep ``notebook_id = NULL``
(= unassociated / visible from every notebook in the Studio UI).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5cacdff71fcd'
down_revision: Union[str, None] = 'e6609e4485ac'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('episode', sa.Column('notebook_id', sa.Text(), nullable=True))
    op.create_index('ix_episode_notebook_id', 'episode', ['notebook_id'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_episode_notebook_id', table_name='episode')
    op.drop_column('episode', 'notebook_id')
