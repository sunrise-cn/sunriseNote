import asyncio
import os
from pathlib import Path
from typing import Any, ClassVar, Dict, List, Literal, Optional, Tuple, Union

from loguru import logger
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sunrise_note.database.pg_commands import submit_command

from sunrise_note.database.repository import ensure_record_id, repo_query
from sunrise_note.domain.base import ObjectModel
from sunrise_note.exceptions import DatabaseOperationError, InvalidInputError


class Notebook(ObjectModel):
    table_name: ClassVar[str] = "notebook"
    name: str
    description: str
    archived: Optional[bool] = False

    @field_validator("name")
    @classmethod
    def name_must_not_be_empty(cls, v):
        if not v.strip():
            raise InvalidInputError("Notebook name cannot be empty")
        return v

    async def get_sources(self, include_full_text: bool = False) -> List["Source"]:
        try:
            projection = (
                "s.id, s.asset, s.title, s.topics, s.command, s.created, s.updated, s.full_text"
                if include_full_text
                else "s.id, s.asset, s.title, s.topics, s.command, s.created, s.updated"
            )
            srcs = await repo_query(
                f"""
                SELECT {projection}
                FROM source s
                JOIN reference r ON r.source_id = s.id
                WHERE r.notebook_id = :notebook_id
                ORDER BY s.updated DESC
                """,
                {"notebook_id": self.id},
            )
            return [Source(**src) for src in srcs] if srcs else []
        except Exception as e:
            logger.error(f"Error fetching sources for notebook {self.id}: {str(e)}")
            logger.exception(e)
            raise DatabaseOperationError(e)

    async def get_notes(self, include_content: bool = False) -> List["Note"]:
        try:
            projection = (
                "n.id, n.title, n.summary, n.note_type, n.content, n.embedding, n.created, n.updated"
                if include_content
                else "n.id, n.title, n.summary, n.note_type, n.created, n.updated"
            )
            notes = await repo_query(
                f"""
                SELECT {projection}
                FROM note n
                JOIN artifact a ON a.note_id = n.id
                WHERE a.notebook_id = :notebook_id
                ORDER BY n.updated DESC
                """,
                {"notebook_id": self.id},
            )
            return [Note(**note) for note in notes] if notes else []
        except Exception as e:
            logger.error(f"Error fetching notes for notebook {self.id}: {str(e)}")
            logger.exception(e)
            raise DatabaseOperationError(e)

    async def get_context(self) -> str:
        """
        Build long-form notebook context for podcast and LLM workflows.

        Normal list retrieval omits large source/note bodies, so this method uses
        opt-in full-content fetches and formats only substantive context blocks.
        """
        sources = await self.get_sources(include_full_text=True)
        notes = await self.get_notes(include_content=True)
        context_blocks = []

        for source in sources:
            source_context = await source.get_context(context_size="long")
            if isinstance(source_context, dict):
                title = source_context.get("title") or source.title or "Untitled source"
                full_text = source_context.get("full_text")
                insights = source_context.get("insights") or []

                content_parts = []
                if full_text:
                    content_parts.append(str(full_text))

                insight_lines = []
                for insight in insights:
                    if not isinstance(insight, dict):
                        continue

                    insight_content = insight.get("content")
                    if not insight_content:
                        continue

                    insight_type = insight.get("insight_type") or "Insight"
                    insight_lines.append(f"- {insight_type}: {insight_content}")

                if insight_lines:
                    content_parts.append("Insights:\n" + "\n".join(insight_lines))

                content = "\n\n".join(content_parts).strip()
            else:
                title = source.title or "Untitled source"
                content = str(source_context).strip()

            if content:
                context_blocks.append(f"## Source: {title}\n\n{content}")

        for note in notes:
            note_context = note.get_context(context_size="long")
            if isinstance(note_context, dict):
                title = note_context.get("title") or note.title or "Untitled note"
                content = note_context.get("content")
                content = str(content).strip() if content else ""
            else:
                title = note.title or "Untitled note"
                content = str(note_context).strip()

            if content:
                context_blocks.append(f"## Note: {title}\n\n{content}")

        return "\n\n".join(context_blocks)

    async def get_chat_sessions(self) -> List["ChatSession"]:
        try:
            rows = await repo_query(
                """
                SELECT c.*
                FROM chat_session c
                JOIN refers_to rt ON rt.chat_session_id = c.id
                WHERE rt.notebook_id = :notebook_id
                ORDER BY c.updated DESC
                """,
                {"notebook_id": self.id},
            )
            return [ChatSession(**row) for row in rows] if rows else []
        except Exception as e:
            logger.error(
                f"Error fetching chat sessions for notebook {self.id}: {str(e)}"
            )
            logger.exception(e)
            raise DatabaseOperationError(e)

    async def get_delete_preview(self) -> Dict[str, Any]:
        """
        Get counts of items that would be affected by deleting this notebook.

        Returns a dict with:
        - note_count: Number of notes that will be deleted
        - exclusive_source_count: Sources only in this notebook (can be deleted)
        - shared_source_count: Sources in other notebooks (will be unlinked only)
        """
        try:
            notebook_id = self.id

            note_result = await repo_query(
                "SELECT COUNT(*) as count FROM artifact WHERE notebook_id = :notebook_id",
                {"notebook_id": notebook_id},
            )
            note_count = note_result[0]["count"] if note_result else 0

            source_counts = await repo_query(
                """
                SELECT s.id, COUNT(r2.notebook_id) as assigned_others
                FROM source s
                JOIN reference r1 ON r1.source_id = s.id
                LEFT JOIN reference r2 ON r2.source_id = s.id AND r2.notebook_id != :notebook_id
                WHERE r1.notebook_id = :notebook_id
                GROUP BY s.id
                """,
                {"notebook_id": notebook_id},
            )

            exclusive_count = 0
            shared_count = 0
            for src in source_counts:
                if src.get("assigned_others", 0) == 0:
                    exclusive_count += 1
                else:
                    shared_count += 1

            return {
                "note_count": note_count,
                "exclusive_source_count": exclusive_count,
                "shared_source_count": shared_count,
            }
        except Exception as e:
            logger.error(f"Error getting delete preview for notebook {self.id}: {e}")
            logger.exception(e)
            raise DatabaseOperationError(e)

    async def delete(self, delete_exclusive_sources: bool = False) -> Dict[str, int]:
        """
        Delete notebook with cascade deletion of notes and optional source deletion.

        Args:
            delete_exclusive_sources: If True, also delete sources that belong
                                     only to this notebook. Default is False.

        Returns:
            Dict with counts: deleted_notes, deleted_sources, unlinked_sources
        """
        if self.id is None:
            raise InvalidInputError("Cannot delete notebook without an ID")

        try:
            notebook_id = self.id
            deleted_notes = 0
            deleted_sources = 0
            unlinked_sources = 0

            # 1. Get and delete all notes linked to this notebook
            notes = await self.get_notes()
            for note in notes:
                await note.delete()
                deleted_notes += 1
            logger.info(f"Deleted {deleted_notes} notes for notebook {self.id}")

            # Delete artifact relationships
            await repo_query(
                "DELETE FROM artifact WHERE notebook_id = :notebook_id",
                {"notebook_id": notebook_id},
            )

            # 2. Handle sources
            if delete_exclusive_sources:
                source_counts = await repo_query(
                    """
                    SELECT s.id, COUNT(r2.notebook_id) as assigned_others
                    FROM source s
                    JOIN reference r1 ON r1.source_id = s.id
                    LEFT JOIN reference r2 ON r2.source_id = s.id AND r2.notebook_id != :notebook_id
                    WHERE r1.notebook_id = :notebook_id
                    GROUP BY s.id
                    """,
                    {"notebook_id": notebook_id},
                )

                for src in source_counts:
                    source_id = src.get("id")
                    if source_id and src.get("assigned_others", 0) == 0:
                        try:
                            source = await Source.get(str(source_id))
                            await source.delete()
                            deleted_sources += 1
                        except Exception as e:
                            logger.warning(
                                f"Failed to delete exclusive source {source_id}: {e}"
                            )
                    else:
                        unlinked_sources += 1
            else:
                source_result = await repo_query(
                    "SELECT COUNT(*) as count FROM reference WHERE notebook_id = :notebook_id",
                    {"notebook_id": notebook_id},
                )
                unlinked_sources = source_result[0]["count"] if source_result else 0

            # Delete reference relationships (unlink all sources)
            await repo_query(
                "DELETE FROM reference WHERE notebook_id = :notebook_id",
                {"notebook_id": notebook_id},
            )
            logger.info(
                f"Unlinked {unlinked_sources} sources, deleted {deleted_sources} "
                f"exclusive sources for notebook {self.id}"
            )

            # 3. Delete the notebook record itself
            await super().delete()
            logger.info(f"Deleted notebook {self.id}")

            return {
                "deleted_notes": deleted_notes,
                "deleted_sources": deleted_sources,
                "unlinked_sources": unlinked_sources,
            }

        except Exception as e:
            logger.error(f"Error deleting notebook {self.id}: {e}")
            logger.exception(e)
            raise DatabaseOperationError(f"Failed to delete notebook: {e}")


