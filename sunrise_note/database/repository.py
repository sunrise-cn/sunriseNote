"""PostgreSQL repository layer for Sunrise Note.

This module replaces the previous SurrealDB ``AsyncSurreal`` gateway with an
async SQLAlchemy 2.0 / asyncpg backend. The public function signatures are kept
as close as possible to the old ones so that callers can be migrated
incrementally.

Old SurrealDB-specific helpers ``parse_record_ids`` / ``ensure_record_id`` are
kept as thin compatibility shims; new code should treat IDs as plain UUID
strings.
"""

import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Union

import sqlalchemy as sa
from loguru import logger
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy import pool
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from sunrise_note.database.models import Base, get_model_by_table_name


def get_database_url() -> str:
    """Resolve PostgreSQL DSN from environment."""
    url = os.getenv("POSTGRES_URL")
    if url:
        return url

    host = os.getenv("POSTGRES_HOST", "localhost")
    port = os.getenv("POSTGRES_PORT", "5432")
    user = os.getenv("POSTGRES_USER", "sunrise")
    password = os.getenv("POSTGRES_PASSWORD", "sunrise")
    db = os.getenv("POSTGRES_DB", "sunrise_note")
    return f"postgresql+asyncpg://{user}:{password}@{host}:{port}/{db}"


# Lazy async engine and session factory.
_engine = None
_session_maker = None


def _get_engine():
    global _engine
    if _engine is None:
        _engine = create_async_engine(
            get_database_url(),
            echo=os.getenv("SQLALCHEMY_ECHO", "false").lower() == "true",
            future=True,
            poolclass=pool.NullPool,
        )
    return _engine


def _get_session_maker():
    global _session_maker
    if _session_maker is None:
        _session_maker = async_sessionmaker(
            bind=_get_engine(),
            class_=AsyncSession,
            expire_on_commit=False,
        )
    return _session_maker


@asynccontextmanager
async def db_session():
    """Async context manager yielding an :class:`AsyncSession`."""
    session = _get_session_maker()()
    try:
        yield session
        await session.commit()
    except Exception:
        await session.rollback()
        raise
    finally:
        await session.close()


@asynccontextmanager
async def db_connection():
    """Backward-compatible alias that yields an :class:`AsyncSession`."""
    async with db_session() as session:
        yield session


def _coerce_uuid(value: Any) -> Any:
    """Convert UUID-like strings (with optional table prefix) to :class:`uuid.UUID`."""
    if isinstance(value, str):
        raw = _strip_table_prefix(value)
        try:
            return uuid.UUID(raw)
        except ValueError:
            return value
    return value


def _normalize_id(value: Any) -> Optional[uuid.UUID]:
    """Return a UUID from a plain UUID string or an old ``table:uuid`` string."""
    if value is None:
        return None
    if isinstance(value, uuid.UUID):
        return value
    if isinstance(value, str):
        if ":" in value:
            value = value.split(":", 1)[1]
        try:
            return uuid.UUID(value)
        except ValueError:
            return None
    return None


def _coerce_id_for_pk(id_value: Any, pk_col: Any) -> Any:
    """Normalize ``id_value`` according to the primary key column type.

    UUID primary keys accept plain UUIDs, UUID strings, or legacy ``table:uuid``
    strings. Text/string primary keys (e.g. ``default_models.id``) are passed
    through unchanged so singleton records like ``sunrise_note:default_models``
    can be upserted.
    """
    col_type = getattr(pk_col, "type", None)
    is_uuid_pk = isinstance(col_type, sa.UUID) or (
        col_type is not None
        and col_type.__class__.__name__.lower().endswith("uuid")
    )
    if is_uuid_pk:
        normalized = _normalize_id(id_value)
        if normalized is None:
            raise RuntimeError(f"Invalid UUID id: {id_value}")
        return normalized
    if isinstance(id_value, uuid.UUID):
        return str(id_value)
    return id_value


def _strip_table_prefix(value: str) -> str:
    """Return the ID portion of an old ``table:id`` string."""
    if isinstance(value, str) and ":" in value:
        return value.split(":", 1)[1]
    return value


def _model_to_dict(instance: Any) -> Dict[str, Any]:
    """Convert a SQLAlchemy model instance to a plain dict with UUIDs as strings."""
    result: Dict[str, Any] = {}
    for column in sa.inspect(instance.__class__).columns:
        val = getattr(instance, column.key)
        if isinstance(val, uuid.UUID):
            val = str(val)
        result[column.key] = val
    return result


def _is_vector(value: Any) -> bool:
    """Return True if value looks like an embedding vector (list of floats)."""
    if not isinstance(value, list) or not value:
        return False
    return all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in value)


