"""SQLAlchemy 2.0 declarative models for the PostgreSQL + pgvector backend.

This module defines the SQLAlchemy models that map to the PostgreSQL schema
managed by Alembic in ``sunrise_note/database/migrations_pg`` and the domain
models in ``sunrise_note/domain`` and ``sunrise_note/ai``.

It is intentionally data-only: no business logic, repository behavior, or
database-engine compatibility code lives here.
"""

import os
import uuid
from datetime import datetime
from typing import Any, Optional

import sqlalchemy as sa
from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

EMBEDDING_DIMENSION = int(os.getenv("EMBEDDING_DIMENSION", "1536"))

# pgvector HNSW indexes support at most 2000 dimensions; larger embedding
# columns are left unindexed (vector search still works, just slower).
HNSW_MAX_DIMENSIONS = 2000


def _hnsw_embedding_index(name: str) -> tuple:
    """Return an HNSW index on the embedding column, or nothing if the
    configured EMBEDDING_DIMENSION exceeds pgvector's HNSW limit."""
    if EMBEDDING_DIMENSION > HNSW_MAX_DIMENSIONS:
        return ()
    return (
        Index(
            name,
            "embedding",
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )


def _generate_uuid() -> uuid.UUID:
    """Return a UUIDv7 when possible, falling back to stdlib UUIDv4."""
    try:
        from uuid_utils import uuid7

        return uuid.UUID(str(uuid7()))
    except Exception:
        try:
            from uuid_extensions import uuid7  # type: ignore[import-untyped]

            return uuid.UUID(str(uuid7()))
        except Exception:
            return uuid.uuid4()


class Base(DeclarativeBase):
    """Shared declarative base for all PostgreSQL models."""

    type_annotation_map = {
        datetime: sa.DateTime(timezone=True),
    }


def get_model_by_table_name(table_name: str) -> Optional[type[Base]]:
    """Return the model class registered for ``table_name``, if any."""
    for mapper in Base.registry.mappers:
        cls = mapper.class_
        if getattr(cls, "__tablename__", None) == table_name:
            return cls
    return None


# ---------------------------------------------------------------------------
# Core entity tables
# ---------------------------------------------------------------------------


class Notebook(Base):
    __tablename__ = "notebook"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    name: Mapped[Optional[str]] = mapped_column(sa.Text)
    description: Mapped[Optional[str]] = mapped_column(sa.Text)
    archived: Mapped[bool] = mapped_column(sa.Boolean, default=False)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    sources: Mapped[list["Source"]] = relationship(
        secondary="reference",
        back_populates="notebooks",
    )
    notes: Mapped[list["Note"]] = relationship(
        secondary="artifact",
        back_populates="notebooks",
    )
    chat_sessions: Mapped[list["ChatSession"]] = relationship(
        secondary="refers_to",
        primaryjoin="Notebook.id == RefersTo.notebook_id",
        secondaryjoin="ChatSession.id == RefersTo.chat_session_id",
        back_populates="notebooks",
        overlaps="chat_sessions",
    )


class Source(Base):
    __tablename__ = "source"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    asset: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    title: Mapped[Optional[str]] = mapped_column(sa.Text)
    topics: Mapped[Optional[list[str]]] = mapped_column(JSONB)
    full_text: Mapped[Optional[str]] = mapped_column(sa.Text)
    command: Mapped[Optional[str]] = mapped_column(sa.Text)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    notebooks: Mapped[list["Notebook"]] = relationship(
        secondary="reference",
        back_populates="sources",
    )
    chat_sessions: Mapped[list["ChatSession"]] = relationship(
        secondary="refers_to",
        primaryjoin="Source.id == RefersTo.source_id",
        secondaryjoin="ChatSession.id == RefersTo.chat_session_id",
        back_populates="sources",
        overlaps="chat_sessions",
    )
    embeddings: Mapped[list["SourceEmbedding"]] = relationship(
        back_populates="source",
        cascade="all, delete-orphan",
    )
    insights: Mapped[list["SourceInsight"]] = relationship(
        back_populates="source",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("idx_source_title_fts", sa.text("to_tsvector('english', title)"), postgresql_using="gin"),
        Index("idx_source_full_text_fts", sa.text("to_tsvector('english', full_text)"), postgresql_using="gin"),
    )


class SourceEmbedding(Base):
    __tablename__ = "source_embedding"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    source_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("source.id", ondelete="CASCADE"),
        index=True,
    )
    order: Mapped[int] = mapped_column(sa.Integer)
    content: Mapped[str] = mapped_column(sa.Text)
    embedding: Mapped[Any] = mapped_column(Vector(EMBEDDING_DIMENSION))
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    source: Mapped["Source"] = relationship(back_populates="embeddings")

    __table_args__ = (
        Index(
            "idx_source_embedding_content_fts",
            sa.text("to_tsvector('english', content)"),
            postgresql_using="gin",
        ),
        *_hnsw_embedding_index("idx_source_embedding_hnsw"),
    )