class Asset(BaseModel):
    file_path: Optional[str] = None
    url: Optional[str] = None


class SourceEmbedding(ObjectModel):
    table_name: ClassVar[str] = "source_embedding"
    content: str

    async def get_source(self) -> "Source":
        try:
            srcs = await repo_query(
                """
                SELECT s.*
                FROM source s
                JOIN source_embedding e ON e.source_id = s.id
                WHERE e.id = :id
                """,
                {"id": self.id},
            )
            return Source(**srcs[0]) if srcs else Source()
        except Exception as e:
            logger.error(f"Error fetching source for embedding {self.id}: {str(e)}")
            logger.exception(e)
            raise DatabaseOperationError(e)


class SourceInsight(ObjectModel):
    table_name: ClassVar[str] = "source_insight"
    insight_type: str
    content: str

    async def get_source(self) -> "Source":
        try:
            srcs = await repo_query(
                """
                SELECT s.*
                FROM source s
                JOIN source_insight i ON i.source_id = s.id
                WHERE i.id = :id
                """,
                {"id": self.id},
            )
            return Source(**srcs[0]) if srcs else Source()
        except Exception as e:
            logger.error(f"Error fetching source for insight {self.id}: {str(e)}")
            logger.exception(e)
            raise DatabaseOperationError(e)

    async def save_as_note(self, notebook_id: Optional[str] = None) -> Any:
        source = await self.get_source()
        note = Note(
            title=f"{self.insight_type} from source {source.title}",
            content=self.content,
        )
        await note.save()
        if notebook_id:
            await note.add_to_notebook(notebook_id)
        return note


