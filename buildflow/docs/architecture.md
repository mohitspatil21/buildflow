# BuildFlow — Technical Architecture Specification

**Document Status:** Proposed Architecture v1.0 (Awaiting Approval)  
**Source Requirements:** [requirements.md](./requirements.md)  
**Engineering Rules:** [AGENTS.md](../../AGENTS.md)  
**Scope:** Core MVP (Phase 1) + Phase 2 AI Service Boundary  

---

## 1. System Architecture Diagram

BuildFlow uses a **modular monolith** for the core SaaS backend, paired with asynchronous **Celery/Redis** background workers, **direct-to-S3** media/document transfers, and a **separately deployable AI service** (activated in Phase 2) isolated behind explicit API/queue contracts.

```mermaid
flowchart TB
    subgraph Clients["Users & External Stakeholders"]
        Mobile["Site Engineer / Store Keeper (Mobile Web - 4G)"]
        Desktop["Owner / PM / Accounts (Desktop Web)"]
        Portal["Client / Architect (Read-Only Portal)"]
    end

    subgraph Edge["Edge & CDN"]
        CDN["CloudFront / ALB (TLS, Routing, Rate Limit)"]
    end

    subgraph FrontendLayer["Frontend (Next.js + TypeScript)"]
        NextApp["Next.js App Router + Tailwind CSS"]
    end

    subgraph CoreBackend["Core Backend — Modular Monolith (FastAPI)"]
        APIRoutes["REST API v1 Routers (Validation & Auth Guards)"]
        subgraph DomainModules["Domain Service Modules"]
            M_Auth["auth & tenants"]
            M_Proj["projects & dpr"]
            M_BOQ["boq & finance"]
            M_Proc["procurement & inventory"]
            M_Lab["labour & ra_billing"]
            M_Doc["documents & portal"]
            M_Audit["audit"]
        end
        RepoLayer["Tenant-Scoped Repositories (SQLAlchemy)"]
    end

    subgraph AsyncLayer["Async Processing"]
        Redis[("Redis (Broker, OTP, Cache, Rate Limits)")]
        Celery["Celery Workers (Exports, PDFs, SMS/OTP, Alerts)"]
        Beat["Celery Beat (Scheduled Digests & Cleanups)"]
    end

    subgraph DataLayer["Data & Object Storage"]
        PG[("PostgreSQL (Shared Schema + organization_id + RLS)")]
        S3[("S3-Compatible Storage (Photos, Drawings, Exports)")]
    end

    subgraph Phase2AI["Separately Deployable AI Service (Phase 2)"]
        AISvc["ai-service (FastAPI / Worker)"]
        VectorDB[("pgvector / Vector Index (Tenant-Scoped)")]
        OpenAI["OpenAI API (Embeddings & LLM)"]
    end

    Mobile --> CDN
    Desktop --> CDN
    Portal --> CDN
    CDN --> NextApp
    NextApp -- "REST / JSON (HTTPS)" --> APIRoutes
    Mobile -- "Presigned PUT/GET (Direct Binary)" --> S3
    Desktop -- "Presigned PUT/GET (Direct Binary)" --> S3
    Portal -- "Presigned GET (Shared Docs)" --> S3

    APIRoutes --> DomainModules
    DomainModules --> RepoLayer
    RepoLayer --> PG

    DomainModules -- "OTP / Cache / Enqueue" --> Redis
    Redis --> Celery
    Beat --> Redis
    Celery --> PG
    Celery --> S3
    APIRoutes -- "Generate Presigned URLs" --> S3

    DomainModules -. "Phase 2: Scoped RAG Query" .-> AISvc
    Celery -. "Phase 2: Document Index Job" .-> AISvc
    AISvc -.-> S3
    AISvc -.-> VectorDB
    AISvc -.-> OpenAI
```

---

## 2. Component Responsibilities