class SourceInsight(Base):
    __tablename__ = "source_insight"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    source_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("source.id", ondelete="CASCADE"),
        index=True,
    )
    insight_type: Mapped[str] = mapped_column(sa.Text)
    content: Mapped[str] = mapped_column(sa.Text)
    embedding: Mapped[Optional[Any]] = mapped_column(
        Vector(EMBEDDING_DIMENSION), nullable=True
    )
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    source: Mapped["Source"] = relationship(back_populates="insights")

    __table_args__ = (
        Index(
            "idx_source_insight_content_fts",
            sa.text("to_tsvector('english', content)"),
            postgresql_using="gin",
        ),
        *_hnsw_embedding_index("idx_source_insight_hnsw"),
    )


class Note(Base):
    __tablename__ = "note"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    title: Mapped[Optional[str]] = mapped_column(sa.Text)
    summary: Mapped[Optional[str]] = mapped_column(sa.Text)
    note_type: Mapped[Optional[str]] = mapped_column(sa.Text)
    content: Mapped[Optional[str]] = mapped_column(sa.Text)
    embedding: Mapped[Optional[Any]] = mapped_column(
        Vector(EMBEDDING_DIMENSION), nullable=True
    )
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    notebooks: Mapped[list["Notebook"]] = relationship(
        secondary="artifact",
        back_populates="notes",
    )

    __table_args__ = (
        Index("idx_note_title_fts", sa.text("to_tsvector('english', title)"), postgresql_using="gin"),
        Index("idx_note_content_fts", sa.text("to_tsvector('english', content)"), postgresql_using="gin"),
        *_hnsw_embedding_index("idx_note_embedding_hnsw"),
    )


class ChatSession(Base):
    __tablename__ = "chat_session"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    title: Mapped[Optional[str]] = mapped_column(sa.Text)
    model_override: Mapped[Optional[str]] = mapped_column(sa.Text)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    notebooks: Mapped[list["Notebook"]] = relationship(
        secondary="refers_to",
        back_populates="chat_sessions",
        overlaps="chat_sessions",
    )
    sources: Mapped[list["Source"]] = relationship(
        secondary="refers_to",
        back_populates="chat_sessions",
        overlaps="chat_sessions,notebooks",
    )


class Model(Base):
    __tablename__ = "model"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    name: Mapped[str] = mapped_column(sa.Text)
    provider: Mapped[str] = mapped_column(sa.Text)
    type: Mapped[str] = mapped_column(sa.Text)
    credential: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("credential.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    credential_rel: Mapped[Optional["Credential"]] = relationship(back_populates="models")


class Credential(Base):
    __tablename__ = "credential"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    name: Mapped[str] = mapped_column(sa.Text)
    provider: Mapped[str] = mapped_column(sa.Text, index=True)
    modalities: Mapped[list[str]] = mapped_column(JSONB, default=list)
    api_key: Mapped[Optional[str]] = mapped_column(sa.Text)
    base_url: Mapped[Optional[str]] = mapped_column(sa.Text)
    endpoint: Mapped[Optional[str]] = mapped_column(sa.Text)
    api_version: Mapped[Optional[str]] = mapped_column(sa.Text)
    endpoint_llm: Mapped[Optional[str]] = mapped_column(sa.Text)
    endpoint_embedding: Mapped[Optional[str]] = mapped_column(sa.Text)
    endpoint_stt: Mapped[Optional[str]] = mapped_column(sa.Text)
    endpoint_tts: Mapped[Optional[str]] = mapped_column(sa.Text)
    project: Mapped[Optional[str]] = mapped_column(sa.Text)
    location: Mapped[Optional[str]] = mapped_column(sa.Text)
    credentials_path: Mapped[Optional[str]] = mapped_column(sa.Text)
    config: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    models: Mapped[list["Model"]] = relationship(back_populates="credential_rel")


class Transformation(Base):
    __tablename__ = "transformation"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    name: Mapped[str] = mapped_column(sa.Text)
    title: Mapped[str] = mapped_column(sa.Text)
    description: Mapped[str] = mapped_column(sa.Text)
    prompt: Mapped[str] = mapped_column(sa.Text)
    apply_default: Mapped[bool] = mapped_column(sa.Boolean, default=False)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


# ---------------------------------------------------------------------------
# Podcast tables
# ---------------------------------------------------------------------------


class EpisodeProfile(Base):
    __tablename__ = "episode_profile"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    name: Mapped[str] = mapped_column(sa.Text, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(sa.Text)
    speaker_config: Mapped[str] = mapped_column(sa.Text)
    outline_provider: Mapped[Optional[str]] = mapped_column(sa.Text)
    outline_model: Mapped[Optional[str]] = mapped_column(sa.Text)
    transcript_provider: Mapped[Optional[str]] = mapped_column(sa.Text)
    transcript_model: Mapped[Optional[str]] = mapped_column(sa.Text)
    outline_llm: Mapped[Optional[str]] = mapped_column(sa.Text)
    transcript_llm: Mapped[Optional[str]] = mapped_column(sa.Text)
    language: Mapped[Optional[str]] = mapped_column(sa.Text)
    default_briefing: Mapped[str] = mapped_column(sa.Text)
    num_segments: Mapped[int] = mapped_column(sa.Integer, default=5)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class SpeakerProfile(Base):
    __tablename__ = "speaker_profile"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    name: Mapped[str] = mapped_column(sa.Text, unique=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(sa.Text)
    tts_provider: Mapped[Optional[str]] = mapped_column(sa.Text)
    tts_model: Mapped[Optional[str]] = mapped_column(sa.Text)
    voice_model: Mapped[Optional[str]] = mapped_column(sa.Text)
    speakers: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class Episode(Base):
    __tablename__ = "episode"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    name: Mapped[str] = mapped_column(sa.Text)
    briefing: Mapped[Optional[str]] = mapped_column(sa.Text)
    episode_profile: Mapped[dict[str, Any]] = mapped_column(JSONB)
    speaker_profile: Mapped[dict[str, Any]] = mapped_column(JSONB)
    transcript: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    outline: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    command: Mapped[Optional[str]] = mapped_column(sa.Text, index=True)
    content: Mapped[Optional[str]] = mapped_column(sa.Text)
    audio_file: Mapped[Optional[str]] = mapped_column(sa.Text)
    notebook_id: Mapped[Optional[str]] = mapped_column(sa.Text, index=True)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


# ---------------------------------------------------------------------------
# Junction tables (many-to-many relations)
# ---------------------------------------------------------------------------


class Reference(Base):
    """Many-to-many link between sources and notebooks."""

    __tablename__ = "reference"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    source_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("source.id", ondelete="CASCADE"),
        index=True,
    )
    notebook_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("notebook.id", ondelete="CASCADE"),
        index=True,
    )
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint("source_id", "notebook_id", name="uq_reference_source_notebook"),
    )


