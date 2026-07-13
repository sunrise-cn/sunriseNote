from datetime import datetime
from typing import Any, ClassVar, Dict, List, Optional, Type, TypeVar, Union, cast

from loguru import logger
from pydantic import (
    BaseModel,
    ConfigDict,
    ValidationError,
    field_validator,
    model_validator,
)

from sunrise_note.database.repository import (
    ensure_record_id,
    repo_create,
    repo_delete_by_table,
    repo_query,
    repo_relate,
    repo_update,
    repo_upsert,
)
from sunrise_note.exceptions import (
    DatabaseOperationError,
    InvalidInputError,
    NotFoundError,
)

T = TypeVar("T", bound="ObjectModel")


def _validate_order_by(order_by: str) -> str:
    """Validate ORDER BY clauses to prevent SQL injection."""
    import re

    allowed_field_pattern = re.compile(r"^[a-z_][a-z0-9_]*$")
    allowed_directions = {"asc", "desc"}

    clauses = [c.strip() for c in order_by.split(",")]
    validated_clauses = []
    for clause in clauses:
        parts = clause.strip().split()
        if len(parts) == 1:
            if not allowed_field_pattern.match(parts[0].lower()):
                raise InvalidInputError(f"Invalid order_by field: '{parts[0]}'")
            validated_clauses.append(parts[0].lower())
        elif len(parts) == 2:
            if (
                not allowed_field_pattern.match(parts[0].lower())
                or parts[1].lower() not in allowed_directions
            ):
                raise InvalidInputError(f"Invalid order_by clause: '{clause.strip()}'")
            validated_clauses.append(f"{parts[0].lower()} {parts[1].lower()}")
        else:
            raise InvalidInputError(f"Invalid order_by clause: '{clause.strip()}'")
    return ", ".join(validated_clauses)


def _normalize_model_id(id_value: Any, expected_table: str) -> str:
    """Return a plain UUID string ID, raising on empty/invalid input."""
    if not id_value:
        raise InvalidInputError("ID cannot be empty")
    if isinstance(id_value, str):
        if ":" in id_value:
            table, _, rest = id_value.partition(":")
            if table != expected_table:
                raise InvalidInputError(
                    f"ID table prefix '{table}' does not match expected '{expected_table}'"
                )
            return rest
        return id_value
    raise InvalidInputError(f"Unsupported ID type: {type(id_value)}")


class ObjectModel(BaseModel):
    id: Optional[str] = None
    table_name: ClassVar[str] = ""
    nullable_fields: ClassVar[set[str]] = set()  # Fields that can be saved as None
    created: Optional[datetime] = None
    updated: Optional[datetime] = None

    @classmethod
    async def get_all(cls: Type[T], order_by=None) -> List[T]:
        try:
            if not cls.table_name:
                raise InvalidInputError(
                    "get_all() must be called from a specific model class"
                )
            query = f"SELECT * FROM {cls.table_name}"
            if order_by:
                query += f" ORDER BY {_validate_order_by(order_by)}"
            result = await repo_query(query)
            objects: List[T] = []
            for obj in result:
                try:
                    objects.append(cls(**obj))
                except Exception as e:
                    logger.critical(f"Error creating object: {str(e)}")
            return objects
        except Exception as e:
            logger.error(f"Error fetching all {cls.table_name}: {str(e)}")
            logger.exception(e)
            raise DatabaseOperationError(e)

    @classmethod
    async def get(cls: Type[T], id: str) -> T:
        if not id:
            raise InvalidInputError("ID cannot be empty")
        try:
            table_name = cls.table_name
            if not table_name:
                # Fall back to prefix parsing for polymorphic lookups.
                table_name = id.split(":", 1)[0] if ":" in id else id
                found_class = cls._get_class_by_table_name(table_name)
                if not found_class:
                    raise InvalidInputError(f"No class found for table {table_name}")
                cls = cast(Type[T], found_class)

            record_id = _normalize_model_id(id, table_name)
            result = await repo_query(
                f"SELECT * FROM {table_name} WHERE id = :id",
                {"id": record_id},
            )
            if result:
                return cls(**result[0])
            raise NotFoundError(f"{table_name} with id {id} not found")
        except NotFoundError:
            raise
        except Exception as e:
            logger.error(f"Error fetching object with id {id}: {str(e)}")
            logger.exception(e)
            raise NotFoundError(f"Object with id {id} not found - {str(e)}")

    @classmethod
    def _get_class_by_table_name(cls, table_name: str) -> Optional[Type["ObjectModel"]]:
        """Find the appropriate subclass based on table_name."""

        def get_all_subclasses(c: Type["ObjectModel"]) -> List[Type["ObjectModel"]]:
            all_subclasses: List[Type["ObjectModel"]] = []
            for subclass in c.__subclasses__():
                all_subclasses.append(subclass)
                all_subclasses.extend(get_all_subclasses(subclass))
            return all_subclasses

        for subclass in get_all_subclasses(ObjectModel):
            if hasattr(subclass, "table_name") and subclass.table_name == table_name:
                return subclass
        return None

    async def save(self) -> None:
        """Save the model to the database."""
        try:
            self.model_validate(self.model_dump(), strict=True)
            data = self._prepare_save_data()

            repo_result: Union[List[Dict[str, Any]], Dict[str, Any]]
            if self.id is None:
                data.pop("id", None)
                repo_result = await repo_create(self.__class__.table_name, data)
            else:
                data.pop("id", None)
                logger.debug(f"Updating record with id {self.id}")
                repo_result = await repo_update(
                    self.__class__.table_name, self.id, data
                )
            result_list: List[Dict[str, Any]] = (
                repo_result if isinstance(repo_result, list) else [repo_result]
            )
            for key, value in result_list[0].items():
                if hasattr(self, key):
                    if isinstance(getattr(self, key), BaseModel):
                        setattr(self, key, type(getattr(self, key))(**value))
                    else:
                        setattr(self, key, value)
        except ValidationError as e:
            logger.error(f"Validation failed: {e}")
            raise
        except RuntimeError:
            raise
        except Exception as e:
            logger.error(f"Error saving record: {e}")
            raise DatabaseOperationError(e)

    def _prepare_save_data(self) -> Dict[str, Any]:
        data = self.model_dump()
        return {
            key: value
            for key, value in data.items()
            if value is not None or key in self.__class__.nullable_fields
        }

    async def delete(self) -> bool:
        if self.id is None:
            raise InvalidInputError("Cannot delete object without an ID")
        try:
            logger.debug(f"Deleting record with id {self.id}")
            return await repo_delete_by_table(
                self.__class__.table_name, self.id
            )
        except Exception as e:
            logger.error(
                f"Error deleting {self.__class__.table_name} with id {self.id}: {str(e)}"
            )
            raise DatabaseOperationError(
                f"Failed to delete {self.__class__.table_name}"
            )

    async def relate(
        self, relationship: str, target_id: str, data: Optional[Dict] = None
    ) -> Any:
        if not relationship or not target_id or not self.id:
            raise InvalidInputError("Relationship and target ID must be provided")
        try:
            source_id = f"{self.__class__.table_name}:{self.id}"
            return await repo_relate(
                source=source_id, relationship=relationship, target=target_id, data=data
            )
        except Exception as e:
            logger.error(f"Error creating relationship: {str(e)}")
            logger.exception(e)
            raise DatabaseOperationError(e)

    @field_validator("created", "updated", mode="before")
    @classmethod
    def parse_datetime(cls, value):
        if isinstance(value, str):
            return datetime.fromisoformat(value.replace("Z", "+00:00"))
        return value


