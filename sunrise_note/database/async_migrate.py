"""Async migration orchestrator using Alembic for PostgreSQL.

This module replaces the previous SurrealDB ``AsyncMigrationManager`` with a
thin async wrapper around Alembic's ``upgrade head`` command. It keeps the same
public API so that ``api/main.py`` does not need to change.
"""

import asyncio
import os
from pathlib import Path
from typing import List

from alembic import command
from alembic.config import Config
from loguru import logger


_ALEMBIC_INI = Path(__file__).parent / "migrations_pg" / "alembic.ini"


def _get_alembic_config() -> Config:
    """Build an Alembic config, optionally overriding the DSN."""
    config = Config(str(_ALEMBIC_INI))
    postgres_url = os.getenv("POSTGRES_URL")
    if postgres_url:
        config.set_main_option("sqlalchemy.url", postgres_url)
    return config


class AsyncMigration:
    """Backwards-compatible no-op wrapper for a single migration file."""

    def __init__(self, sql: str) -> None:
        self.sql = sql

    @classmethod
    def from_file(cls, file_path: str) -> "AsyncMigration":
        with open(file_path, "r", encoding="utf-8") as file:
            return cls(file.read())

    async def run(self, bump: bool = True) -> None:
        """No longer used; kept for interface compatibility."""
        pass


class AsyncMigrationRunner:
    """Backwards-compatible no-op runner."""

    def __init__(
        self,
        up_migrations: List[AsyncMigration],
        down_migrations: List[AsyncMigration],
    ) -> None:
        self.up_migrations = up_migrations
        self.down_migrations = down_migrations

    async def run_all(self) -> None:
        pass

    async def run_one_up(self) -> None:
        pass

    async def run_one_down(self) -> None:
        pass


class AsyncMigrationManager:
    """Async migration manager that runs Alembic ``upgrade head``.

    The public methods mirror the old SurrealDB manager so existing callers
    (notably ``api/main.py``) continue to work.
    """

    def __init__(self):
        self.up_migrations: List[AsyncMigration] = []
        self.down_migrations: List[AsyncMigration] = []
        self.runner = AsyncMigrationRunner(
            up_migrations=self.up_migrations,
            down_migrations=self.down_migrations,
        )

    async def get_current_version(self) -> int:
        """Return the current Alembic revision, or 0 if the DB is empty."""
        config = _get_alembic_config()
        try:
            return await asyncio.to_thread(command.current, config)
        except Exception as e:
            logger.debug(f"Could not determine current migration version: {e}")
            return 0

    async def needs_migration(self) -> bool:
        """Always invoke Alembic; ``upgrade head`` is idempotent."""
        return True

    async def run_migration_up(self):
        """Run all pending Alembic migrations."""
        config = _get_alembic_config()
        logger.info("Running Alembic migrations (upgrade head)...")
        try:
            await asyncio.to_thread(command.upgrade, config, "head")
            logger.info("Alembic migrations completed successfully")
        except Exception as e:
            logger.error(f"Migration failed: {e}")
            raise


# Backwards-compatible no-ops for version tracking functions.
async def get_latest_version() -> int:
    return 0


async def get_all_versions() -> List[dict]:
    return []


async def bump_version() -> None:
    pass


async def lower_version() -> None:
    pass