class Artifact(Base):
    """Many-to-many link between notes and notebooks."""

    __tablename__ = "artifact"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    note_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("note.id", ondelete="CASCADE"),
        index=True,
    )
    notebook_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("notebook.id", ondelete="CASCADE"),
        index=True,
    )
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint("note_id", "notebook_id", name="uq_artifact_note_notebook"),
    )


class RefersTo(Base):
    """Link from a chat session to either a notebook or a source (not both)."""

    __tablename__ = "refers_to"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    chat_session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("chat_session.id", ondelete="CASCADE"),
        index=True,
    )
    notebook_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("notebook.id", ondelete="CASCADE"),
        index=True,
        nullable=True,
    )
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("source.id", ondelete="CASCADE"),
        index=True,
        nullable=True,
    )
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )

    __table_args__ = (
        CheckConstraint(
            "(notebook_id IS NOT NULL AND source_id IS NULL) OR (notebook_id IS NULL AND source_id IS NOT NULL)",
            name="chk_refers_to_exactly_one_target",
        ),
        UniqueConstraint(
            "chat_session_id",
            "notebook_id",
            name="uq_refers_to_chat_notebook",
        ),
        UniqueConstraint(
            "chat_session_id",
            "source_id",
            name="uq_refers_to_chat_source",
        ),
    )


# ---------------------------------------------------------------------------
# Singleton configuration tables
# ---------------------------------------------------------------------------


class DefaultModels(Base):
    __tablename__ = "default_models"

    id: Mapped[str] = mapped_column(
        sa.Text,
        primary_key=True,
        default="sunrise_note:default_models",
    )
    data: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class ProviderConfigs(Base):
    __tablename__ = "provider_configs"

    id: Mapped[str] = mapped_column(
        sa.Text,
        primary_key=True,
        default="sunrise_note:provider_configs",
    )
    data: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class DefaultPrompts(Base):
    __tablename__ = "default_prompts"

    id: Mapped[str] = mapped_column(
        sa.Text,
        primary_key=True,
        default="sunrise_note:default_prompts",
    )
    data: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class ContentSettings(Base):
    __tablename__ = "content_settings"

    id: Mapped[str] = mapped_column(
        sa.Text,
        primary_key=True,
        default="sunrise_note:content_settings",
    )
    data: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class Command(Base):
    """Lightweight job queue backed by PostgreSQL (pg_commands)."""

    __tablename__ = "command"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=_generate_uuid,
    )
    app: Mapped[str] = mapped_column(sa.Text, nullable=False)
    command: Mapped[str] = mapped_column(sa.Text, nullable=False)
    args: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    context: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(
        sa.Text, nullable=False, default="queued"
    )
    result: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB)
    error_message: Mapped[Optional[str]] = mapped_column(sa.Text)
    created: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=func.now()
    )
    updated: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    __table_args__ = (
        Index("ix_command_status", "status"),
        Index("ix_command_app_command", "app", "command"),
    )
