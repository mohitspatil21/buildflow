# BuildFlow Local Infrastructure (Docker)

Docker-based local development environment for **PostgreSQL**, **Redis**, and the **FastAPI** backend.

## Architecture Overview

- **Images:**
  - `postgres:16-alpine` (official PostgreSQL 16 database image)
  - `redis:7-alpine` (official Redis 7 cache/broker image)
  - `buildflow-backend` (built from `../backend/Dockerfile` on `python:3.12-slim`)
- **Containers:** `buildflow-postgres`, `buildflow-redis`, and `buildflow-backend`.
- **Persistent Volumes:**
  - `buildflow_postgres_data` mounted at `/var/lib/postgresql/data` so database data survives `docker compose down`.
  - `buildflow_redis_data` mounted at `/data` for Redis persistence.
  - Bind mount `../backend:/app` (with anonymous `/app/.venv`) enables live code reload on `uvicorn --reload`.
- **Ports (Host : Container):**
  - `8000:8000` — FastAPI backend
  - `5432:5432` — PostgreSQL
  - `6379:6379` — Redis
- **Network:** All three containers share the private bridge network `buildflow_internal`. Inside this network, Docker's embedded DNS resolves `postgres:5432` and `redis:6379` directly for the backend container.

## Usage

From `buildflow/infrastructure/`:

```powershell
# 1. Create your local environment file
Copy-Item .env.example .env

# 2. Build and start all services
docker compose up --build

# 3. Verify health checks (Postgres, Redis, and FastAPI /api/v1/health/ready)
docker compose ps

# 4. Run Alembic migrations inside the backend container
docker compose exec backend alembic upgrade head

# 5. Run Pytest inside the backend container
docker compose exec backend pytest

# 6. Stop containers while keeping the persistent PostgreSQL volume
docker compose down
```