class RecordModel(BaseModel):
    model_config = ConfigDict(
        validate_assignment=True,
        arbitrary_types_allowed=True,
        extra="allow",
        from_attributes=True,
        defer_build=True,
    )

    record_id: ClassVar[str]
    auto_save: ClassVar[bool] = False
    _instances: ClassVar[Dict[str, "RecordModel"]] = {}

    def __new__(cls, **kwargs):
        if cls.record_id in cls._instances:
            instance = cls._instances[cls.record_id]
            if kwargs:
                for key, value in kwargs.items():
                    setattr(instance, key, value)
            return instance
        instance = super().__new__(cls)
        cls._instances[cls.record_id] = instance
        return instance

    def __init__(self, **kwargs):
        if not hasattr(self, "_initialized"):
            object.__setattr__(self, "__dict__", {})
            super().__init__(**kwargs)
            object.__setattr__(self, "_initialized", True)
            object.__setattr__(self, "_db_loaded", False)

    @classmethod
    def _singleton_table_and_id(cls) -> tuple[str, str]:
        """Map record_id like 'sunrise_note:default_models' to table and pk value."""
        if ":" not in cls.record_id:
            raise ValueError(f"Invalid record_id: {cls.record_id}")
        _, table_name = cls.record_id.split(":", 1)
        return table_name, cls.record_id

    async def _load_from_db(self):
        """Load data from database if not already loaded"""
        if not getattr(self, "_db_loaded", False):
            table_name, record_id = self._singleton_table_and_id()
            result = await repo_query(
                f"SELECT * FROM {table_name} WHERE id = :id",
                {"id": record_id},
            )
            if result:
                row = result[0]
                data = row.get("data") or {}
                if isinstance(data, dict):
                    for key, value in data.items():
                        if hasattr(self, key):
                            object.__setattr__(self, key, value)
                # Also load any top-level columns that map directly.
                for key, value in row.items():
                    if key != "data" and hasattr(self, key):
                        object.__setattr__(self, key, value)
            object.__setattr__(self, "_db_loaded", True)

    @classmethod
    async def get_instance(cls) -> "RecordModel":
        """Get or create the singleton instance and load from DB"""
        instance = cls()
        await instance._load_from_db()
        return instance

    @model_validator(mode="after")
    def auto_save_validator(self):
        if self.__class__.auto_save:
            logger.warning(
                f"Auto-save is enabled for {self.__class__.__name__} but update() is now async. Call await instance.update() manually."
            )
        return self

    async def update(self):
        """Persist the singleton as a JSONB row."""
        table_name, record_id = self._singleton_table_and_id()
        data = {
            field_name: getattr(self, field_name)
            for field_name, field_info in self.model_fields.items()
            if not str(field_info.annotation).startswith("typing.ClassVar")
        }
        await repo_upsert(table_name, record_id, {"data": data}, add_timestamp=True)

        result = await repo_query(
            f"SELECT * FROM {table_name} WHERE id = :id",
            {"id": record_id},
        )
        if result:
            row = result[0]
            loaded = row.get("data") or {}
            loaded.update({k: v for k, v in row.items() if k != "data"})
            for key, value in loaded.items():
                if hasattr(self, key):
                    object.__setattr__(self, key, value)
        return self

    @classmethod
    def clear_instance(cls):
        """Clear the singleton instance (useful for testing)"""
        if cls.record_id in cls._instances:
            del cls._instances[cls.record_id]

    async def patch(self, model_dict: dict):
        """Update model attributes from dictionary and save"""
        for key, value in model_dict.items():
            setattr(self, key, value)
        await self.update()