### 2.1 Frontend (`buildflow/frontend/` — Next.js + TypeScript + Tailwind CSS)
- **Presentation & UX:** Mobile-first responsive UI for site teams (DPRs, attendance, GRNs, petty cash) and data-dense desktop workflows for office teams (BOQ, POs, RA bills, Cost vs. Budget dashboards, Audit log viewer).
- **Client/Architect Portal:** Dedicated route group (`/portal/*`) rendering only permitted read-only views (milestones, shared DPRs, shared GFC drawings).
- **Direct Media Handling:** Compresses site photos client-side before uploading directly to S3 via backend-issued presigned URLs; persists unfinished DPR drafts locally (`localStorage`) to survive flaky 4G site connectivity.
- **API Client:** Typed REST client generated from FastAPI's OpenAPI schema; contains **zero** business rules, tax formulas, or authorization truth (UI hides unauthorized actions for UX, while backend enforces security).

### 2.2 Core Backend (`buildflow/backend/` — FastAPI Modular Monolith)
Structured internally as isolated domain modules with strict dependency boundaries:
- **API Layer (`api/v1/`):** Thin HTTP route handlers responsible only for request parsing (Pydantic v2), auth/RBAC dependency injection, calling application services, and mapping domain exceptions to HTTP responses. **No business logic in route handlers.**
- **Domain Modules (`modules/`):**
  - `tenants` & `auth`: Organization registration, user invitations, Email/Password & Phone OTP authentication, JWT/refresh session management, RBAC role & project membership checks.
  - `projects` & `dpr`: Configurable project templates, WBS tasks/milestones, DPR lifecycle (`Draft` → `Submitted` → `RevisionRequested` → `Approved`), client visibility flags.
  - `boq` & `finance`: BOQ baseline management, Budget vs. Committed vs. Actuals aggregation, operational GST/TDS calculations (`Decimal`), petty cash advances and expense approvals.
  - `procurement` & `inventory`: Vendor master, Material Indents, PO lifecycle, GRNs, append-only site stock ledger (`StockMovement`), and low-stock thresholds.
  - `labour` & `ra_billing`: Daily attendance, muster roll summaries, sub-contractor Work Orders, cumulative RA Bill calculations (retention, advances, GST, TDS).
  - `documents` & `portal`: Drawing sheet versioning (`v1`, `v2`, `Current/GFC`, `Superseded`), presigned S3 upload/download orchestration, and filtered read-only Client/Architect portal queries.
  - `audit`: Append-only audit log writer invoked by domain services for all security and financial/approval state transitions.
- **Persistence & Migrations:** SQLAlchemy 2.0 (async or sync pooled) + Alembic for 100% of schema migrations.

### 2.3 PostgreSQL (Primary Relational Database)
- Single source of truth for all transactional, relational, financial, and audit data.
- Enforces referential integrity, `NUMERIC(14,2)` / `NUMERIC(14,4)` precision for Indian currency (`INR`) and quantities, composite tenant indexes `(organization_id, ...)`, and optional Row-Level Security (RLS).

### 2.4 Redis + Celery (`backend/workers/` — Background Jobs & Ephemeral State)
- **Redis:** Stores short-lived OTP codes (5-min TTL), auth rate-limit counters, revoked refresh token IDs, and serves as Celery's message broker and lightweight task-status store.
- **Celery Workers:** Execute slow or external-I/O operations off the HTTP request thread: PDF generation (POs, RA Bills, DPR bundles), CSV exports (GST/TDS registers, Muster Rolls, Stock Ledgers), SMS/OTP gateway calls, and email/in-app notifications.

### 2.5 S3-Compatible Object Storage
- Stores all binary assets: DPR site photos, delivery challans, petty cash receipts, architectural/structural PDFs and `.dwg`/`.dxf` CAD files, and generated export files.
- Uses private buckets only; access is exclusively via short-lived presigned URLs minted by FastAPI after verifying tenant + project + role permissions.

### 2.6 Separately Deployable AI Service (`buildflow/ai-service/` — Phase 2)
- **Justification for Separate Deployment:**
  1. **Dependency & Resource Isolation:** Embedding/chunking pipelines (PDF parsers, OCR/vision, vector clients, OpenAI SDK) bring heavy dependencies and bursty CPU/memory usage that should not bloat or crash core transactional FastAPI containers.
  2. **Failure & Latency Isolation:** LLM calls (2–15 seconds, external API rate limits) must never exhaust core web worker threads needed for sub-300 ms site CRUD operations.
  3. **Security & Cost Governance:** Centralizes OpenAI API keys, prompt templates, token budgets per tenant, and RAG retrieval logic in one boundary.
