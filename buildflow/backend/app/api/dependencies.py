"""Shared FastAPI dependency providers."""

from collections.abc import Generator

from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.database.session import get_db


def get_app_settings() -> Settings:
    """Provide cached application settings."""
    return get_settings()


def get_db_session() -> Generator[Session, None, None]:
    """Provide a request-scoped SQLAlchemy session."""
    yield from get_db()

