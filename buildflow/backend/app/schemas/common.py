"""Common API response schemas."""

from typing import Any

from pydantic import BaseModel


class ErrorBody(BaseModel):
    """Standardized error payload returned by centralized exception handlers."""

    code: str
    message: str
    details: Any = None
    request_id: str | None = None


class ErrorResponse(BaseModel):
    """Top-level error response envelope."""

    error: ErrorBody

