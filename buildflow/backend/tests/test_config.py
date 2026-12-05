"""Tests for environment configuration, logging, and tenant repository base."""

import json
import logging
from uuid import uuid4

from sqlalchemy import String
from sqlalchemy.dialects.postgresql import UUID as PG_UUID, dialect as pg_dialect
from sqlalchemy.orm import Mapped, mapped_column

from app.core.config import Settings
from app.core.logging import JsonFormatter, set_request_id
from app.database.base import Base
from app.repositories.base import TenantScopedRepository


class _DummyTenantModel(Base):
    __tablename__ = "dummy_tenant_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    organization_id: Mapped[str] = mapped_column(PG_UUID(as_uuid=True), nullable=False)


def test_settings_normalizes_prefix_and_cors() -> None:
    settings = Settings(
        API_V1_PREFIX="api/v1/",
        CORS_ORIGINS="http://localhost:3000, https://app.buildflow.in",
    )
    assert settings.API_V1_PREFIX == "/api/v1"
    assert settings.CORS_ORIGINS == [
        "http://localhost:3000",
        "https://app.buildflow.in",
    ]


def test_json_formatter_includes_request_id_and_extras() -> None:
    formatter = JsonFormatter()
    set_request_id("req-abc-123")
    try:
        record = logging.LogRecord(
            name="buildflow.test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="Test structured log",
            args=(),
            exc_info=None,
        )
        record.status_code = 200
        parsed = json.loads(formatter.format(record))
    finally:
        set_request_id(None)

    assert parsed["level"] == "INFO"
    assert parsed["logger"] == "buildflow.test"
    assert parsed["message"] == "Test structured log"
    assert parsed["request_id"] == "req-abc-123"
    assert parsed["status_code"] == 200


def test_tenant_scoped_repository_filters_by_organization_id() -> None:
    org_id = uuid4()
    repo = TenantScopedRepository(db=None, model=_DummyTenantModel, organization_id=org_id)  # type: ignore[arg-type]
    compiled = str(
        repo.base_query().compile(
            dialect=pg_dialect(), compile_kwargs={"literal_binds": True}
        )
    )
    assert "dummy_tenant_items.organization_id" in compiled
    assert str(org_id) in compiled