- **MVP Boundary:** Not deployed in MVP (Phase 1); Core Backend simply stores clean structured metadata and S3 object keys so Phase 2 indexing can attach cleanly via Celery/HTTP events without database refactoring.

---

## 3. Frontend–Backend Communication Flow

### 3.1 Standard REST API Pattern
1. **Protocol:** HTTPS REST + JSON under `/api/v1/...` with OpenAPI 3.1 contract as the single source of truth for TypeScript type generation.
2. **Request Headers:**
   - `Authorization: Bearer <access_jwt>` (or HTTP-only cookie session)
   - `X-Request-ID` (correlation ID propagated through FastAPI logs and Celery tasks)
   - `Idempotency-Key` (required on critical financial/stock creation endpoints: GRN submit, RA Bill create/approve, Petty Cash expense, Payment record) to prevent duplicate submissions on flaky 4G mobile networks.
3. **Standard Error Envelope:** Consistent JSON error schema (`code`, `message`, `details`, `request_id`) mapped cleanly to form field errors and toast notifications in Next.js.

### 3.2 Direct-to-S3 File Upload Flow (Photos, Drawings, Receipts)
Large files **never** pass through FastAPI request bodies:

```mermaid
sequenceDiagram
    actor User as Site Engineer (Next.js)
    participant API as FastAPI Backend
    participant DB as PostgreSQL
    participant S3 as S3 Object Storage

    User->>User: Compress photo client-side (if image)
    User->>API: POST /api/v1/projects/{pid}/uploads/presign (filename, mime, size, entity_type)
    API->>API: Verify JWT, org_id, project membership, RBAC & file size/type limits
    API->>DB: Insert FileObject (status=PENDING, s3_key=orgs/{oid}/projects/{pid}/...)
    API->>S3: Generate Presigned PUT URL (TTL 5 min, exact content-type & max size)
    API-->>User: Return { file_id, upload_url }
    User->>S3: HTTP PUT binary directly to S3
    S3-->>User: 200 OK
    User->>API: POST /api/v1/projects/{pid}/uploads/{file_id}/confirm
    API->>S3: HEAD object to verify existence & byte size
    API->>DB: Update FileObject (status=READY) + Audit Log (if drawing/document)
    API-->>User: 200 OK { file_id, status: READY }
```

---

## 4. Authentication & Authorization Flow

BuildFlow supports **Email + Password** (office users) and **`+91` Phone OTP** (field teams), issuing short-lived JWT access tokens + rotating refresh tokens.

```mermaid
sequenceDiagram
    actor User as User (Mobile / Desktop)
    participant FE as Next.js Frontend
    participant API as FastAPI Auth Module
    participant Redis as Redis
    participant SMS as SMS / OTP Gateway (via Celery)
    participant DB as PostgreSQL

    alt Phone OTP Login
        User->>FE: Enter +91 Mobile Number
        FE->>API: POST /api/v1/auth/otp/request
        API->>Redis: Check rate limit (max 5 / 15 min)
        API->>DB: Verify active user/invite for phone
        API->>Redis: Store hashed OTP (TTL 5 min, max 3 attempts)
        API->>SMS: Enqueue OTP SMS job
        API-->>FE: 202 Accepted (OTP Sent)
        User->>FE: Submit 6-digit OTP
        FE->>API: POST /api/v1/auth/otp/verify
        API->>Redis: Verify & consume OTP (single-use)
    else Email & Password Login
        User->>FE: Submit Email + Password
        FE->>API: POST /api/v1/auth/login
        API->>DB: Verify Argon2id password hash & active status
    end

    API->>DB: Fetch organization_id, role & session record
    API->>DB: Write Audit Log (LOGIN_SUCCESS)
    API-->>FE: Set HttpOnly Refresh Cookie + Return Access JWT (15 min TTL)

    Note over FE,API: Authenticated API Request
    FE->>API: GET /api/v1/projects/{pid}/dprs (Bearer Access JWT)
    API->>API: Validate JWT signature + expiry + extract (user_id, org_id, role)
    API->>DB: Verify user active + project membership + RBAC permission
    API-->>FE: 200 OK (Tenant & Role Scoped Data)
```