def _coerce_vector(value: Any) -> Any:
    """Convert a Python list-of-floats to a pgvector literal string.

    Raw SQL text() statements do not carry SQLAlchemy type information, so
    asyncpg receives a Python list and fails because the column expects a
    vector (or text representation of one).  Converting to the pgvector text
    format ``[a,b,c]`` lets raw UPDATE/INSERT statements work for the vector
    columns used by notes and insights.
    """
    if _is_vector(value):
        return "[" + ",".join(str(float(v)) for v in value) + "]"
    return value


def _serialize_value(value: Any) -> Any:
    """Recursively make values JSON-friendly (UUIDs -> strings)."""
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, dict):
        return {k: _serialize_value(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_serialize_value(v) for v in value]
    return value


def parse_record_ids(obj: Any) -> Any:
    """Backward-compatible shim: serialize UUIDs found in nested structures."""
    return _serialize_value(obj)


def ensure_record_id(value: Union[str, uuid.UUID, Any]) -> Any:
    """Backward-compatible shim: normalize DB record IDs to UUID strings.

    IDs that belong to a known SQLAlchemy table (e.g. ``source:<uuid>``) are
    stripped to the UUID portion. IDs for non-DB tables (e.g. ``command:<id>``)
    are returned unchanged so that callers like ``source.command`` keep the
    original identifier.
    """
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, str) and ":" in value:
        prefix, rest = value.split(":", 1)
        # Preserve non-DB identifiers such as command:<uuid>; the "command"
        # prefix happens to collide with the command queue table name.
        if prefix == "command" or get_model_by_table_name(prefix) is None:
            return value
        return rest
    return value


async def repo_query(
    query_str: str, vars: Optional[Dict[str, Any]] = None
) -> List[Dict[str, Any]]:
    """Execute a raw SQL query and return a list of row dicts."""
    vars = vars or {}
    # Normalize any UUID-like strings in parameters and convert vector lists to
    # the pgvector text representation so raw SQL statements work with vector
    # columns (e.g. UPDATE note SET embedding = :embedding).
    bound = {k: _coerce_vector(_coerce_uuid(v)) for k, v in vars.items()}

    async with _get_engine().connect() as conn:
        result = await conn.execute(text(query_str), bound)
        if result.returns_rows:
            rows = result.mappings().all()
        else:
            # DML statements (UPDATE/DELETE/INSERT) used through this helper
            # must be committed; otherwise the transaction rolls back when the
            # connection is returned to the pool.
            await conn.commit()
            rows = []
    return parse_record_ids([dict(row) for row in rows])


