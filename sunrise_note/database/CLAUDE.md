# Database Module

PostgreSQL + pgvector abstraction layer providing the repository pattern for CRUD operations and Alembic migration management.

## Purpose

Encapsulates all database interactions: connection pooling, async CRUD operations, relationship management, and schema migrations. Provides a clean interface for domain models and API endpoints to interact with PostgreSQL without direct query knowledge.

## Architecture Overview

Three-tier system:
1. **Models Layer** (`models.py`): SQLAlchemy 2.0 declarative models mirroring the PostgreSQL schema
2. **Repository Layer** (`repository.py`): Raw async CRUD operations via asyncpg/SQLAlchemy
3. **Migration Layer** (`migrations_pg/`): Alembic migration scripts and `async_migrate.py` bootstrap

The repository keeps backward-compatible helper shims (`parse_record_ids`, `ensure_record_id`) so callers that used SurrealDB record ids continue to work with plain UUID strings.

## Component Catalog

### models.py

SQLAlchemy 2.0 declarative models:
- Core entities: `Notebook`, `Source`, `Note`, `ChatSession`, `Credential`, `Model`, `Transformation`
- Content tables: `SourceEmbedding`, `SourceInsight`
- Podcast tables: `EpisodeProfile`, `SpeakerProfile`, `Episode`
- Junction tables: `Reference`, `Artifact`, `RefersTo`
- Singleton config tables: `DefaultModels`, `ProviderConfigs`, `DefaultPrompts`, `ContentSettings`
- Job queue table: `Command`

Key helpers:
- `get_model_by_table_name(table_name)`: resolve a model class from its table name
- `_generate_uuid()`: returns UUIDv7 when available, otherwise UUIDv4

### repository.py

**Connection Management**
- `get_database_url()`: resolves `POSTGRES_URL` or constructs from `POSTGRES_HOST/PORT/USER/PASSWORD/DB`
- `_get_engine()`: lazy async SQLAlchemy engine using `NullPool` by default
- `db_session()` / `db_connection()`: async context managers yielding an `AsyncSession`

**Query Operations**
- `repo_query(query_str, vars)`: execute raw SQL and return a list of row dicts
- `repo_create(table, data)`: insert a single record; auto-adds `created`/`updated` timestamps
- `repo_insert(table, data_list, ignore_duplicates)`: bulk insert with optional `ON CONFLICT DO NOTHING`
- `repo_upsert(table, id, data, add_timestamp)`: insert-or-update via PostgreSQL upsert
- `repo_update(table, id, data)`: update an existing record by UUID
- `repo_delete(record_id)`: delete by `table:id` string
- `repo_delete_by_table(table, id)`: delete by explicit table + UUID
- `repo_relate(source, relationship, target, data)`: create a row in the appropriate junction table

**Compatibility Shims**
- `parse_record_ids(obj)`: serialize UUIDs found in nested structures
- `ensure_record_id(value)`: strip known DB table prefixes from old `table:uuid` ids; preserve non-DB prefixes like `command:`

### async_migrate.py

- `AsyncMigrationManager`: legacy-compatible facade that now delegates to Alembic `upgrade head`
- Runs automatically on API startup via `api/main.py` lifespan handler

### migrations_pg/

- `alembic.ini`, `env.py`: standard Alembic configuration using asyncpg
- `versions/`: migration scripts, including the baseline schema (`001_baseline_schema.py`) and the `command` table migration

### pg_commands.py

PostgreSQL-backed replacement for the old `surreal_commands` job queue:
- `registry`: command registry
- `command(name, app, retry)`: decorator to register command functions
- `submit_command(app, command, args, context)`: fire-and-forget job submission
- `get_command_status(command_id)`: query job status
- `execute_command_sync(app, command, args, context, timeout)`: synchronous in-process execution

## Common Patterns

- **Async-first design**: all operations are async via SQLAlchemy/asyncpg
- **Connection per operation**: `NullPool` creates a new connection per call; this avoids event-loop conflicts in tests
- **Auto-timestamping**: `repo_create()` and `repo_update()` auto-set `created`/`updated` fields
- **UUID ids**: PostgreSQL primary keys are UUIDs; old `table:uuid` strings are normalized on input
- **Junction tables**: graph relationships (`reference`, `artifact`, `refers_to`) are stored as many-to-many junction tables

## Important Quirks & Gotchas

- **Migrations run automatically** on API startup; check logs for errors
- **PostgreSQL must be running** before the API starts
- **pgvector extension** must be available in the target database
- **NullPool**: the default engine uses `NullPool`; for high-throughput production, consider switching to a real connection pool
- **Command id prefix**: `command:<uuid>` identifiers are preserved as plain strings; `ensure_record_id` will not strip the `command:` prefix

## How to Extend

1. **Add new CRUD operation**: follow the `repo_*` pattern and use SQLAlchemy core/DML
2. **Add migration**: create a new Alembic revision with `uv run alembic -c sunrise_note/database/migrations_pg/alembic.ini revision -m "description" --autogenerate`
3. **Add a table**: define a new SQLAlchemy model in `models.py`, then generate a migration
4. **Implement connection pooling**: replace `poolclass=NullPool` with an appropriate `QueuePool` for production

## Integration Points

- **API startup** (`api/main.py`): lifespan handler runs Alembic migrations
- **Domain models** (`domain/*.py`): all models call `repo_*` functions for persistence
- **Commands** (`commands/*.py`): background jobs use `repo_*` for state updates and `pg_commands` for queueing

## Usage Example

```python
from sunrise_note.database.repository import repo_create, repo_query, repo_update

# Create
record = await repo_create("notebook", {"name": "Research"})

# Query
results = await repo_query("SELECT * FROM notebook WHERE name = :name", {"name": "Research"})

# Update
await repo_update("notebook", record["id"], {"name": "Updated Research"})
```
