"""Tests for environment-based PostgreSQL configuration and connectivity."""

import os

import pytest
from sqlalchemy import create_engine, text

from app.core.config import Settings
from app.core.exceptions import ServiceUnavailableError
from app.database.session import check_database_connection, dispose_engine, get_engine


def test_effective_database_url_prefers_explicit_database_url() -> None:
    settings = Settings(
        _env_file=None,
        DATABASE_URL="postgresql+psycopg://user_a:pass_a@db:5432/buildflow",
        POSTGRES_HOST="ignored-host",
        POSTGRES_DB="ignored_db",
        POSTGRES_USER="ignored_user",
        POSTGRES_PASSWORD="ignored_password",
    )
    assert (
        settings.effective_database_url
        == "postgresql+psycopg://user_a:pass_a@db:5432/buildflow"
    )


def test_effective_database_url_builds_from_postgres_env_vars() -> None:
    settings = Settings(
        _env_file=None,
        POSTGRES_HOST="postgres",
        POSTGRES_PORT=5432,
        POSTGRES_DB="buildflow_dev",
        POSTGRES_USER="bf_user",
        POSTGRES_PASSWORD="p@ss:word/123",
    )
    url = settings.effective_database_url
    assert url is not None
    assert url.startswith("postgresql+psycopg://bf_user:")
    assert "@postgres:5432/buildflow_dev" in url


def test_get_engine_raises_when_database_not_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    dispose_engine()
    monkeypatch.setattr(
        "app.database.session.get_settings",
        lambda: Settings(_env_file=None),
    )

    with pytest.raises(ServiceUnavailableError) as exc_info:
        get_engine()

    assert exc_info.value.code == "DATABASE_NOT_CONFIGURED"
    dispose_engine()


def test_get_engine_configures_pool_pre_ping(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    dispose_engine()
    monkeypatch.setattr(
        "app.database.session.get_settings",
        lambda: Settings(
            _env_file=None,
            DATABASE_URL="postgresql+psycopg://test_user:test_pass@localhost:5432/test_db",
            DB_POOL_SIZE=3,
            DB_MAX_OVERFLOW=5,
        ),
    )

    engine = get_engine()
    assert engine.pool._pre_ping is True  # noqa: SLF001
    dispose_engine()


def test_live_postgresql_connectivity() -> None:
    """Confirm backend can connect to a real PostgreSQL instance when configured.

    Set TEST_DATABASE_URL (or DATABASE_URL) to a running PostgreSQL database
    before running pytest to execute this live check.
    """
    live_url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    if not live_url:
        pytest.skip("TEST_DATABASE_URL / DATABASE_URL not set; skipping live PostgreSQL test.")

    engine = create_engine(live_url, pool_pre_ping=True)
    try:
        with engine.connect() as conn:
            assert conn.execute(text("SELECT 1")).scalar_one() == 1
    finally:
        engine.dispose()


def test_check_database_connection_helper() -> None:
    class _SessionStub:
        def execute(self, statement: object) -> object:
            assert "SELECT 1" in str(statement)

            class _Res:
                def scalar_one(self) -> int:
                    return 1

            return _Res()

    assert check_database_connection(_SessionStub()) is True  # type: ignore[arg-type]