async def repo_create(table: str, data: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new record in ``table`` and return the created row."""
    model = get_model_by_table_name(table)
    if model is None:
        raise RuntimeError(f"Unknown table: {table}")

    data = dict(data)
    data.pop("id", None)
    data["created"] = data.get("created", datetime.now(timezone.utc))
    data["updated"] = data.get("updated", datetime.now(timezone.utc))

    # Normalize UUID columns (including old table-prefixed record ids).
    for key, value in list(data.items()):
        col = getattr(model, key, None)
        if col is not None:
            col_type = getattr(col, "type", None)
            if isinstance(col_type, sa.UUID):
                data[key] = _coerce_uuid(value)

    table_obj = model.__table__
    stmt = sa.insert(table_obj).values(data).returning(*table_obj.columns)
    async with _get_engine().begin() as conn:
        result = await conn.execute(stmt)
        row = result.mappings().one()
    return parse_record_ids(dict(row))


async def repo_insert(
    table: str, data: List[Dict[str, Any]], ignore_duplicates: bool = False
) -> List[Dict[str, Any]]:
    """Bulk insert records into ``table``."""
    model = get_model_by_table_name(table)
    if model is None:
        raise RuntimeError(f"Unknown table: {table}")
    if not data:
        return []

    table_obj = model.__table__
    now = datetime.now(timezone.utc)
    rows = []
    for item in data:
        row = dict(item)
        row.pop("id", None)
        row.setdefault("created", now)
        row.setdefault("updated", now)
        rows.append(row)

    stmt = insert(table_obj).values(rows)
    if ignore_duplicates:
        stmt = stmt.on_conflict_do_nothing()

    async with _get_engine().begin() as conn:
        result = await conn.execute(stmt)
        if ignore_duplicates:
            return []
        # For returning bulk rows we re-query; returning support varies.
        return []


async def repo_upsert(
    table: str, id: Optional[str], data: Dict[str, Any], add_timestamp: bool = False
) -> List[Dict[str, Any]]:
    """Insert or update a record by id."""
    model = get_model_by_table_name(table)
    if model is None:
        raise RuntimeError(f"Unknown table: {table}")

    data = dict(data)
    data.pop("id", None)
    if add_timestamp:
        data["updated"] = datetime.now(timezone.utc)

    table_obj = model.__table__
    pk_col = next(iter(table_obj.primary_key.columns))

    if id is None:
        created = await repo_create(table, data)
        return [created]

    record_pk = _coerce_id_for_pk(id, pk_col)

    data[pk_col.name] = record_pk
    stmt = (
        insert(table_obj)
        .values(data)
        .on_conflict_do_update(index_elements=[pk_col.name], set_=data)
    )

    async with _get_engine().begin() as conn:
        await conn.execute(stmt)

    return await repo_query(
        f"SELECT * FROM {table_obj.name} WHERE {pk_col.name} = :id",
        {"id": record_pk},
    )


async def repo_update(table: str, id: str, data: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Update an existing record by table and id."""
    model = get_model_by_table_name(table)
    if model is None:
        raise RuntimeError(f"Unknown table: {table}")

    table_obj = model.__table__
    pk_col = next(iter(table_obj.primary_key.columns))
    record_pk = _coerce_id_for_pk(id, pk_col)

    data = dict(data)
    data.pop("id", None)
    if "created" in data and isinstance(data["created"], str):
        data["created"] = datetime.fromisoformat(data["created"].replace("Z", "+00:00"))
    data["updated"] = datetime.now(timezone.utc)

    stmt = sa.update(table_obj).where(pk_col == record_pk).values(data)
    async with _get_engine().begin() as conn:
        result = await conn.execute(stmt)
        if result.rowcount == 0:
            raise RuntimeError(f"Record {id} not found in {table}")

    return await repo_query(
        f"SELECT * FROM {table_obj.name} WHERE {pk_col.name} = :id",
        {"id": record_pk},
    )


async def repo_delete(record_id: Union[str, uuid.UUID]) -> bool:
    """Delete a record by id (optionally with an old ``table:id`` prefix)."""
    if isinstance(record_id, str) and ":" in record_id:
        table, _, id_part = record_id.partition(":")
    else:
        raise RuntimeError(
            "repo_delete requires a table-prefixed id (e.g. 'source:<uuid>') "
            "or use repo_delete_by_table(table, id)"
        )

    model = get_model_by_table_name(table)
    if model is None:
        raise RuntimeError(f"Unknown table: {table}")

    table_obj = model.__table__
    pk_col = next(iter(table_obj.primary_key.columns))
    record_pk = _coerce_id_for_pk(record_id, pk_col)

    stmt = sa.delete(table_obj).where(pk_col == record_pk)
    async with _get_engine().begin() as conn:
        result = await conn.execute(stmt)
        return result.rowcount > 0


async def repo_delete_by_table(table: str, id: Union[str, uuid.UUID]) -> bool:
    """Delete a record by explicit table and id."""
    model = get_model_by_table_name(table)
    if model is None:
        raise RuntimeError(f"Unknown table: {table}")

    table_obj = model.__table__
    pk_col = next(iter(table_obj.primary_key.columns))
    record_pk = _coerce_id_for_pk(id, pk_col)

    stmt = sa.delete(table_obj).where(pk_col == record_pk)
    async with _get_engine().begin() as conn:
        result = await conn.execute(stmt)
        return result.rowcount > 0


_RELATIONSHIP_MAP = {
    "reference": ("reference", "source_id", "notebook_id"),
    "artifact": ("artifact", "note_id", "notebook_id"),
}


def _split_prefixed_id(value: str) -> tuple[str, str]:
    """Split a 'table:uuid' string; returns (table, id)."""
    if ":" in value:
        table, _, id_part = value.partition(":")
        return table, id_part
    return "", value


async def repo_relate(
    source: str, relationship: str, target: str, data: Optional[Dict[str, Any]] = None
) -> List[Dict[str, Any]]:
    """Create a graph relationship mapped to a junction table."""
    source_table, source_id_part = _split_prefixed_id(source)
    target_table, target_id_part = _split_prefixed_id(target)
    source_uuid = _normalize_id(source)
    target_uuid = _normalize_id(target)
    if source_uuid is None or target_uuid is None:
        raise RuntimeError(f"Invalid source/target ids: {source} -> {target}")

    if relationship in _RELATIONSHIP_MAP:
        table, source_col, target_col = _RELATIONSHIP_MAP[relationship]
    elif relationship == "refers_to":
        table = "refers_to"
        source_col = "chat_session_id"
        if target_table == "source":
            target_col = "source_id"
        else:
            # Default to notebook; callers can pass 'notebook:<id>' or plain uuid.
            target_col = "notebook_id"
    else:
        raise RuntimeError(f"Unsupported relationship: {relationship}")

    model = get_model_by_table_name(table)
    if model is None:
        raise RuntimeError(f"Unknown relationship table: {table}")

    table_obj = model.__table__
    values: Dict[str, Any] = {
        source_col: source_uuid,
        target_col: target_uuid,
    }
    if data:
        values.update(data)

    stmt = insert(table_obj).values(values).on_conflict_do_nothing()
    async with _get_engine().begin() as conn:
        await conn.execute(stmt)

    return await repo_query(
        f"SELECT * FROM {table} WHERE {source_col} = :source_id AND {target_col} = :target_id",
        {"source_id": source_uuid, "target_id": target_uuid},
    )
