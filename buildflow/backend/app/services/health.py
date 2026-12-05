"""Health and readiness check business logic."""

from datetime import datetime, timezone
import logging

from redis.exceptions import RedisError
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import ServiceUnavailableError
from app.repositories.health import HealthRepository
from app.schemas.health import (
    DatabaseHealth,
    HealthResponse,
    ReadinessResponse,
    RedisHealth,
)

logger = logging.getLogger(__name__)


class HealthService:
    """Provides liveness and backing-service readiness checks."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def get_liveness(self) -> HealthResponse:
        """Return basic application liveness metadata."""
        return HealthResponse(
            status="ok",
            service=self.settings.APP_NAME,
            version=self.settings.APP_VERSION,
            environment=self.settings.ENVIRONMENT,
            timestamp=datetime.now(timezone.utc),
        )

    def get_readiness(self, db: Session) -> ReadinessResponse:
        """Verify PostgreSQL (and Redis, if configured) connectivity."""
        repo = HealthRepository(db)
        try:
            is_db_up = repo.ping()
        except SQLAlchemyError as exc:
            logger.warning("Readiness database check failed")
            raise ServiceUnavailableError(
                "Database is unreachable.",
                code="DATABASE_UNAVAILABLE",
            ) from exc

        if not is_db_up:
            raise ServiceUnavailableError(
                "Database ping returned unexpected result.",
                code="DATABASE_UNAVAILABLE",
            )

        redis_health = RedisHealth(status="not_configured")
        redis_url = self.settings.effective_redis_url
        if redis_url:
            try:
                if repo.ping_redis(redis_url):
                    redis_health = RedisHealth(status="up")
                else:
                    raise ServiceUnavailableError(
                        "Redis ping returned unexpected result.",
                        code="REDIS_UNAVAILABLE",
                    )
            except RedisError as exc:
                logger.warning("Readiness Redis check failed")
                raise ServiceUnavailableError(
                    "Redis is unreachable.",
                    code="REDIS_UNAVAILABLE",
                ) from exc

        return ReadinessResponse(
            status="ready",
            service=self.settings.APP_NAME,
            version=self.settings.APP_VERSION,
            environment=self.settings.ENVIRONMENT,
            database=DatabaseHealth(status="up"),
            redis=redis_health,
            timestamp=datetime.now(timezone.utc),
        )
