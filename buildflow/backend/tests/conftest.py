"""Pytest fixtures for BuildFlow backend tests."""

from collections.abc import Generator

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from app.core.config import get_settings
from app.database.session import dispose_engine
from app.main import create_app


@pytest.fixture
def app() -> Generator[FastAPI, None, None]:
    """Create a fresh FastAPI app instance per test."""
    dispose_engine()
    get_settings.cache_clear()
    application = create_app()
    yield application
    application.dependency_overrides.clear()
    dispose_engine()
    get_settings.cache_clear()


@pytest.fixture
def client(app: FastAPI) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient without raising unhandled server errors."""
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client
