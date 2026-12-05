# BuildFlow Backend

Initial modular-monolith FastAPI backend foundation for **BuildFlow**.

## Tech Stack (Foundation)

- **Python** (3.12+) & **FastAPI**
- **SQLAlchemy 2.0** & **Alembic**
- **PostgreSQL** (`psycopg` v3 driver)
- **Redis** (`redis-py`)
- **Pydantic v2** & **pydantic-settings**
- **Pytest** & **HTTPX**

## Folder Structure

```text
backend/
├── alembic/            # Alembic migration environment and version scripts
├── alembic.ini         # Alembic configuration (URL loaded dynamically from env)
├── app/
│   ├── api/            # Versioned FastAPI routers (/api/v1) and dependencies
│   ├── core/           # Config, structured JSON logging, exceptions, middleware
│   ├── database/       # SQLAlchemy 2.0 engine, session lifecycle, Base & mixins
│   ├── models/         # ORM models package (Base registry)
│   ├── repositories/   # Database access & TenantScopedRepository base class
│   ├── schemas/        # Pydantic request/response schemas
│   ├── services/       # Application business logic
│   └── main.py         # FastAPI application factory and entrypoint
├── tests/              # Pytest unit and API tests
├── .env.example        # Environment variable template (no real credentials)
├── Dockerfile          # Container build for local Docker Compose & deployment
├── pyproject.toml      # Project metadata & Pytest settings
└── requirements.txt    # Pinned runtime and test dependencies
```

## How Database Connection Works

1. **Environment-Based Configuration (`app/core/config.py`):**
   `Settings` loads configuration from OS environment variables and `.env` (no credentials are hardcoded in Python or `alembic.ini`). It accepts either `DATABASE_URL` directly or discrete `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` variables (convenient for Docker Compose), assembling a `postgresql+psycopg://...` URL safely via `sqlalchemy.engine.URL.create(...)`.
2. **Engine & Pooling (`app/database/session.py`):**
   `get_engine()` lazily builds and caches a SQLAlchemy 2.0 `Engine` with `pool_pre_ping=True`, `DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, and `DB_POOL_TIMEOUT`. If database configuration is missing, it raises `ServiceUnavailableError` (`DATABASE_NOT_CONFIGURED`).
3. **Request Session Lifecycle (`app/api/dependencies.py`):**
   FastAPI routes inject `get_db_session`, which yields one SQLAlchemy `Session` per HTTP request and closes it in a `finally` block.
4. **Connectivity Check (`GET /api/v1/health/ready`):**
   `HealthService.get_readiness` executes `SELECT 1` via `HealthRepository` / `check_database_connection()` (and pings Redis if `REDIS_URL`/`REDIS_HOST` is configured), returning `200 ready` or `503 Service Unavailable`.

## How Alembic Migrations Work

1. `alembic.ini` intentionally leaves `sqlalchemy.url` blank.
2. `alembic/env.py` calls `get_settings().effective_database_url` at runtime and sets `target_metadata = Base.metadata` from `app.models`.
3. Every future ORM model imported into `app/models/__init__.py` uses `Base` (`NAMING_CONVENTION` in `app/database/base.py`), ensuring deterministic constraint names for PostgreSQL migrations.

```powershell
# Inspect current revision (requires running PostgreSQL + configured env)
alembic current

# Autogenerate a migration after adding/updating models
alembic revision --autogenerate -m "describe_change"

# Apply all pending migrations
alembic upgrade head
```

## Setup & Installation (Local Python)

From `buildflow/backend/`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env with your local PostgreSQL and Redis settings
```

## Running the Backend

```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Endpoints:
- **Liveness:** `GET http://localhost:8000/api/v1/health`
- **Readiness (PostgreSQL + Redis check):** `GET http://localhost:8000/api/v1/health/ready`
- **Swagger UI:** `http://localhost:8000/api/v1/docs`

## Running Tests

```powershell
pytest
# To also execute the live PostgreSQL connectivity test:
$env:TEST_DATABASE_URL="postgresql+psycopg://<user>:<password>@localhost:5432/buildflow"
pytest tests/test_database_connectivity.py
```
