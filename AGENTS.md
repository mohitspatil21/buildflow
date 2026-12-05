
# BuildFlow - AI Development Instructions

## Product
BuildFlow is a multi-tenant construction project management SaaS
for small and medium-sized contractors in India.

## Technology
- Frontend: Next.js, React, TypeScript, Tailwind CSS
- Backend: Python, FastAPI, SQLAlchemy, Alembic
- Database: PostgreSQL
- Cache and jobs: Redis, Celery
- AI: OpenAI API, embeddings, RAG
- Storage: S3-compatible object storage
- DevOps: Docker, GitHub Actions, AWS

## Architecture
- Start with a modular monolith.
- Keep frontend, backend and AI responsibilities separated.
- Use REST APIs between frontend and backend.
- Keep business logic out of route handlers.
- Use migrations for all database schema changes.

## Security
- Enforce organization-level tenant isolation.
- Enforce permissions on the backend.
- Never expose secrets in source code.
- Use environment variables for credentials.
- Validate all user input.
- Record important business actions in audit logs.

## Development Rules
- Never generate the entire application in one task.
- Work on one feature at a time.
- Explain the implementation before making major changes.
- Inspect existing files before editing.
- Write tests for important functionality.
- Run tests after making changes.
- Never silently remove existing functionality.
- Do not use mock data as if it were real production data.
- Ask before destructive database or Git operations.

## Completion Requirements
For every task, provide:
1. Files created or modified.
2. Explanation of the implementation.
3. Database or API changes.
4. Tests executed and their results.
5. Known limitations.
6. Suggested next step.