### Key Auth & RBAC Design Rules
- **Multi-Org Membership:** If a consultant/architect works with multiple BuildFlow contractor orgs, login returns available organizations; switching org issues a newly scoped Access JWT bound to the chosen `organization_id`.
- **RBAC Enforcement:** Route dependencies declare required permissions (e.g., `require_permission("ra_bill:approve")`), and domain services additionally check project assignment (`project_members`) and visibility flags (e.g., `Client / Architect` can only access `is_client_visible = true` DPRs/drawings).
- **Revocation:** Refresh tokens are stored hashed in PostgreSQL/Redis with rotation-on-use; logging out or deactivating a user immediately revokes their refresh family and invalidates active access within the short 15-min window (or immediately via Redis session blocklist for high-sensitivity revocations).

---

## 5. Multi-Tenant Data Isolation Strategy

BuildFlow uses a **Shared Database, Shared Schema** model in PostgreSQL with **multi-layered defense-in-depth** so tenant isolation never relies on a single check.

### Layer 1: Immutable Request Tenant Context
- FastAPI auth dependency extracts `organization_id` exclusively from the verified Access JWT.
- Request bodies/query parameters are **never** allowed to override `organization_id` for cross-tenant queries.

### Layer 2: Repository & ORM Scoping (Fail-Closed)
- Every tenant-owned table includes `organization_id UUID NOT NULL REFERENCES organizations(id)` and composite unique/foreign keys such as `(organization_id, id)` so even child records (e.g., `dpr_items`, `ra_bill_lines`, `stock_movements`) cannot accidentally link to a parent row from another tenant.
- All database access passes through a `TenantContext` / base repository (`BaseTenantRepository`) that requires `organization_id` at construction and appends `.where(Model.organization_id == ctx.organization_id)` to every `SELECT`, `UPDATE`, and `DELETE`.

### Layer 3: PostgreSQL Row-Level Security (RLS — Recommended Defense-in-Depth)
- At the start of each tenant-scoped DB transaction, the session sets:
  ```sql
  SET LOCAL app.current_organization_id = '<org-uuid>';
  ```
- PostgreSQL RLS policies on tenant tables enforce `organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid`, guaranteeing that even a developer bug in a raw SQL query or future reporting module cannot return another contractor's data.
- Celery workers explicitly set the same transaction-local context before executing tenant jobs.

### Layer 4: Storage, Cache & Test Isolation
- **S3 Keys:** Prefixed strictly as `orgs/{organization_id}/projects/{project_id}/{module}/{uuid}_{filename}`. Presigned URL generation verifies DB ownership (`organization_id`) before signing.
- **Redis Keys:** Prefixed as `bf:{env}:org:{organization_id}:...` (except pre-auth OTP/rate-limit keys scoped by phone/IP).
- **Automated Isolation Tests:** CI runs negative cross-tenant test suites verifying Tenant A cannot read, update, delete, export, or presign any Tenant B resource across every module.

---

## 6. AI Request Flow (Phase 2 — Separately Deployable `ai-service/`)

> **Phase Scope:** Deferred from MVP (`requirements.md` §6), but the architecture defines the exact integration boundary now so Phase 2 requires zero core schema rework.