class Source(ObjectModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)

    table_name: ClassVar[str] = "source"
    asset: Optional[Asset] = None
    title: Optional[str] = None
    topics: Optional[List[str]] = Field(default_factory=list)
    full_text: Optional[str] = None
    command: Optional[Union[str, Any]] = Field(
        default=None, description="Link to background processing job"
    )

    @field_validator("command", mode="before")
    @classmethod
    def parse_command(cls, value):
        """Normalize command/job IDs; preserve non-DB prefixes like 'command:'."""
        if isinstance(value, str) and value:
            return ensure_record_id(value)
        return value

    @field_validator("id", mode="before")
    @classmethod
    def parse_id(cls, value):
        """Normalize id to a string."""
        if value is None:
            return None
        return str(value)

    async def get_status(self) -> Optional[str]:
        """Get the processing status of the associated command"""
        if not self.command:
            return None

        try:
            from sunrise_note.database.pg_commands import get_command_status

            status = await get_command_status(str(self.command))
            return status.status if status else "unknown"
        except Exception as e:
            logger.warning(f"Failed to get command status for {self.command}: {e}")
            return "unknown"

    async def get_processing_progress(self) -> Optional[Dict[str, Any]]:
        """Get detailed processing information for the associated command"""
        if not self.command:
            return None

        try:
            from sunrise_note.database.pg_commands import get_command_status

            status_result = await get_command_status(str(self.command))
            if not status_result:
                return None

            result = getattr(status_result, "result", None)
            execution_metadata = (
                result.get("execution_metadata", {}) if isinstance(result, dict) else {}
            )

            return {
                "status": status_result.status,
                "started_at": execution_metadata.get("started_at"),
                "completed_at": execution_metadata.get("completed_at"),
                "error": getattr(status_result, "error_message", None),
                "result": result,
            }
        except Exception as e:
            logger.warning(f"Failed to get command progress for {self.command}: {e}")
            return None

    async def get_context(
        self, context_size: Literal["short", "long"] = "short"
    ) -> Dict[str, Any]:
        insights_list = await self.get_insights()
        insights = [insight.model_dump() for insight in insights_list]
        if context_size == "long":
            return dict(
                id=self.id,
                title=self.title,
                insights=insights,
                full_text=self.full_text,
            )
        else:
            return dict(id=self.id, title=self.title, insights=insights)

    async def get_embedded_chunks(self) -> int:
        try:
            result = await repo_query(
                "SELECT COUNT(*) as chunks FROM source_embedding WHERE source_id = :source_id",
                {"source_id": self.id},
            )
            return result[0]["chunks"] if result else 0
        except Exception as e:
            logger.error(f"Error fetching chunks count for source {self.id}: {str(e)}")
            logger.exception(e)
            raise DatabaseOperationError(f"Failed to count chunks for source: {str(e)}")

    async def get_insights(self) -> List[SourceInsight]:
        try:
            result = await repo_query(
                "SELECT * FROM source_insight WHERE source_id = :source_id",
                {"source_id": self.id},
            )
            return [SourceInsight(**insight) for insight in result]
        except Exception as e:
            logger.error(f"Error fetching insights for source {self.id}: {str(e)}")
            logger.exception(e)
            raise DatabaseOperationError("Failed to fetch insights for source")

    async def add_to_notebook(self, notebook_id: str) -> Any:
        if not notebook_id:
            raise InvalidInputError("Notebook ID must be provided")
        return await self.relate("reference", notebook_id)

    async def vectorize(self) -> str:
        """
        Submit vectorization as a background job using the embed_source command.
        """
        logger.info(f"Submitting embed_source job for source {self.id}")

        try:
            if not self.full_text or not self.full_text.strip():
                raise ValueError(f"Source {self.id} has no text to vectorize")

            command_id = submit_command(
                "sunrise_note",
                "embed_source",
                {"source_id": str(self.id)},
            )

            command_id_str = str(command_id)
            logger.info(
                f"Embed source job submitted for source {self.id}: "
                f"command_id={command_id_str}"
            )

            return command_id_str

        except ValueError:
            raise
        except Exception as e:
            logger.error(
                f"Failed to submit embed_source job for source {self.id}: {e}"
            )
            logger.exception(e)
            raise DatabaseOperationError(e)

    async def add_insight(self, insight_type: str, content: str) -> Optional[str]:
        """
        Submit insight creation as an async command (fire-and-forget).
        """
        if not insight_type or not content:
            raise InvalidInputError("Insight type and content must be provided")

        try:
            command_id = submit_command(
                "sunrise_note",
                "create_insight",
                {
                    "source_id": str(self.id),
                    "insight_type": insight_type,
                    "content": content,
                },
            )
            logger.info(
                f"Submitted create_insight command {command_id} for source {self.id} "
                f"(type={insight_type})"
            )
            return str(command_id)

        except Exception as e:
            logger.error(f"Error submitting create_insight for source {self.id}: {e}")
            return None

    def _prepare_save_data(self) -> dict:
        """Override to ensure command field keeps its job identifier."""
        data = super()._prepare_save_data()
        if data.get("command") is not None:
            data["command"] = ensure_record_id(data["command"])
        return data

    async def delete(self) -> bool:
        """Delete source and clean up associated file, embeddings, and insights."""
        if self.asset and self.asset.file_path:
            file_path = Path(self.asset.file_path)
            if file_path.exists():
                try:
                    os.unlink(file_path)
                    logger.info(f"Deleted file for source {self.id}: {file_path}")
                except Exception as e:
                    logger.warning(
                        f"Failed to delete file {file_path} for source {self.id}: {e}. "
                        "Continuing with database deletion."
                    )
            else:
                logger.debug(
                    f"File {file_path} not found for source {self.id}, skipping cleanup"
                )

        try:
            await repo_query(
                "DELETE FROM source_embedding WHERE source_id = :source_id",
                {"source_id": self.id},
            )
            await repo_query(
                "DELETE FROM source_insight WHERE source_id = :source_id",
                {"source_id": self.id},
            )
            logger.debug(f"Deleted embeddings and insights for source {self.id}")
        except Exception as e:
            logger.warning(
                f"Failed to delete embeddings/insights for source {self.id}: {e}. "
                "Continuing with source deletion."
            )

        return await super().delete()


