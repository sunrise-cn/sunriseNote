"""PostgreSQL-backed replacement for the surreal_commands job queue.

This module provides a drop-in compatible API for surreal_commands so that
commands (embedding rebuilds, source processing, podcasts) continue to work
after switching the database from SurrealDB to PostgreSQL.

Supported APIs:
- ``registry``: command registry with ``register``, ``list_commands``,
  ``get_all_commands``, ``get_command``.
- ``command(name, app, retry)``: decorator that registers a command function.
- ``submit_command(app, command, args, context) -> str``: fire-and-forget job
  submission; returns a ``command:<uuid>`` id.
- ``get_command_status(command_id) -> CommandResult``: query job status.
- ``execute_command_sync(app, command, args, context, timeout) -> CommandResult``:
  run a command synchronously in-process.
"""

from __future__ import annotations

import asyncio
import atexit
import inspect
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from functools import wraps
from typing import Any, Callable, Dict, List, Optional, TypeVar, Union

from loguru import logger
from pydantic import BaseModel, Field

from sunrise_note.database.repository import (
    _get_engine,
    _normalize_id,
    parse_record_ids,
    repo_create,
    repo_query,
    repo_update,
)

F = TypeVar("F", bound=Callable[..., Any])


# ---------------------------------------------------------------------------
# Status object compatible with surreal_commands.core.client.CommandResult
# ---------------------------------------------------------------------------


@dataclass
class CommandResult:
    """Status/result object returned by ``get_command_status``."""

    command_id: str
    status: str
    result: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    created: Optional[datetime] = None
    updated: Optional[datetime] = None

    def is_complete(self) -> bool:
        return self.status in ("completed", "failed")

    def is_success(self) -> bool:
        return self.status == "completed"


# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------


@dataclass
class CommandRegistryItem:
    """Item stored in the command registry."""

    app: str
    name: str
    fn: Callable[..., Any]
    retry_config: Optional[Dict[str, Any]] = None

    @property
    def app_id(self) -> str:
        """Backwards-compatible alias used by debug endpoints."""
        return self.app


class CommandRegistry:
    """In-memory registry of available commands."""

    def __init__(self) -> None:
        self._commands: Dict[str, Dict[str, CommandRegistryItem]] = {}

    def register(
        self,
        app: str,
        name: str,
        fn: Callable[..., Any],
        retry_config: Optional[Dict[str, Any]] = None,
    ) -> CommandRegistryItem:
        """Register a command function."""
        self._commands.setdefault(app, {})[name] = CommandRegistryItem(
            app=app, name=name, fn=fn, retry_config=retry_config
        )
        logger.debug(f"Registered command {app}.{name}")
        return self._commands[app][name]

    def get_command(self, app: str, name: str) -> Optional[CommandRegistryItem]:
        """Return a registered command item or None."""
        return self._commands.get(app, {}).get(name)

    def get_all_commands(self) -> List[CommandRegistryItem]:
        """Return all registered command items."""
        return [
            item
            for app_commands in self._commands.values()
            for item in app_commands.values()
        ]

    def list_commands(self) -> Dict[str, Dict[str, CommandRegistryItem]]:
        """Return commands grouped by app name."""
        return {app: dict(commands) for app, commands in self._commands.items()}


registry = CommandRegistry()


# ---------------------------------------------------------------------------
# Decorator
# ---------------------------------------------------------------------------


def command(
    name: str,
    app: Optional[str] = None,
    retry: Optional[Dict[str, Any]] = None,
) -> Callable[[F], F]:
    """Decorator that registers a function as a queue command."""

    def decorator(fn: F) -> F:
        # Determine app from module if not provided, matching surreal_commands convention.
        resolved_app = app or _default_app_for_module(fn.__module__)
        registry.register(resolved_app, name, fn, retry_config=retry)

        @wraps(fn)
        async def async_wrapper(*args: Any, **kwargs: Any) -> Any:
            return await fn(*args, **kwargs)

        @wraps(fn)
        def sync_wrapper(*args: Any, **kwargs: Any) -> Any:
            return fn(*args, **kwargs)

        return async_wrapper if inspect.iscoroutinefunction(fn) else sync_wrapper  # type: ignore[return-value]

    return decorator


