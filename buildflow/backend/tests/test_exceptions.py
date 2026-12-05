"""Tests for centralized exception handlers and request ID propagation."""

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.core.exceptions import ConflictError, NotFoundError


class _SamplePayload(BaseModel):
    quantity: int


def test_app_exception_returns_structured_error_envelope(
    app: FastAPI, client: TestClient
) -> None:
    @app.get("/api/v1/_test/not-found")
    def raise_not_found() -> None:
        raise NotFoundError("Project not found.", details={"resource": "project"})

    @app.get("/api/v1/_test/conflict")
    def raise_conflict() -> None:
        raise ConflictError("Duplicate code.")

    response = client.get(
        "/api/v1/_test/not-found",
        headers={"X-Request-ID": "trace-404"},
    )
    assert response.status_code == 404
    assert response.headers["X-Request-ID"] == "trace-404"
    body = response.json()
    assert body["error"]["code"] == "NOT_FOUND"
    assert body["error"]["message"] == "Project not found."
    assert body["error"]["details"] == {"resource": "project"}
    assert body["error"]["request_id"] == "trace-404"

    conflict_resp = client.get("/api/v1/_test/conflict")
    assert conflict_resp.status_code == 409
    assert conflict_resp.json()["error"]["code"] == "CONFLICT"


def test_validation_error_returns_422_envelope(
    app: FastAPI, client: TestClient
) -> None:
    @app.post("/api/v1/_test/validate")
    def validate_item(payload: _SamplePayload) -> _SamplePayload:
        return payload

    response = client.post("/api/v1/_test/validate", json={"quantity": "not-an-int"})
    assert response.status_code == 422
    body = response.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    assert isinstance(body["error"]["details"], list)
    assert body["error"]["request_id"] is not None


def test_unhandled_exception_hides_internal_details(
    app: FastAPI, client: TestClient
) -> None:
    @app.get("/api/v1/_test/boom")
    def raise_boom() -> None:
        raise RuntimeError("sensitive internal traceback detail")

    response = client.get("/api/v1/_test/boom")
    assert response.status_code == 500
    body = response.json()
    assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert "sensitive internal traceback detail" not in response.text