class Note(ObjectModel):
    table_name: ClassVar[str] = "note"
    title: Optional[str] = None
    note_type: Optional[Literal["human", "ai"]] = None
    content: Optional[str] = None

    @field_validator("content")
    @classmethod
    def content_must_not_be_empty(cls, v):
        if v is not None and not v.strip():
            raise InvalidInputError("Note content cannot be empty")
        return v

    async def save(self) -> Optional[str]:
        """
        Save the note and submit embedding command.

        Overrides ObjectModel.save() to submit an async embed_note command
        after saving, instead of inline embedding.
        """
        await super().save()

        if self.id and self.content and self.content.strip():
            command_id = submit_command(
                "sunrise_note",
                "embed_note",
                {"note_id": str(self.id)},
            )
            logger.debug(f"Submitted embed_note command {command_id} for {self.id}")
            return command_id

        return None

    async def add_to_notebook(self, notebook_id: str) -> Any:
        if not notebook_id:
            raise InvalidInputError("Notebook ID must be provided")
        return await self.relate("artifact", notebook_id)

    def get_context(
        self, context_size: Literal["short", "long"] = "short"
    ) -> Dict[str, Any]:
        if context_size == "long":
            return dict(id=self.id, title=self.title, content=self.content)
        else:
            return dict(
                id=self.id,
                title=self.title,
                content=self.content[:100] if self.content else None,
            )


