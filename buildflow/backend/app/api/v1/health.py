"""Version 1 health-check endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_app_settings, get_db_session
from app.core.config import Settings
from app.schemas.health import HealthResponse, ReadinessResponse
from app.services.health import HealthService

router = APIRouter(prefix="/health", tags=["Health"])


@router.get("", response_model=HealthResponse, summary="Liveness check")
def health_check(
    settings: Settings = Depends(get_app_settings),
) -> HealthResponse:
    """Return service liveness status without hitting external dependencies."""
    return HealthService(settings).get_liveness()


@router.get("/ready", response_model=ReadinessResponse, summary="Readiness check")
def readiness_check(
    db: Session = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> ReadinessResponse:
    """Verify service and PostgreSQL database connectivity."""
    return HealthService(settings).get_readiness(db)

