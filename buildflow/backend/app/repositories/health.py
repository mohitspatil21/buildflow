"""Repository for PostgreSQL and Redis health checks."""

import redis
from sqlalchemy.orm import Session

from app.database.session import check_database_connection


class HealthRepository:
    """Performs low-level backing service connectivity probes."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def ping(self) -> bool:
        """Execute a lightweight SELECT 1 query to verify PostgreSQL connectivity."""
        return check_database_connection(self.db)

    @staticmethod
    def ping_redis(redis_url: str) -> bool:
        """Execute Redis PING using a short socket timeout."""
        client = redis.Redis.from_url(
            redis_url,
            socket_connect_timeout=2,
            socket_timeout=2,
        )
        try:
            return bool(client.ping())
        finally:
            client.close()