class ChatSession(ObjectModel):
    table_name: ClassVar[str] = "chat_session"
    nullable_fields: ClassVar[set[str]] = {"model_override"}
    title: Optional[str] = None
    model_override: Optional[str] = None

    async def relate_to_notebook(self, notebook_id: str) -> Any:
        if not notebook_id:
            raise InvalidInputError("Notebook ID must be provided")
        return await self.relate("refers_to", f"notebook:{notebook_id}")

    async def relate_to_source(self, source_id: str) -> Any:
        if not source_id:
            raise InvalidInputError("Source ID must be provided")
        return await self.relate("refers_to", f"source:{source_id}")


async def text_search(
    keyword: str, results: int, source: bool = True, note: bool = True
):
    if not keyword:
        raise InvalidInputError("Search keyword cannot be empty")
    try:
        parts = []
        params: Dict[str, Any] = {
            "keyword": keyword,
            "results": results,
        }
        if source:
            parts.append("""
                SELECT s.id AS id, s.id AS parent_id, s.title,
                       ts_rank_cd(to_tsvector('english', s.title), query) AS relevance,
                       ts_headline('english', s.title, query) AS content
                FROM source s, websearch_to_tsquery('english', :keyword) query
                WHERE to_tsvector('english', s.title) @@ query
            """)
            parts.append("""
                SELECT s.id AS id, s.id AS parent_id, s.title,
                       ts_rank_cd(to_tsvector('english', s.full_text), query) AS relevance,
                       ts_headline('english', s.full_text, query) AS content
                FROM source s, websearch_to_tsquery('english', :keyword) query
                WHERE to_tsvector('english', s.full_text) @@ query
            """)
            parts.append("""
                SELECT e.id AS id, e.source_id AS parent_id, s.title,
                       ts_rank_cd(to_tsvector('english', e.content), query) AS relevance,
                       ts_headline('english', e.content, query) AS content
                FROM source_embedding e
                JOIN source s ON s.id = e.source_id,
                websearch_to_tsquery('english', :keyword) query
                WHERE to_tsvector('english', e.content) @@ query
            """)
            parts.append("""
                SELECT i.id AS id, i.source_id AS parent_id,
                       i.insight_type || ' - ' || COALESCE(s.title, '') AS title,
                       ts_rank_cd(to_tsvector('english', i.content), query) AS relevance,
                       ts_headline('english', i.content, query) AS content
                FROM source_insight i
                JOIN source s ON s.id = i.source_id,
                websearch_to_tsquery('english', :keyword) query
                WHERE to_tsvector('english', i.content) @@ query
            """)
        if note:
            parts.append("""
                SELECT n.id AS id, n.id AS parent_id, n.title,
                       ts_rank_cd(to_tsvector('english', n.title), query) AS relevance,
                       ts_headline('english', n.title, query) AS content
                FROM note n, websearch_to_tsquery('english', :keyword) query
                WHERE to_tsvector('english', n.title) @@ query
            """)
            parts.append("""
                SELECT n.id AS id, n.id AS parent_id, n.title,
                       ts_rank_cd(to_tsvector('english', n.content), query) AS relevance,
                       ts_headline('english', n.content, query) AS content
                FROM note n, websearch_to_tsquery('english', :keyword) query
                WHERE to_tsvector('english', n.content) @@ query
            """)

        if not parts:
            return []

        union_sql = " UNION ALL ".join(parts)
        sql = f"""
        SELECT id, parent_id, title, content, MAX(relevance) AS relevance
        FROM ({union_sql}) sub
        GROUP BY id, parent_id, title, content
        ORDER BY relevance DESC
        LIMIT :results
        """
        return await repo_query(sql, params)
    except RuntimeError as e:
        # ts_headline can throw on unusual byte sequences; fall back to vector search.
        if "position overflow" in str(e).lower() or "highlight" in str(e).lower():
            logger.warning(
                f"Text search highlight error, falling back to vector search: {str(e)}"
            )
            try:
                return await vector_search(keyword, results, source, note)
            except Exception as ve:
                logger.error(f"Vector search fallback also failed: {str(ve)}")
                logger.exception(ve)
                raise DatabaseOperationError(ve)
        logger.error(f"Error performing text search: {str(e)}")
        logger.exception(e)
        raise DatabaseOperationError(e)
    except Exception as e:
        logger.error(f"Error performing text search: {str(e)}")
        logger.exception(e)
        raise DatabaseOperationError(e)