def _default_app_for_module(module_name: str) -> str:
    """Map a Python module to the app namespace used by surreal_commands."""
    if module_name.startswith("commands."):
        return "sunrise_note"
    return "sunrise_note"


# ---------------------------------------------------------------------------
# Command execution
# ---------------------------------------------------------------------------


def _make_command_id(db_id: Union[str, uuid.UUID]) -> str:
    """Return the public ``command:<uuid>`` identifier."""
    if isinstance(db_id, uuid.UUID):
        return f"command:{db_id}"
    raw = str(db_id)
    if raw.startswith("command:"):
        return raw
    return f"command:{raw}"


def _strip_command_prefix(command_id: str) -> str:
    """Return the raw UUID portion of a command id."""
    if command_id.startswith("command:"):
        return command_id[len("command:") :]
    return command_id


async def _execute_registered_command(
    item: CommandRegistryItem,
    args: Dict[str, Any],
    context: Optional[Dict[str, Any]],
    command_id: str,
) -> None:
    """Run a registered command and persist its outcome."""
    try:
        await _update_command_status(command_id, status="running")

        fn = item.fn
        if hasattr(fn, "__wrapped__"):
            fn = fn.__wrapped__

        # Build input dataclass if the function expects one, then execute it.
        # Construction errors are caught and we fall back to a kwargs call for
        # backwards compatibility; execution errors must propagate to the outer
        # handler so the command is recorded as failed rather than being masked
        # by the fallback call.
        sig = inspect.signature(fn)
        params = list(sig.parameters.values())
        if params:
            first_param = params[0]
            annotation = first_param.annotation
            if annotation is not inspect.Parameter.empty and isinstance(annotation, type):
                try:
                    input_obj = annotation(**args)
                except Exception as construct_err:
                    logger.warning(
                        f"Failed to construct {annotation.__name__} from args: {construct_err}. "
                        f"Falling back to kwargs call."
                    )
                    result = await fn(**args) if inspect.iscoroutinefunction(fn) else fn(**args)
                else:
                    result = await fn(input_obj) if inspect.iscoroutinefunction(fn) else fn(input_obj)
            else:
                result = await fn(**args) if inspect.iscoroutinefunction(fn) else fn(**args)
        else:
            result = await fn() if inspect.iscoroutinefunction(fn) else fn()

        result_data: Dict[str, Any] = {}
        if result is not None:
            if hasattr(result, "model_dump"):
                result_data = result.model_dump()
            elif hasattr(result, "dict"):
                result_data = result.dict()
            elif isinstance(result, dict):
                result_data = result
            else:
                result_data = {"value": str(result)}

        await _update_command_status(
            command_id,
            status="completed",
            result=result_data,
        )
        logger.info(f"Command {command_id} completed")
    except Exception as e:
        logger.error(f"Command {command_id} failed: {e}")
        await _update_command_status(
            command_id,
            status="failed",
            error_message=str(e),
        )


async def _update_command_status(
    command_id: str,
    status: str,
    result: Optional[Dict[str, Any]] = None,
    error_message: Optional[str] = None,
) -> None:
    """Update a command row in the database."""
    raw_id = _strip_command_prefix(command_id)
    data: Dict[str, Any] = {"status": status}
    if result is not None:
        data["result"] = result
    if error_message is not None:
        data["error_message"] = error_message
    await repo_update("command", raw_id, data)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


# Persistent background event loop used for fire-and-forget commands.  This
# guarantees that commands submitted from short-lived loops (e.g. inside
# execute_command_sync running in a thread) continue executing after the caller
# returns.
_background_loop: Optional[asyncio.AbstractEventLoop] = None
_background_thread: Optional[threading.Thread] = None


def _ensure_background_loop() -> asyncio.AbstractEventLoop:
    """Return the shared background event loop, starting it if necessary."""
    global _background_loop, _background_thread
    if _background_loop is None or _background_loop.is_closed():
        _background_loop = asyncio.new_event_loop()
        _background_thread = threading.Thread(
            target=_background_loop.run_forever,
            name="pg_commands_background",
            daemon=True,
        )
        _background_thread.start()
    return _background_loop


