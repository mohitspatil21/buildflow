"""Tests for /api/v1/health and /api/v1/health/ready endpoints."""

from collections.abc import Generator

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy.exc import OperationalError

from app.api.dependencies import get_app_settings, get_db_session
from app.core.config import Settings


class _FakeScalarResult:
    def __init__(self, value: int) -> None:
        self._value = value

    def scalar_one(self) -> int:
        return self._value


class _FakeHealthySession:
    def execute(self, _statement: object) -> _FakeScalarResult:
        return _FakeScalarResult(1)


class _FakeFailingSession:
    def execute(self, _statement: object) -> object:
        raise OperationalError("SELECT 1", {}, Exception("connection refused"))


def test_health_liveness_returns_200(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"X-Request-ID": "health-req-1"})
    assert response.status_code == 200
    assert response.headers["X-Request-ID"] == "health-req-1"

    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "BuildFlow API"
    assert data["version"] == "0.1.0"
    assert "timestamp" in data


def test_readiness_returns_200_with_healthy_db_session(
    app: FastAPI, client: TestClient
) -> None:
    def override_db() -> Generator[_FakeHealthySession, None, None]:
        yield _FakeHealthySession()

    app.dependency_overrides[get_db_session] = override_db
    app.dependency_overrides[get_app_settings] = lambda: Settings(_env_file=None)
    response = client.get("/api/v1/health/ready")
    assert response.status_code == 200

    data = response.json()
    assert data["status"] == "ready"
    assert data["database"] == {"status": "up", "detail": None}
    assert data["redis"] == {"status": "not_configured", "detail": None}


def test_readiness_returns_503_when_db_raises_sqlalchemy_error(
    app: FastAPI, client: TestClient
) -> None:
    def override_db() -> Generator[_FakeFailingSession, None, None]:
        yield _FakeFailingSession()

    app.dependency_overrides[get_db_session] = override_db
    response = client.get("/api/v1/health/ready")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "DATABASE_UNAVAILABLE"


def test_readiness_returns_503_when_database_url_missing(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(
        "app.database.session.get_settings",
        lambda: Settings(_env_file=None),
    )

    response = client.get("/api/v1/health/ready")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "DATABASE_NOT_CONFIGURED"