async def vector_search(
    keyword: str,
    results: int,
    source: bool = True,
    note: bool = True,
    minimum_score=0.2,
):
    if not keyword:
        raise InvalidInputError("Search keyword cannot be empty")
    try:
        from sunrise_note.utils.embedding import generate_embedding

        embed = await generate_embedding(keyword)
        parts = []
        if source:
            parts.append("""
                SELECT e.id AS id, e.source_id AS parent_id, s.title,
                       e.content,
                       1 - (e.embedding <=> :embed) AS similarity
                FROM source_embedding e
                JOIN source s ON s.id = e.source_id
                WHERE e.embedding IS NOT NULL AND 1 - (e.embedding <=> :embed) >= :minimum_score
            """)
            parts.append("""
                SELECT i.id AS id, i.source_id AS parent_id,
                       i.insight_type || ' - ' || COALESCE(s.title, '') AS title,
                       i.content,
                       1 - (i.embedding <=> :embed) AS similarity
                FROM source_insight i
                JOIN source s ON s.id = i.source_id
                WHERE i.embedding IS NOT NULL AND 1 - (i.embedding <=> :embed) >= :minimum_score
            """)
        if note:
            parts.append("""
                SELECT n.id AS id, n.id AS parent_id, n.title,
                       n.content,
                       1 - (n.embedding <=> :embed) AS similarity
                FROM note n
                WHERE n.embedding IS NOT NULL AND 1 - (n.embedding <=> :embed) >= :minimum_score
            """)
        if not parts:
            return []

        union_sql = " UNION ALL ".join(parts)
        sql = f"""
        SELECT id, parent_id, title, content, MAX(similarity) AS similarity
        FROM ({union_sql}) sub
        GROUP BY id, parent_id, title, content
        ORDER BY similarity DESC
        LIMIT :results
        """
        return await repo_query(
            sql,
            {"embed": embed, "results": results, "minimum_score": minimum_score},
        )
    except Exception as e:
        logger.error(f"Error performing vector search: {str(e)}")
        logger.exception(e)
        raise DatabaseOperationError(e)