def _shutdown_background_loop() -> None:
    """Stop the shared background event loop on process exit."""
    global _background_loop, _background_thread
    loop = _background_loop
    thread = _background_thread
    if loop is not None and not loop.is_closed():
        loop.call_soon_threadsafe(loop.stop)
        if thread is not None and thread.is_alive():
            thread.join(timeout=5)
        try:
            loop.close()
        except Exception:
            pass
    _background_loop = None
    _background_thread = None


atexit.register(_shutdown_background_loop)


def _run_coro_sync(coro):
    """Run a coroutine synchronously, even from inside a running event loop."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)

    # Already inside a running loop (e.g. nested inside execute_command_sync).
    # Run the coroutine in a fresh thread with its own event loop to avoid
    # asyncio.run() raising RuntimeError.
    import concurrent.futures

    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def submit_command(
    app: str,
    command_name: str,
    args: Dict[str, Any],
    context: Optional[Dict[str, Any]] = None,
) -> str:
    """Submit a command job and return its ``command:<uuid>`` id.

    The command is executed asynchronously (fire-and-forget) in a persistent
    background event loop.  This ensures the job keeps running even when
    submit_command is called from an ephemeral loop such as the one created by
    execute_command_sync running in a thread.
    """
    item = registry.get_command(app, command_name)
    if item is None:
        raise ValueError(f"Command {app}.{command_name} is not registered")

    # Synchronously create the command row. Use _run_coro_sync so this works
    # whether called from sync code or from within an already-running event loop.
    row = _run_coro_sync(
        repo_create(
            "command",
            {
                "app": app,
                "command": command_name,
                "args": args,
                "context": context,
                "status": "queued",
            },
        )
    )
    command_id = _make_command_id(row["id"])
    logger.info(f"Submitted command {command_id} for {app}.{command_name}")

    # Schedule execution in the persistent background loop so fire-and-forget
    # jobs survive even when the caller's loop is short-lived.
    coro = _execute_registered_command(item, args, context, command_id)
    loop = _ensure_background_loop()
    asyncio.run_coroutine_threadsafe(coro, loop)

    return command_id


async def get_command_status(command_id: Union[str, uuid.UUID]) -> Optional[CommandResult]:
    """Return the current status of a command."""
    raw_id = _strip_command_prefix(str(command_id))
    rows = await repo_query(
        "SELECT * FROM command WHERE id = :id",
        {"id": raw_id},
    )
    if not rows:
        return None
    row = rows[0]
    return CommandResult(
        command_id=_make_command_id(row["id"]),
        status=row.get("status", "unknown"),
        result=row.get("result"),
        error_message=row.get("error_message"),
        created=row.get("created"),
        updated=row.get("updated"),
    )


def execute_command_sync(
    app: str,
    command_name: str,
    args: Dict[str, Any],
    context: Optional[Dict[str, Any]] = None,
    timeout: Optional[float] = None,
) -> CommandResult:
    """Execute a command synchronously in the current process."""
    item = registry.get_command(app, command_name)
    if item is None:
        raise ValueError(f"Command {app}.{command_name} is not registered")

    row = asyncio.run(
        repo_create(
            "command",
            {
                "app": app,
                "command": command_name,
                "args": args,
                "context": context,
                "status": "queued",
            },
        )
    )
    command_id = _make_command_id(row["id"])

    coro = _execute_registered_command(item, args, context, command_id)
    try:
        asyncio.run(asyncio.wait_for(coro, timeout=timeout))
    except asyncio.TimeoutError:
        asyncio.run(
            _update_command_status(
                command_id,
                status="failed",
                error_message="Command timed out",
            )
        )

    status = asyncio.run(get_command_status(command_id))
    return status or CommandResult(command_id=command_id, status="unknown")


class ExecutionContext(BaseModel):
    """Execution context injected by the framework into command inputs."""

    command_id: Optional[str] = None
    job_id: Optional[str] = None
    attempt: int = 0


# Backwards-compatible base classes used by command modules.
class CommandInput(BaseModel):
    """Base class for command input payloads."""

    execution_context: Optional[ExecutionContext] = Field(
        default=None,
        description="Execution context injected by the framework",
        exclude=True,
    )


class CommandOutput(BaseModel):
    """Base class for command return payloads."""