```mermaid
sequenceDiagram
    actor User as PM / Owner (Next.js)
    participant CoreAPI as Core Backend (FastAPI)
    participant DB as PostgreSQL
    participant AISvc as ai-service (Separate Service)
    participant Vector as Vector Store (pgvector)
    participant LLM as OpenAI API (Embeddings / Chat)
    participant S3 as S3 Storage

    Note over CoreAPI,AISvc: Flow A — Async Document / BOQ / DPR Indexing
    CoreAPI->>AISvc: Enqueue / POST internal index event (org_id, project_id, doc_id, s3_key, visibility_scope)
    AISvc->>S3: Download document via internal scoped credentials
    AISvc->>AISvc: Parse PDF/text & chunk with metadata (org_id, project_id, doc_id, page)
    AISvc->>LLM: Generate Embeddings
    AISvc->>Vector: Upsert chunks + embeddings tagged with org_id & project_id

    Note over User,LLM: Flow B — User RAG Query (e.g. "What rebar grade is in STR-104 v2?")
    User->>CoreAPI: POST /api/v1/projects/{pid}/ai/ask { question }
    CoreAPI->>CoreAPI: Verify JWT, org_id, project membership & RBAC (exclude internal cost docs if Client role)
    CoreAPI->>AISvc: POST /internal/v1/rag/query (org_id, project_id, allowed_scopes, question)
    AISvc->>LLM: Embed question
    AISvc->>Vector: Similarity search WHERE org_id = X AND project_id = Y AND scope IN allowed_scopes
    AISvc->>LLM: Prompt with strict retrieved context + citation instructions
    LLM-->>AISvc: Grounded answer + chunk citations
    AISvc-->>CoreAPI: { answer, citations: [{ doc_id, page, version }], token_usage }
    CoreAPI->>DB: Log AI usage & audit record
    CoreAPI-->>User: 200 OK (Answer with clickable drawing/BOQ citations)
```

### AI Isolation & Safety Guarantees
- **Frontend never calls `ai-service` or OpenAI directly.** All requests pass through Core Backend so tenant membership, RBAC, and Client Portal visibility filters are strictly enforced before retrieval.
- **No Cross-Tenant Vector Leakage:** Vector queries always include mandatory hard metadata filters (`organization_id`, `project_id`, `is_superseded = false`, `visibility_scope`).
- **Rate Limits & Quotas:** Per-organization daily token/query quotas tracked in Redis/PostgreSQL to prevent runaway OpenAI costs on SMB plans.

---

## 7. Background Job Flow

Background jobs offload slow I/O, external APIs, and heavy document rendering from user-facing API requests.

```mermaid
sequenceDiagram
    actor User as Accounts / PM (Next.js)
    participant API as FastAPI Backend
    participant DB as PostgreSQL
    participant Redis as Redis Broker
    participant Worker as Celery Worker
    participant S3 as S3 Storage

    User->>API: POST /api/v1/projects/{pid}/exports (type=GST_TDS_REGISTER, date_range)
    API->>API: Verify RBAC & org_id
    API->>DB: Create ExportJob (id, org_id, status=QUEUED)
    API->>Redis: Enqueue Celery task generate_export(job_id, org_id)
    API-->>User: 202 Accepted { job_id, status: QUEUED }

    Worker->>Redis: Pull task generate_export
    Worker->>DB: Set RLS org context + mark ExportJob RUNNING
    Worker->>DB: Stream/query filtered ledger rows
    Worker->>Worker: Render CSV / PDF
    Worker->>S3: Upload file to orgs/{org_id}/exports/{job_id}.csv
    Worker->>DB: Mark ExportJob COMPLETED + store s3_key
    Note over Worker,DB: On failure: retry with exponential backoff (max 3), else mark FAILED + error summary

    User->>API: GET /api/v1/exports/{job_id} (poll or notification click)
    API->>DB: Verify org_id & job ownership
    API->>S3: Mint short-lived Presigned GET URL
    API-->>User: 200 OK { status: COMPLETED, download_url }
```

### MVP Celery Job Catalog
| Job Name | Trigger | Queue | Retry Policy |
| :--- | :--- | :--- | :--- |
| `send_otp_sms` | User OTP login request | `high_priority` | 2 retries (2s backoff), fail fast after TTL |
| `generate_po_pdf` / `generate_ra_bill_pdf` | PO / RA Bill approved or export requested | `default` | 3 retries (exponential backoff) |
| `generate_tabular_export` | CSV/PDF export (Muster, Stock, GST/TDS, DPR) | `exports` | 3 retries (exponential backoff) |
| `send_in_app_or_email_notification` | Indent/PO/RA/DPR state transitions | `notifications` | 5 retries (exponential backoff) |
| `cleanup_orphaned_uploads` | Celery Beat (nightly) | `maintenance` | Deletes `PENDING` S3 uploads older than 24h |

---

## 8. Deployment Architecture

