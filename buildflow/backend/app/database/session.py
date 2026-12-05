"""SQLAlchemy 2.0 engine and session lifecycle management."""

from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.exceptions import ServiceUnavailableError


@lru_cache
def get_engine() -> Engine:
    """Create and cache the SQLAlchemy Engine from environment settings."""
    settings = get_settings()
    database_url = settings.effective_database_url
    if not database_url:
        raise ServiceUnavailableError(
            "Database connection is not configured (DATABASE_URL is missing).",
            code="DATABASE_NOT_CONFIGURED",
        )

    return create_engine(
        database_url,
        pool_pre_ping=True,
        pool_size=settings.DB_POOL_SIZE,
        max_overflow=settings.DB_MAX_OVERFLOW,
        pool_timeout=settings.DB_POOL_TIMEOUT,
        echo=settings.DB_ECHO,
    )


@lru_cache
def get_session_factory() -> sessionmaker[Session]:
    """Return a cached SQLAlchemy sessionmaker bound to the configured engine."""
    return sessionmaker(
        bind=get_engine(),
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped SQLAlchemy Session per request and always close it."""
    session_factory = get_session_factory()
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


def check_database_connection(db: Session) -> bool:
    """Run a lightweight SELECT 1 query to verify PostgreSQL connectivity."""
    return db.execute(text("SELECT 1")).scalar_one() == 1


def dispose_engine() -> None:
    """Dispose cached engine connections on application shutdown."""
    if get_engine.cache_info().currsize > 0:
        get_engine().dispose()
        get_session_factory.cache_clear()
        get_engine.cache_clear()

