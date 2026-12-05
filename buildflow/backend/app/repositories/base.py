"""Base repository abstractions with SQLAlchemy 2.0 and tenant scoping."""

from typing import Generic, TypeVar
from uuid import UUID

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.database.base import Base

ModelT = TypeVar("ModelT", bound=Base)


class BaseRepository(Generic[ModelT]):
    """Generic SQLAlchemy 2.0 repository base class."""

    def __init__(self, db: Session, model: type[ModelT]) -> None:
        self.db = db
        self.model = model

    def add(self, instance: ModelT) -> ModelT:
        """Stage a new ORM instance in the current session."""
        self.db.add(instance)
        return instance


class TenantScopedRepository(BaseRepository[ModelT], Generic[ModelT]):
    """Repository base that enforces organization_id filtering on all queries."""

    def __init__(
        self, db: Session, model: type[ModelT], organization_id: UUID
    ) -> None:
        super().__init__(db=db, model=model)
        self.organization_id = organization_id

    def base_query(self) -> Select[tuple[ModelT]]:
        """Return a SELECT statement scoped strictly to organization_id."""
        org_col = getattr(self.model, "organization_id")
        return select(self.model).where(org_col == self.organization_id)