### 8.1 Local Development (Docker Compose)
Single `infrastructure/docker-compose.yml` spins up the entire stack consistently across developer laptops:
- `frontend`: Next.js dev server (`:3000`)
- `backend`: FastAPI with Uvicorn hot-reload (`:8000`)
- `worker`: Celery worker connected to Redis (`backend` image, worker entrypoint)
- `beat`: Celery Beat scheduler
- `postgres`: PostgreSQL 16 (`:5432`) with persistent volume
- `redis`: Redis 7 (`:6379`)
- `minio`: S3-compatible object storage (`:9000` API, `:9001` Console) + auto-bucket init script
- `ai-service`: Defined under Docker Compose `profiles: ["ai"]` so it stays off by default during MVP development and starts cleanly when Phase 2 begins.

### 8.2 Production & Staging Architecture (AWS + GitHub Actions)

```mermaid
flowchart TB
    Users["Indian Web & Mobile Users"] --> R53["Route 53 DNS + AWS WAF"]
    R53 --> CF["CloudFront CDN (Static Assets & Edge TLS)"]
    CF --> ALB["Application Load Balancer (Public Subnets)"]

    subgraph VPC["AWS VPC (ap-south-1 Mumbai)"]
        subgraph PrivateApp["Private App Subnets — ECS Fargate"]
            ECS_FE["frontend (Next.js)"]
            ECS_API["backend (FastAPI)"]
            ECS_Worker["celery-worker + beat"]
            ECS_AI["ai-service (Phase 2)"]
        end

        subgraph PrivateData["Private Data Subnets"]
            RDS[("Amazon RDS PostgreSQL (Multi-AZ + PITR)")]
            ElastiCache[("Amazon ElastiCache Redis")]
        end
    end

    S3[("Amazon S3 (Private Bucket + Versioning + VPC Endpoint)")]
    Secrets["AWS Secrets Manager (DB, JWT, OTP, OpenAI Keys)"]
    CICD["GitHub Actions (Test -> Build ECR -> Alembic Migrate -> ECS Deploy)"]

    ALB --> ECS_FE
    ALB --> ECS_API
    ECS_FE --> ECS_API
    ECS_API --> RDS
    ECS_API --> ElastiCache
    ECS_API --> S3
    ECS_Worker --> RDS
    ECS_Worker --> ElastiCache
    ECS_Worker --> S3
    ECS_API -.-> ECS_AI
    ECS_AI -.-> S3
    ECS_AI -.-> RDS
    Secrets -. "Inject Env Vars at Runtime" .-> PrivateApp
    CICD -. "OIDC Deploy" .-> PrivateApp
```

- **Region:** `ap-south-1` (Mumbai) for lowest latency across Indian construction sites and Indian data residency alignment.
- **CI/CD Pipeline (GitHub Actions):**
  1. PR checks: Next.js lint/typecheck/build + FastAPI ruff/mypy/pytest (including cross-tenant isolation tests against ephemeral PostgreSQL & Redis).
  2. Build & push versioned Docker images to Amazon ECR.
  3. Run one-off ECS migration task (`alembic upgrade head`) before rolling service update (migrations must remain backward-compatible for zero-downtime deploys).
  4. Rolling deploy of `frontend`, `backend`, `celery-worker`, and `celery-beat`.

---

## 9. Technology Decisions, Reasons & Trade-Offs

### 9.1 Technology Selection Rationale

