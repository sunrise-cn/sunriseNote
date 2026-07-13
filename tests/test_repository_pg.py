"""Smoke tests for the PostgreSQL repository layer.

These tests exercise ``sunrise_note.database.repository`` against the running
PostgreSQL container. They are independent of the old SurrealDB compatibility
layer and verify that basic CRUD, relations, and Alembic migrations work.
"""

import uuid

import pytest

pytestmark = pytest.mark.asyncio(loop_scope="session")

from sunrise_note.database.models import Notebook, Source, get_model_by_table_name
from sunrise_note.database.repository import (
    repo_create,
    repo_delete,
    repo_query,
    repo_relate,
    repo_update,
)


@pytest.mark.asyncio
async def test_repo_create_notebook():
    data = {"name": "PG Test Notebook", "description": "repo smoke test"}
    result = await repo_create("notebook", data)

    assert "id" in result
    assert result["name"] == "PG Test Notebook"
    assert result["archived"] is False
    # Should be a valid UUID string.
    uuid.UUID(result["id"])


@pytest.mark.asyncio
async def test_repo_query_notebook():
    name = "PG Query Notebook"
    created = await repo_create("notebook", {"name": name})

    rows = await repo_query(
        "SELECT * FROM notebook WHERE name = :name", {"name": name}
    )
    assert len(rows) >= 1
    assert any(row["id"] == created["id"] for row in rows)


@pytest.mark.asyncio
async def test_repo_update_notebook():
    created = await repo_create("notebook", {"name": "Before Update"})
    updated = await repo_update(
        "notebook", created["id"], {"name": "After Update"}
    )

    assert len(updated) == 1
    assert updated[0]["name"] == "After Update"
    assert updated[0]["id"] == created["id"]


@pytest.mark.asyncio
async def test_repo_relate_source_to_notebook():
    notebook = await repo_create("notebook", {"name": "Relation Notebook"})
    source = await repo_create("source", {"title": "Relation Source"})

    relation = await repo_relate(
        f"source:{source['id']}", "reference", f"notebook:{notebook['id']}"
    )
    assert len(relation) == 1
    assert relation[0]["source_id"] == source["id"]
    assert relation[0]["notebook_id"] == notebook["id"]

    # Verify via query.
    rows = await repo_query(
        "SELECT * FROM reference WHERE source_id = :source_id",
        {"source_id": source["id"]},
    )
    assert len(rows) == 1


@pytest.mark.asyncio
async def test_repo_delete_notebook():
    created = await repo_create("notebook", {"name": "Delete Me"})
    deleted = await repo_delete(f"notebook:{created['id']}")
    assert deleted is True

    rows = await repo_query(
        "SELECT * FROM notebook WHERE id = :id", {"id": created["id"]}
    )
    assert len(rows) == 0


@pytest.mark.asyncio
async def test_model_registry_lookup():
    assert get_model_by_table_name("notebook") is Notebook
    assert get_model_by_table_name("source") is Source
    assert get_model_by_table_name("unknown_table") is None
