"""baseline schema

Revision ID: 5c940cfd1e33
Revises:
Create Date: 2026-07-13 22:24:32.287715

"""

import os
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects import postgresql

EMBEDDING_DIMENSION = int(os.getenv("EMBEDDING_DIMENSION", "1536"))

# pgvector HNSW indexes support at most 2000 dimensions; larger embedding
# columns are left unindexed (vector search still works, just slower).
HNSW_MAX_DIMENSIONS = 2000

# revision identifiers, used by Alembic.
revision: str = "5c940cfd1e33"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    op.create_table(
        "chat_session",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("model_override", sa.Text(), nullable=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_table(
        "content_settings",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("data", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_table(
        "credential",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("provider", sa.Text(), nullable=False),
        sa.Column(
            "modalities", postgresql.JSONB(astext_type=sa.Text()), nullable=False
        ),
        sa.Column("api_key", sa.Text(), nullable=True),
        sa.Column("base_url", sa.Text(), nullable=True),
        sa.Column("endpoint", sa.Text(), nullable=True),
        sa.Column("api_version", sa.Text(), nullable=True),
        sa.Column("endpoint_llm", sa.Text(), nullable=True),
        sa.Column("endpoint_embedding", sa.Text(), nullable=True),
        sa.Column("endpoint_stt", sa.Text(), nullable=True),
        sa.Column("endpoint_tts", sa.Text(), nullable=True),
        sa.Column("project", sa.Text(), nullable=True),
        sa.Column("location", sa.Text(), nullable=True),
        sa.Column("credentials_path", sa.Text(), nullable=True),
        sa.Column("config", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_credential_provider"),
        "credential",
        ["provider"],
        unique=False,
        if_not_exists=True,
    )
    op.create_table(
        "default_models",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("data", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_table(
        "default_prompts",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("data", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_table(
        "episode",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("briefing", sa.Text(), nullable=True),
        sa.Column(
            "episode_profile", postgresql.JSONB(astext_type=sa.Text()), nullable=False
        ),
        sa.Column(
            "speaker_profile", postgresql.JSONB(astext_type=sa.Text()), nullable=False
        ),
        sa.Column("transcript", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("outline", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("command", sa.Text(), nullable=True),
        sa.Column("content", sa.Text(), nullable=True),
        sa.Column("audio_file", sa.Text(), nullable=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_episode_command"),
        "episode",
        ["command"],
        unique=False,
        if_not_exists=True,
    )
    op.create_table(
        "episode_profile",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("speaker_config", sa.Text(), nullable=False),
        sa.Column("outline_provider", sa.Text(), nullable=True),
        sa.Column("outline_model", sa.Text(), nullable=True),
        sa.Column("transcript_provider", sa.Text(), nullable=True),
        sa.Column("transcript_model", sa.Text(), nullable=True),
        sa.Column("outline_llm", sa.Text(), nullable=True),
        sa.Column("transcript_llm", sa.Text(), nullable=True),
        sa.Column("language", sa.Text(), nullable=True),
        sa.Column("default_briefing", sa.Text(), nullable=False),
        sa.Column("num_segments", sa.Integer(), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_episode_profile_name"),
        "episode_profile",
        ["name"],
        unique=True,
        if_not_exists=True,
    )
    op.create_table(
        "note",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("note_type", sa.Text(), nullable=True),
        sa.Column("content", sa.Text(), nullable=True),
        sa.Column("embedding", Vector(EMBEDDING_DIMENSION), nullable=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "idx_note_content_fts",
        "note",
        [sa.literal_column("to_tsvector('english', content)")],
        unique=False,
        postgresql_using="gin",
        if_not_exists=True,
    )
    if EMBEDDING_DIMENSION <= HNSW_MAX_DIMENSIONS:
        op.create_index(
            "idx_note_embedding_hnsw",
            "note",
            ["embedding"],
            unique=False,
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
            if_not_exists=True,
        )
    op.create_index(
        "idx_note_title_fts",
        "note",
        [sa.literal_column("to_tsvector('english', title)")],
        unique=False,
        postgresql_using="gin",
        if_not_exists=True,
    )
    op.create_table(
        "notebook",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("archived", sa.Boolean(), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_table(
        "provider_configs",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("data", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_table(
        "source",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("asset", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("topics", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("full_text", sa.Text(), nullable=True),
        sa.Column("command", sa.Text(), nullable=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "idx_source_full_text_fts",
        "source",
        [sa.literal_column("to_tsvector('english', full_text)")],
        unique=False,
        postgresql_using="gin",
        if_not_exists=True,
    )
    op.create_index(
        "idx_source_title_fts",
        "source",
        [sa.literal_column("to_tsvector('english', title)")],
        unique=False,
        postgresql_using="gin",
        if_not_exists=True,
    )
    op.create_table(
        "speaker_profile",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("tts_provider", sa.Text(), nullable=True),
        sa.Column("tts_model", sa.Text(), nullable=True),
        sa.Column("voice_model", sa.Text(), nullable=True),
        sa.Column("speakers", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_speaker_profile_name"),
        "speaker_profile",
        ["name"],
        unique=True,
        if_not_exists=True,
    )
    op.create_table(
        "transformation",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("apply_default", sa.Boolean(), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_table(
        "artifact",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("note_id", sa.UUID(), nullable=False),
        sa.Column("notebook_id", sa.UUID(), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["note_id"], ["note.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["notebook_id"], ["notebook.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "note_id", "notebook_id", name="uq_artifact_note_notebook"
        ),
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_artifact_note_id"),
        "artifact",
        ["note_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_artifact_notebook_id"),
        "artifact",
        ["notebook_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_table(
        "model",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("provider", sa.Text(), nullable=False),
        sa.Column("type", sa.Text(), nullable=False),
        sa.Column("credential", sa.UUID(), nullable=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["credential"], ["credential.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_model_credential"),
        "model",
        ["credential"],
        unique=False,
        if_not_exists=True,
    )
    op.create_table(
        "reference",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("source_id", sa.UUID(), nullable=False),
        sa.Column("notebook_id", sa.UUID(), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["notebook_id"], ["notebook.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["source_id"], ["source.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "source_id", "notebook_id", name="uq_reference_source_notebook"
        ),
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_reference_notebook_id"),
        "reference",
        ["notebook_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_reference_source_id"),
        "reference",
        ["source_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_table(
        "refers_to",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("chat_session_id", sa.UUID(), nullable=False),
        sa.Column("notebook_id", sa.UUID(), nullable=True),
        sa.Column("source_id", sa.UUID(), nullable=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "(notebook_id IS NOT NULL AND source_id IS NULL) OR (notebook_id IS NULL AND source_id IS NOT NULL)",
            name="chk_refers_to_exactly_one_target",
        ),
        sa.ForeignKeyConstraint(
            ["chat_session_id"], ["chat_session.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["notebook_id"], ["notebook.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["source_id"], ["source.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "chat_session_id", "notebook_id", name="uq_refers_to_chat_notebook"
        ),
        sa.UniqueConstraint(
            "chat_session_id", "source_id", name="uq_refers_to_chat_source"
        ),
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_refers_to_chat_session_id"),
        "refers_to",
        ["chat_session_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_refers_to_notebook_id"),
        "refers_to",
        ["notebook_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        op.f("ix_refers_to_source_id"),
        "refers_to",
        ["source_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_table(
        "source_embedding",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("source_id", sa.UUID(), nullable=False),
        sa.Column("order", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(EMBEDDING_DIMENSION), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["source_id"], ["source.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "idx_source_embedding_content_fts",
        "source_embedding",
        [sa.literal_column("to_tsvector('english', content)")],
        unique=False,
        postgresql_using="gin",
        if_not_exists=True,
    )
    if EMBEDDING_DIMENSION <= HNSW_MAX_DIMENSIONS:
        op.create_index(
            "idx_source_embedding_hnsw",
            "source_embedding",
            ["embedding"],
            unique=False,
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
            if_not_exists=True,
        )
    op.create_index(
        op.f("ix_source_embedding_source_id"),
        "source_embedding",
        ["source_id"],
        unique=False,
        if_not_exists=True,
    )
    op.create_table(
        "source_insight",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("source_id", sa.UUID(), nullable=False),
        sa.Column("insight_type", sa.Text(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(EMBEDDING_DIMENSION), nullable=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["source_id"], ["source.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index(
        "idx_source_insight_content_fts",
        "source_insight",
        [sa.literal_column("to_tsvector('english', content)")],
        unique=False,
        postgresql_using="gin",
        if_not_exists=True,
    )
    if EMBEDDING_DIMENSION <= HNSW_MAX_DIMENSIONS:
        op.create_index(
            "idx_source_insight_hnsw",
            "source_insight",
            ["embedding"],
            unique=False,
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
            if_not_exists=True,
        )
    op.create_index(
        op.f("ix_source_insight_source_id"),
        "source_insight",
        ["source_id"],
        unique=False,
        if_not_exists=True,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_source_insight_source_id"),
        table_name="source_insight",
        if_exists=True,
    )
    op.drop_index(
        "idx_source_insight_hnsw",
        table_name="source_insight",
        postgresql_using="hnsw",
        postgresql_ops={"embedding": "vector_cosine_ops"},
        if_exists=True,
    )
    op.drop_index(
        "idx_source_insight_content_fts",
        table_name="source_insight",
        postgresql_using="gin",
        if_exists=True,
    )
    op.drop_table("source_insight", if_exists=True)
    op.drop_index(
        op.f("ix_source_embedding_source_id"),
        table_name="source_embedding",
        if_exists=True,
    )
    op.drop_index(
        "idx_source_embedding_hnsw",
        table_name="source_embedding",
        postgresql_using="hnsw",
        postgresql_ops={"embedding": "vector_cosine_ops"},
        if_exists=True,
    )
    op.drop_index(
        "idx_source_embedding_content_fts",
        table_name="source_embedding",
        postgresql_using="gin",
        if_exists=True,
    )
    op.drop_table("source_embedding", if_exists=True)
    op.drop_index(
        op.f("ix_refers_to_source_id"), table_name="refers_to", if_exists=True
    )
    op.drop_index(
        op.f("ix_refers_to_notebook_id"), table_name="refers_to", if_exists=True
    )
    op.drop_index(
        op.f("ix_refers_to_chat_session_id"), table_name="refers_to", if_exists=True
    )
    op.drop_table("refers_to", if_exists=True)
    op.drop_index(
        op.f("ix_reference_source_id"), table_name="reference", if_exists=True
    )
    op.drop_index(
        op.f("ix_reference_notebook_id"), table_name="reference", if_exists=True
    )
    op.drop_table("reference", if_exists=True)
    op.drop_index(op.f("ix_model_credential"), table_name="model", if_exists=True)
    op.drop_table("model", if_exists=True)
    op.drop_index(
        op.f("ix_artifact_notebook_id"), table_name="artifact", if_exists=True
    )
    op.drop_index(op.f("ix_artifact_note_id"), table_name="artifact", if_exists=True)
    op.drop_table("artifact", if_exists=True)
    op.drop_table("transformation", if_exists=True)
    op.drop_index(
        op.f("ix_speaker_profile_name"), table_name="speaker_profile", if_exists=True
    )
    op.drop_table("speaker_profile", if_exists=True)
    op.drop_index(
        "idx_source_title_fts", table_name="source", postgresql_using="gin", if_exists=True
    )
    op.drop_index(
        "idx_source_full_text_fts",
        table_name="source",
        postgresql_using="gin",
        if_exists=True,
    )
    op.drop_table("source", if_exists=True)
    op.drop_table("provider_configs", if_exists=True)
    op.drop_table("notebook", if_exists=True)
    op.drop_index(
        "idx_note_title_fts", table_name="note", postgresql_using="gin", if_exists=True
    )
    op.drop_index(
        "idx_note_embedding_hnsw",
        table_name="note",
        postgresql_using="hnsw",
        postgresql_ops={"embedding": "vector_cosine_ops"},
        if_exists=True,
    )
    op.drop_index(
        "idx_note_content_fts", table_name="note", postgresql_using="gin", if_exists=True
    )
    op.drop_table("note", if_exists=True)
    op.drop_index(
        op.f("ix_episode_profile_name"), table_name="episode_profile", if_exists=True
    )
    op.drop_table("episode_profile", if_exists=True)
    op.drop_index(op.f("ix_episode_command"), table_name="episode", if_exists=True)
    op.drop_table("episode", if_exists=True)
    op.drop_table("default_prompts", if_exists=True)
    op.drop_table("default_models", if_exists=True)
    op.drop_index(
        op.f("ix_credential_provider"), table_name="credential", if_exists=True
    )
    op.drop_table("credential", if_exists=True)
    op.drop_table("content_settings", if_exists=True)
    op.drop_table("chat_session", if_exists=True)