| Component | Choice | Why Chosen for BuildFlow |
| :--- | :--- | :--- |
| **Frontend** | Next.js + TypeScript + Tailwind CSS | Fast SSR/App Router performance on 4G mobile, shared TypeScript contracts, rapid responsive UI development for both site mobile web and office dashboards. |
| **Backend** | Python + FastAPI (Modular Monolith) | High developer velocity, Pydantic v2 input validation (required by `AGENTS.md`), automatic OpenAPI docs, native Python ecosystem alignment with Celery and Phase 2 AI/RAG. |
| **ORM & Migrations** | SQLAlchemy 2.0 + Alembic | Explicit relational modeling, strict `DECIMAL` financial support, repeatable versioned schema migrations (`AGENTS.md`). |
| **Database** | PostgreSQL (Shared Schema + `organization_id` + RLS) | ACID transactions for stock ledgers and RA billing, strong indexing, low ops overhead for hundreds/thousands of SMB tenants, native RLS defense-in-depth, future `pgvector` support. |
| **Background Jobs** | Redis + Celery | Mature Python task queue for PDFs, CSV exports, and OTP dispatch; Redis doubles for OTP TTLs and rate limiting without introducing another stateful service. |
| **File Storage** | S3-Compatible (MinIO local / AWS S3 prod) | Offloads large construction photos and CAD/PDF drawings from app servers via presigned URLs; scales cheaply with object versioning. |
| **AI Boundary** | Separate `ai-service/` (Phase 2) | Keeps heavy ML/LLM dependencies, latencies, and API keys decoupled from transactional PM/billing APIs while sharing S3 and tenant boundaries. |
| **Deployment** | Docker + GitHub Actions + AWS ECS Fargate (`ap-south-1`) | Container parity between local dev and prod; serverless container ops (no EC2/K8s cluster babysitting for a lean team) with Indian region low latency. |

### 9.2 Key Architectural Trade-Offs (For Your Review & Approval)

1. **Modular Monolith vs. Microservices for Core Modules**
   - *Chosen:* Modular monolith (`projects`, `boq`, `procurement`, `labour`, `documents` in one FastAPI codebase and one PostgreSQL DB).
   - *Trade-off:* Modules share deployment lifecycle and DB instance, which requires discipline to avoid cross-module spaghetti queries. However, **transactional consistency** (e.g., GRN updating both PO status and Stock Ledger, or RA Bill updating Project Actuals) is ACID-safe in one DB, and development velocity is 3–5× faster than managing 6 microservices + distributed sagas.
   - *Reversibility:* Module boundaries use service interfaces so any module can be extracted later if scale demands.

2. **Shared Schema + PostgreSQL RLS vs. Schema-per-Tenant**
   - *Chosen:* Shared schema with `organization_id` + SQLAlchemy base scoping + PostgreSQL RLS.
   - *Trade-off:* Requires strict discipline in every query and migration to include `organization_id` and RLS policies. Conversely, schema-per-tenant causes Alembic migration bottlenecks across 500+ contractor orgs and fragments DB connection pools. Shared schema scales cleanly for SMB SaaS and makes cross-org operational monitoring simple.

3. **Direct-to-S3 Presigned Uploads vs. Backend Multipart Upload Proxy**
   - *Chosen:* Direct-to-S3 presigned URLs with `confirm` callback.
   - *Trade-off:* Slightly more complex 3-step upload flow (`presign` → `PUT S3` → `confirm`) and requires nightly cleanup of abandoned `PENDING` uploads. The massive upside is zero file-buffering load on FastAPI workers and much higher reliability for site engineers uploading photos/drawings on slow 4G networks.

4. **PostgreSQL RLS Enabled from Day 1 vs. Application-Layer Filtering Only**
   - *Trade-off:* Enabling RLS from Day 1 adds minor complexity to Alembic migrations and Celery worker session setup (must set `app.current_organization_id` on every transaction, plus a bypass role only for migrations/admin scripts). Leaving RLS out simplifies setup initially, at the cost of relying 100% on application code to prevent cross-tenant bugs. **Recommendation:** Enable RLS from Day 1 on all tenant tables.

5. **ECS Fargate vs. Kubernetes (EKS) vs. Single EC2 Docker Compose**
   - *Chosen:* AWS ECS Fargate for production/staging, Docker Compose for local dev.
   - *Trade-off:* Fargate costs slightly more per vCPU than raw EC2, but eliminates server patching and Kubernetes control-plane complexity while giving clean scaling for `backend`, `celery-worker`, and Phase 2 `ai-service`.

6. **Remaining Minor Confirmations (Carried from `requirements.md` §8.3)**
   - **PO Approval Thresholds:** Mandatory approval for all POs in MVP vs. configurable amount threshold per role?
   - **OTP Provider:** SMS (Indian DLT-registered provider like MSG91/AWS SNS) vs. WhatsApp Business API for `+91` OTP?
   - **RLS Confirmation:** Confirm enabling PostgreSQL RLS policies from Day 1 alongside SQLAlchemy tenant scoping.

