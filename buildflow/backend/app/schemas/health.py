"""Health and readiness probe response schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Liveness check response."""

    status: Literal["ok"]
    service: str
    version: str
    environment: str
    timestamp: datetime


class DatabaseHealth(BaseModel):
    """Database connectivity status."""

    status: Literal["up", "down"]
    detail: str | None = None


class RedisHealth(BaseModel):
    """Redis connectivity status."""

    status: Literal["up", "down", "not_configured"]
    detail: str | None = None


class ReadinessResponse(BaseModel):
    """Readiness check response including backing PostgreSQL and Redis status."""

    status: Literal["ready", "not_ready"]
    service: str
    version: str
    environment: str
    database: DatabaseHealth
    redis: RedisHealth
    timestamp: datetime
