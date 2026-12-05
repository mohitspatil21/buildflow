# BuildFlow — PostgreSQL Database Design Specification

**Document Status:** Proposed Schema v1.0 (Awaiting Approval — No SQLAlchemy Models Generated Yet)  
**Target RDBMS:** PostgreSQL 16  
**Sources:** [requirements.md](./requirements.md), [architecture.md](./architecture.md), [AGENTS.md](../../AGENTS.md)  

---

## 1. Database Design Overview & Conventions

### 1.1 Architectural Principles
- **Multi-Tenant Shared Schema:** All tenants share one PostgreSQL database and `public` schema (or dedicated app schema) with mandatory `organization_id` ownership on every tenant-scoped table, composite tenant-safe foreign keys, and PostgreSQL Row-Level Security (RLS).
- **Multi-Organization Users:** `users` is a global identity table (`email` and `phone_e164` unique globally). Users join one or more organizations via `organization_memberships` and are scoped to projects via `project_memberships`.
- **Financial & Measurement Precision:** All monetary values use `NUMERIC(14, 2)` (INR `₹`, exact paisa precision). Quantities use `NUMERIC(14, 4)`. Percentages (GST, TDS, retention, progress) use `NUMERIC(5, 2)`. Floating-point types (`FLOAT`, `REAL`) are prohibited.
- **UUID Primary Keys:** Every table uses `UUID PRIMARY KEY DEFAULT gen_random_uuid()` (PostgreSQL native `gen_random_uuid()`).
- **UTC Timestamps:** All date-time fields use `TIMESTAMPTZ NOT NULL DEFAULT now()` stored in UTC and formatted to `Asia/Kolkata` (IST) at presentation/export layers.
- **Immutable Ledgers:** `inventory_transactions` and `audit_logs` are append-only (`INSERT` only; corrections are recorded as offsetting entries rather than destructive updates).
- **Soft-Archival vs. Hard Delete:** Business records (`projects`, `suppliers`, `materials`, `boq_items`) use `status` / `archived_at` / `is_active` rather than cascading deletes to preserve financial and audit history.
- **Migration Discipline:** 100% of tables, constraints, indexes, and RLS policies will be created and evolved via Alembic migrations.

### 1.2 Table Classification
| Scope | Tables |
| :--- | :--- |
| **Global Identity & Root** | `organizations`, `users`, `refresh_tokens` |
| **Tenant Membership & RBAC** | `organization_memberships`, `project_memberships` |
| **Storage & Async System** | `file_objects`, `notifications`, `export_jobs`, `audit_logs` |
| **Projects & Site Execution** | `projects`, `milestones`, `tasks`, `daily_site_reports`, `daily_site_report_tasks`, `daily_site_report_attachments` |
| **Budgets, Expenses & Approvals** | `boq_items`, `project_budgets`, `expenses`, `petty_cash_advances`, `approval_requests` |
| **Procurement & Inventory** | `materials`, `suppliers`, `material_indents`, `material_indent_items`, `purchase_orders`, `purchase_order_items`, `goods_receipt_notes`, `inventory_transactions` |
| **Labour & RA Billing** | `labour_attendance`, `subcontractor_work_orders`, `ra_bills` |
| **Documents & Versioning** | `documents`, `document_versions` |

---

## 2. Mermaid ER Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERSHIPS : has
    USERS ||--o{ ORGANIZATION_MEMBERSHIPS : joins
    USERS ||--o{ REFRESH_TOKENS : owns
    ORGANIZATIONS ||--o{ REFRESH_TOKENS : scopes

    ORGANIZATIONS ||--o{ PROJECTS : owns
    PROJECTS ||--o{ PROJECT_MEMBERSHIPS : assigns
    ORGANIZATION_MEMBERSHIPS ||--o{ PROJECT_MEMBERSHIPS : grants

    PROJECTS ||--o{ MILESTONES : contains
    MILESTONES ||--o{ TASKS : groups
    PROJECTS ||--o{ TASKS : contains
    TASKS ||--o{ TASKS : subtasks

    PROJECTS ||--o{ DAILY_SITE_REPORTS : logs
    DAILY_SITE_REPORTS ||--o{ DAILY_SITE_REPORT_TASKS : tracks
    TASKS ||--o{ DAILY_SITE_REPORT_TASKS : updates
    DAILY_SITE_REPORTS ||--o{ DAILY_SITE_REPORT_ATTACHMENTS : attaches
    FILE_OBJECTS ||--o{ DAILY_SITE_REPORT_ATTACHMENTS : backs

    PROJECTS ||--o{ BOQ_ITEMS : defines
    PROJECTS ||--o{ PROJECT_BUDGETS : allocates
    PROJECTS ||--o{ EXPENSES : incurs
    BOQ_ITEMS ||--o{ EXPENSES : classifies
    SUPPLIERS ||--o{ EXPENSES : bills
    PURCHASE_ORDERS ||--o{ EXPENSES : links
    PROJECTS ||--o{ PETTY_CASH_ADVANCES : issues
    PROJECTS ||--o{ APPROVAL_REQUESTS : governs

    ORGANIZATIONS ||--o{ MATERIALS : catalogs
    ORGANIZATIONS ||--o{ SUPPLIERS : registers
    PROJECTS ||--o{ MATERIAL_INDENTS : requests
    MATERIAL_INDENTS ||--o{ MATERIAL_INDENT_ITEMS : lists
    MATERIALS ||--o{ MATERIAL_INDENT_ITEMS : specifies

    PROJECTS ||--o{ PURCHASE_ORDERS : places
    SUPPLIERS ||--o{ PURCHASE_ORDERS : fulfills
    MATERIAL_INDENTS ||--o{ PURCHASE_ORDERS : converts_to
    PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_ITEMS : contains
    MATERIALS ||--o{ PURCHASE_ORDER_ITEMS : orders

    PROJECTS ||--o{ GOODS_RECEIPT_NOTES : receives
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPT_NOTES : receives_against
    PROJECTS ||--o{ INVENTORY_TRANSACTIONS : tracks
    MATERIALS ||--o{ INVENTORY_TRANSACTIONS : moves
    GOODS_RECEIPT_NOTES ||--o{ INVENTORY_TRANSACTIONS : credits

    PROJECTS ||--o{ LABOUR_ATTENDANCE : records
    SUPPLIERS ||--o{ LABOUR_ATTENDANCE : supplies
    PROJECTS ||--o{ SUBCONTRACTOR_WORK_ORDERS : awards
    SUPPLIERS ||--o{ SUBCONTRACTOR_WORK_ORDERS : contracts
    SUBCONTRACTOR_WORK_ORDERS ||--o{ RA_BILLS : bills

    PROJECTS ||--o{ DOCUMENTS : stores
    DOCUMENTS ||--o{ DOCUMENT_VERSIONS : versions
    FILE_OBJECTS ||--o{ DOCUMENT_VERSIONS : backs

    ORGANIZATIONS ||--o{ FILE_OBJECTS : owns
    ORGANIZATIONS ||--o{ NOTIFICATIONS : scopes
    USERS ||--o{ NOTIFICATIONS : receives
    ORGANIZATIONS ||--o{ EXPORT_JOBS : scopes
    ORGANIZATIONS ||--o{ AUDIT_LOGS : audits
```

---

## 3. Table-by-Table Data Dictionary

> **Convention Note:** For brevity in relationship descriptions, every tenant-owned table enforces composite tenant integrity via `UNIQUE (organization_id, id)` on parent tables and composite FKs `(organization_id, parent_id)` on child tables (detailed in Section 4).

---

### 3.1 Identity, Multi-Tenancy & RBAC

#### `organizations`
- **Tenant Ownership:** Global root tenant table (each row *is* a tenant).
- **Cardinality:** `1` Organization → `N` Memberships, Projects, Materials, Suppliers, Audit Logs.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `name` | `VARCHAR(200)` | NO | — | Legal/trading contractor name |
| `slug` | `VARCHAR(100)` | NO | — | `UNIQUE`; URL-safe identifier |
| `gstin` | `VARCHAR(15)` | YES | `NULL` | `CHECK (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$')` |
| `pan` | `VARCHAR(10)` | YES | `NULL` | `CHECK (pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]{1}$')` |
| `phone_e164` | `VARCHAR(20)` | YES | `NULL` | Primary contact phone |
| `address` | `TEXT` | YES | `NULL` | Registered office address |
| `default_template_type` | `VARCHAR(40)` | NO | `'GENERAL'` | `CHECK (default_template_type IN ('RESIDENTIAL','COMMERCIAL','INTERIOR','INFRA','GENERAL'))` |
| `status` | `VARCHAR(20)` | NO | `'ACTIVE'` | `CHECK (status IN ('ACTIVE','SUSPENDED','CLOSED'))` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `UNIQUE (slug)`, `idx_organizations_status (status)`.

---

#### `users`
- **Tenant Ownership:** Global identity table (a user may belong to 0..N organizations).
- **Cardinality:** `1` User → `N` `organization_memberships`, `N` `refresh_tokens`, `N` `notifications`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `email` | `CITEXT` | YES | `NULL` | `UNIQUE` (case-insensitive); at least one of `email` or `phone_e164` required |
| `phone_e164` | `VARCHAR(20)` | YES | `NULL` | `UNIQUE`; e.g. `+919876543210` |
| `password_hash` | `TEXT` | YES | `NULL` | Argon2id hash (nullable for OTP-only site users) |
| `full_name` | `VARCHAR(150)` | NO | — | Display name |
| `is_active` | `BOOLEAN` | NO | `true` | Global account enablement |
| `email_verified_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `phone_verified_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `last_login_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Check Constraints:** `chk_users_contact_present`: `CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL)`.
- **Indexes:** `PK (id)`, `UNIQUE (email) WHERE email IS NOT NULL`, `UNIQUE (phone_e164) WHERE phone_e164 IS NOT NULL`.

---

#### `refresh_tokens`
- **Tenant Ownership:** User session table with optional active `organization_id` binding.
- **Cardinality:** `N` `refresh_tokens` → `1` `users`; `N` → `0..1` `organizations`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `user_id` | `UUID` | NO | — | `FK -> users(id) ON DELETE CASCADE` |
| `organization_id` | `UUID` | YES | `NULL` | `FK -> organizations(id) ON DELETE CASCADE` (currently active tenant) |
| `token_hash` | `VARCHAR(128)` | NO | — | `UNIQUE`; SHA-256 hash of opaque refresh token |
| `family_id` | `UUID` | NO | — | Token rotation family for reuse detection |
| `expires_at` | `TIMESTAMPTZ` | NO | — | — |
| `revoked_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `ip_address` | `INET` | YES | `NULL` | — |
| `user_agent` | `TEXT` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `UNIQUE (token_hash)`, `idx_refresh_tokens_user_active (user_id, revoked_at, expires_at)`, `idx_refresh_tokens_family (family_id)`.

---

#### `organization_memberships`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** Links `users` (`M`) ↔ `organizations` (`N`); `1` Membership → `N` `project_memberships`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id) ON DELETE RESTRICT` |
| `user_id` | `UUID` | NO | — | `FK -> users(id) ON DELETE RESTRICT` |
| `role` | `VARCHAR(30)` | NO | — | `CHECK (role IN ('OWNER','PROJECT_MANAGER','SITE_ENGINEER','STORE_KEEPER','ACCOUNTS','CLIENT_ARCHITECT'))` |
| `status` | `VARCHAR(20)` | NO | `'INVITED'` | `CHECK (status IN ('INVITED','ACTIVE','SUSPENDED'))` |
| `po_approval_limit` | `NUMERIC(14,2)` | YES | `NULL` | Optional role/member PO approval ceiling in INR (`NULL` = unlimited for Owner) |
| `invited_by_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `invited_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `joined_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_org_membership_user` (`organization_id`, `user_id`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, user_id)`, `idx_org_memberships_user (user_id, status)`.

---

#### `project_memberships`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** Links `projects` (`M`) ↔ `organization_memberships` (`N`).

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `membership_id` | `UUID` | NO | — | Composite `FK (organization_id, membership_id) -> organization_memberships(organization_id, id)` |
| `project_role_override` | `VARCHAR(30)` | YES | `NULL` | `CHECK (project_role_override IS NULL OR project_role_override IN ('PROJECT_MANAGER','SITE_ENGINEER','STORE_KEEPER','ACCOUNTS','CLIENT_ARCHITECT'))` |
| `assigned_by_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_project_member` (`organization_id`, `project_id`, `membership_id`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, project_id, membership_id)`, `idx_proj_memberships_member (organization_id, membership_id)`.

---

### 3.2 Storage Registry

#### `file_objects`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `1` FileObject → `0..N` attachments/versions/receipts/exports.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `uploaded_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `s3_bucket` | `VARCHAR(100)` | NO | — | Target bucket name |
| `s3_key` | `TEXT` | NO | — | `UNIQUE`; must start with `orgs/{organization_id}/` |
| `original_filename` | `VARCHAR(255)` | NO | — | — |
| `mime_type` | `VARCHAR(120)` | NO | — | — |
| `byte_size` | `BIGINT` | NO | — | `CHECK (byte_size > 0)` |
| `checksum_sha256` | `VARCHAR(64)` | YES | `NULL` | Optional integrity digest |
| `entity_type` | `VARCHAR(40)` | NO | — | `CHECK (entity_type IN ('DPR_PHOTO','CHALLAN','RECEIPT','DOCUMENT','EXPORT','OTHER'))` |
| `status` | `VARCHAR(20)` | NO | `'PENDING'` | `CHECK (status IN ('PENDING','READY','DELETED'))` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `confirmed_at` | `TIMESTAMPTZ` | YES | `NULL` | Set upon S3 HEAD verification |

- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (s3_key)`, `idx_file_objects_pending_cleanup (status, created_at) WHERE status = 'PENDING'`.

---

### 3.3 Projects, Milestones, Tasks & Daily Site Reports

#### `projects`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Projects → `1` Organization; `1` Project → `N` Milestones, Tasks, DPRs, BOQ Items, POs, Documents.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `code` | `VARCHAR(40)` | NO | — | Project short code (e.g. `PRJ-001`) |
| `name` | `VARCHAR(200)` | NO | — | — |
| `template_type` | `VARCHAR(40)` | NO | `'GENERAL'` | `CHECK (template_type IN ('RESIDENTIAL','COMMERCIAL','INTERIOR','INFRA','GENERAL'))` |
| `client_name` | `VARCHAR(200)` | YES | `NULL` | — |
| `site_address` | `TEXT` | YES | `NULL` | — |
| `city` | `VARCHAR(100)` | YES | `NULL` | — |
| `state` | `VARCHAR(100)` | YES | `NULL` | — |
| `contract_value` | `NUMERIC(14,2)` | YES | `NULL` | `CHECK (contract_value IS NULL OR contract_value >= 0)` |
| `budget_total` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (budget_total >= 0)` |
| `start_date` | `DATE` | YES | `NULL` | — |
| `target_end_date` | `DATE` | YES | `NULL` | `CHECK (target_end_date IS NULL OR start_date IS NULL OR target_end_date >= start_date)` |
| `actual_end_date` | `DATE` | YES | `NULL` | — |
| `status` | `VARCHAR(20)` | NO | `'PLANNING'` | `CHECK (status IN ('PLANNING','ACTIVE','ON_HOLD','COMPLETED','ARCHIVED'))` |
| `created_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `archived_at` | `TIMESTAMPTZ` | YES | `NULL` | — |

- **Unique Constraints:** `uq_projects_org_code` (`organization_id`, `code`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, code)`, `idx_projects_org_status (organization_id, status)`.

---

#### `milestones`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Milestones → `1` Project; `1` Milestone → `0..N` Tasks.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `name` | `VARCHAR(200)` | NO | — | e.g., `Foundation & Plinth` |
| `description` | `TEXT` | YES | `NULL` | — |
| `sequence_order` | `INTEGER` | NO | `0` | `CHECK (sequence_order >= 0)` |
| `planned_start_date` | `DATE` | YES | `NULL` | — |
| `planned_end_date` | `DATE` | YES | `NULL` | — |
| `actual_end_date` | `DATE` | YES | `NULL` | — |
| `status` | `VARCHAR(20)` | NO | `'NOT_STARTED'` | `CHECK (status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED','DELAYED'))` |
| `is_client_visible` | `BOOLEAN` | NO | `true` | Shown in Client Portal |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `idx_milestones_project_seq (organization_id, project_id, sequence_order)`.

---

#### `tasks`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Tasks → `1` Project; `N` → `0..1` Milestone; self-referential parent/subtask `N` → `0..1` Task.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `milestone_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, milestone_id) -> milestones(organization_id, id)` |
| `parent_task_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, parent_task_id) -> tasks(organization_id, id)` |
| `wbs_code` | `VARCHAR(40)` | YES | `NULL` | e.g., `1.2.3` |
| `title` | `VARCHAR(250)` | NO | — | — |
| `description` | `TEXT` | YES | `NULL` | — |
| `assigned_to_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `planned_start_date` | `DATE` | YES | `NULL` | — |
| `planned_end_date` | `DATE` | YES | `NULL` | — |
| `progress_pct` | `NUMERIC(5,2)` | NO | `0.00` | `CHECK (progress_pct >= 0 AND progress_pct <= 100)` |
| `status` | `VARCHAR(20)` | NO | `'NOT_STARTED'` | `CHECK (status IN ('NOT_STARTED','IN_PROGRESS','BLOCKED','COMPLETED'))` |
| `created_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Check Constraints:** `CHECK (parent_task_id IS NULL OR parent_task_id <> id)`.
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `idx_tasks_project_status (organization_id, project_id, status)`, `idx_tasks_assignee (organization_id, assigned_to_user_id)`.

---

#### `daily_site_reports`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` DPRs → `1` Project; `1` DPR → `N` `daily_site_report_tasks`, `N` `daily_site_report_attachments`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `report_date` | `DATE` | NO | — | Site work date (IST) |
| `submitted_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `reviewed_by_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `work_summary` | `TEXT` | NO | — | Daily execution summary |
| `weather_condition` | `VARCHAR(40)` | YES | `NULL` | e.g., `CLEAR`, `RAIN`, `EXTREME_HEAT` |
| `delay_reason` | `TEXT` | YES | `NULL` | Hindrance / material / client hold |
| `delay_hours` | `NUMERIC(5,2)` | NO | `0.00` | `CHECK (delay_hours >= 0 AND delay_hours <= 24)` |
| `labour_headcount_total` | `INTEGER` | NO | `0` | `CHECK (labour_headcount_total >= 0)` |
| `status` | `VARCHAR(25)` | NO | `'DRAFT'` | `CHECK (status IN ('DRAFT','SUBMITTED','REVISION_REQUESTED','APPROVED'))` |
| `is_client_visible` | `BOOLEAN` | NO | `false` | Exposed on Client Portal only when `true` AND `APPROVED` |
| `rejection_note` | `TEXT` | YES | `NULL` | Required on `REVISION_REQUESTED` |
| `submitted_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `approved_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `idx_dpr_project_date (organization_id, project_id, report_date DESC)`, `idx_dpr_client_portal (organization_id, project_id, report_date DESC) WHERE status = 'APPROVED' AND is_client_visible = true`.

---

#### `daily_site_report_tasks`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` rows → `1` DPR; `N` → `1` Task; `N` → `0..1` BOQ Item.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `daily_site_report_id` | `UUID` | NO | — | Composite `FK (organization_id, daily_site_report_id) -> daily_site_reports(organization_id, id) ON DELETE CASCADE` |
| `task_id` | `UUID` | NO | — | Composite `FK (organization_id, task_id) -> tasks(organization_id, id)` |
| `boq_item_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, boq_item_id) -> boq_items(organization_id, id)` |
| `quantity_executed` | `NUMERIC(14,4)` | NO | `0.0000` | `CHECK (quantity_executed >= 0)` |
| `unit` | `VARCHAR(20)` | YES | `NULL` | e.g. `Sq.ft`, `Cu.m` |
| `notes` | `TEXT` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_dpr_task` (`organization_id`, `daily_site_report_id`, `task_id`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, daily_site_report_id, task_id)`, `idx_dpr_tasks_task (organization_id, task_id)`.

---

#### `daily_site_report_attachments`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` attachments → `1` DPR; `N` → `1` `file_objects`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `daily_site_report_id` | `UUID` | NO | — | Composite `FK (organization_id, daily_site_report_id) -> daily_site_reports(organization_id, id) ON DELETE CASCADE` |
| `file_object_id` | `UUID` | NO | — | Composite `FK (organization_id, file_object_id) -> file_objects(organization_id, id)` |
| `caption` | `VARCHAR(250)` | YES | `NULL` | — |
| `taken_at` | `TIMESTAMPTZ` | YES | `NULL` | EXIF or mobile timestamp |
| `sort_order` | `INTEGER` | NO | `0` | `CHECK (sort_order >= 0)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_dpr_attachment_file` (`organization_id`, `daily_site_report_id`, `file_object_id`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, daily_site_report_id, file_object_id)`.

---

### 3.4 BOQ, Budgets, Expenses, Petty Cash & Approvals

#### `boq_items`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` BOQ Items → `1` Project; `1` BOQ Item → `0..N` Expenses, PO Items, Indent Items, Work Orders.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `item_code` | `VARCHAR(50)` | NO | — | e.g. `BOQ-RCC-01` |
| `category` | `VARCHAR(80)` | NO | — | Cost head (e.g. `Excavation`, `RCC`, `Masonry`, `MEP`) |
| `description` | `TEXT` | NO | — | Specification line |
| `unit` | `VARCHAR(20)` | NO | — | `Sq.ft`, `Sq.m`, `Cu.m`, `Rft`, `MT`, `Bags`, `Nos`, `LS` |
| `estimated_qty` | `NUMERIC(14,4)` | NO | — | `CHECK (estimated_qty >= 0)` |
| `unit_rate` | `NUMERIC(14,2)` | NO | — | `CHECK (unit_rate >= 0)` |
| `planned_amount` | `NUMERIC(14,2)` | NO | — | `CHECK (planned_amount >= 0)` |
| `is_baselined` | `BOOLEAN` | NO | `false` | Locked baseline edits audit-logged |
| `created_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_boq_project_code` (`organization_id`, `project_id`, `item_code`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, project_id, item_code)`, `idx_boq_project_cat (organization_id, project_id, category)`.

---

#### `project_budgets`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Budget Allocations → `1` Project.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `cost_category` | `VARCHAR(80)` | NO | — | Matches BOQ/expense categories |
| `allocated_amount` | `NUMERIC(14,2)` | NO | — | `CHECK (allocated_amount >= 0)` |
| `revision_no` | `INTEGER` | NO | `1` | `CHECK (revision_no >= 1)` |
| `status` | `VARCHAR(20)` | NO | `'DRAFT'` | `CHECK (status IN ('DRAFT','ACTIVE','SUPERSEDED'))` |
| `approved_by_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `approved_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `created_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_budget_proj_cat_rev` (`organization_id`, `project_id`, `cost_category`, `revision_no`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `idx_budgets_active (organization_id, project_id) WHERE status = 'ACTIVE'`.

---

#### `expenses`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Expenses → `1` Project; `N` → `0..1` BOQ Item, Supplier, Purchase Order, Receipt `file_objects`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `boq_item_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, boq_item_id) -> boq_items(organization_id, id)` |
| `supplier_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, supplier_id) -> suppliers(organization_id, id)` |
| `purchase_order_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, purchase_order_id) -> purchase_orders(organization_id, id)` |
| `expense_type` | `VARCHAR(25)` | NO | — | `CHECK (expense_type IN ('VENDOR_INVOICE','PETTY_CASH','EQUIPMENT_HIRE','LABOUR_WAGE','OTHER'))` |
| `cost_category` | `VARCHAR(80)` | NO | — | Reporting cost head |
| `expense_date` | `DATE` | NO | — | — |
| `invoice_number` | `VARCHAR(80)` | YES | `NULL` | — |
| `vendor_gstin` | `VARCHAR(15)` | YES | `NULL` | Operational GST tracking |
| `description` | `TEXT` | NO | — | — |
| `taxable_amount` | `NUMERIC(14,2)` | NO | — | `CHECK (taxable_amount >= 0)` |
| `gst_rate_pct` | `NUMERIC(5,2)` | NO | `0.00` | `CHECK (gst_rate_pct IN (0, 5, 12, 18, 28))` |
| `cgst_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (cgst_amount >= 0)` |
| `sgst_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (sgst_amount >= 0)` |
| `igst_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (igst_amount >= 0)` |
| `tds_rate_pct` | `NUMERIC(5,2)` | NO | `0.00` | `CHECK (tds_rate_pct >= 0 AND tds_rate_pct <= 30)` |
| `tds_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (tds_amount >= 0)` |
| `gross_amount` | `NUMERIC(14,2)` | NO | — | `CHECK (gross_amount >= 0)` (`taxable + gst`) |
| `net_payable` | `NUMERIC(14,2)` | NO | — | `CHECK (net_payable >= 0)` (`gross - tds`) |
| `receipt_file_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, receipt_file_id) -> file_objects(organization_id, id)` |
| `status` | `VARCHAR(20)` | NO | `'DRAFT'` | `CHECK (status IN ('DRAFT','SUBMITTED','VERIFIED','APPROVED','REJECTED','PAID'))` |
| `submitted_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `paid_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `payment_reference` | `VARCHAR(120)` | YES | `NULL` | UTR / Cheque / Cash ref |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Check Constraints:** `CHECK ((igst_amount = 0) OR (cgst_amount = 0 AND sgst_amount = 0))` (cannot mix IGST with CGST/SGST on one invoice).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `idx_expenses_proj_status_date (organization_id, project_id, status, expense_date DESC)`, `idx_expenses_custodian_petty (organization_id, project_id, submitted_by_user_id) WHERE expense_type = 'PETTY_CASH'`.

---

#### `petty_cash_advances`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Advances → `1` Project; `N` → `1` Custodian (`users`).

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `custodian_user_id` | `UUID` | NO | — | `FK -> users(id)` (Site Engineer/Supervisor) |
| `issued_by_user_id` | `UUID` | NO | — | `FK -> users(id)` (Accounts/Owner) |
| `amount` | `NUMERIC(14,2)` | NO | — | `CHECK (amount > 0)` |
| `issued_date` | `DATE` | NO | — | — |
| `reference_note` | `TEXT` | YES | `NULL` | Cash/UPI/Bank ref |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `idx_petty_cash_custodian (organization_id, project_id, custodian_user_id, issued_date DESC)`.

---

#### `approval_requests`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Approval Steps → `1` Project (polymorphic `entity_type` + `entity_id` enforced at application service layer).

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `entity_type` | `VARCHAR(30)` | NO | — | `CHECK (entity_type IN ('BUDGET','EXPENSE','MATERIAL_INDENT','PURCHASE_ORDER','RA_BILL','DPR'))` |
| `entity_id` | `UUID` | NO | — | Target record UUID in same organization |
| `step_number` | `INTEGER` | NO | `1` | `CHECK (step_number >= 1)` |
| `required_role` | `VARCHAR(30)` | NO | — | Role required to act on this step |
| `requested_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `assigned_approver_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `status` | `VARCHAR(20)` | NO | `'PENDING'` | `CHECK (status IN ('PENDING','APPROVED','REJECTED','CANCELLED'))` |
| `decision_by_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `decision_note` | `TEXT` | YES | `NULL` | — |
| `decided_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `idx_approvals_pending (organization_id, status, required_role) WHERE status = 'PENDING'`, `idx_approvals_entity (organization_id, entity_type, entity_id, step_number)`.

---

### 3.5 Materials, Suppliers, Purchase Orders & Inventory

#### `materials`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Materials → `1` Organization; `1` Material → `0..N` Indent Items, PO Items, Inventory Transactions.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `sku_code` | `VARCHAR(50)` | NO | — | e.g., `MAT-CEM-OPC53` |
| `name` | `VARCHAR(200)` | NO | — | e.g., `OPC 53 Grade Cement` |
| `category` | `VARCHAR(80)` | NO | — | e.g., `Cement`, `Steel`, `Aggregates`, `Plumbing` |
| `default_unit` | `VARCHAR(20)` | NO | — | e.g., `Bags`, `MT`, `Cu.m`, `Nos` |
| `hsn_code` | `VARCHAR(12)` | YES | `NULL` | GST HSN code |
| `low_stock_threshold` | `NUMERIC(14,4)` | NO | `0.0000` | `CHECK (low_stock_threshold >= 0)` |
| `is_active` | `BOOLEAN` | NO | `true` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_materials_org_sku` (`organization_id`, `sku_code`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, sku_code)`, `idx_materials_org_name (organization_id, name)`.

---

#### `suppliers`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Suppliers → `1` Organization; `1` Supplier → `0..N` POs, Expenses, Work Orders, Labour Attendance.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `name` | `VARCHAR(200)` | NO | — | Vendor or sub-contractor firm name |
| `supplier_type` | `VARCHAR(25)` | NO | `'MATERIAL_VENDOR'` | `CHECK (supplier_type IN ('MATERIAL_VENDOR','SUB_CONTRACTOR','EQUIPMENT_RENTAL','BOTH'))` |
| `contact_name` | `VARCHAR(150)` | YES | `NULL` | — |
| `phone_e164` | `VARCHAR(20)` | YES | `NULL` | — |
| `email` | `CITEXT` | YES | `NULL` | — |
| `gstin` | `VARCHAR(15)` | YES | `NULL` | `CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$')` |
| `pan` | `VARCHAR(10)` | YES | `NULL` | `CHECK (pan IS NULL OR pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]{1}$')` |
| `address` | `TEXT` | YES | `NULL` | — |
| `payment_terms` | `VARCHAR(120)` | YES | `NULL` | e.g., `Net 30 days` |
| `is_active` | `BOOLEAN` | NO | `true` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `idx_suppliers_org_type (organization_id, supplier_type, is_active)`.

---

#### `material_indents`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Indents → `1` Project; `1` Indent → `1..N` `material_indent_items`, `0..N` `purchase_orders`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `indent_number` | `VARCHAR(40)` | NO | — | e.g. `IND-PRJ01-0001` |
| `requested_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `required_by_date` | `DATE` | NO | — | — |
| `status` | `VARCHAR(30)` | NO | `'DRAFT'` | `CHECK (status IN ('DRAFT','SUBMITTED','APPROVED','REJECTED','CONVERTED_TO_PO','FULFILLED_FROM_STOCK'))` |
| `notes` | `TEXT` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_indents_org_number` (`organization_id`, `indent_number`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, indent_number)`, `idx_indents_proj_status (organization_id, project_id, status)`.

---

#### `material_indent_items`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Items → `1` `material_indents`; `N` → `1` `materials`; `N` → `0..1` `boq_items`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `material_indent_id` | `UUID` | NO | — | Composite `FK (organization_id, material_indent_id) -> material_indents(organization_id, id) ON DELETE CASCADE` |
| `material_id` | `UUID` | NO | — | Composite `FK (organization_id, material_id) -> materials(organization_id, id)` |
| `boq_item_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, boq_item_id) -> boq_items(organization_id, id)` |
| `requested_qty` | `NUMERIC(14,4)` | NO | — | `CHECK (requested_qty > 0)` |
| `unit` | `VARCHAR(20)` | NO | — | — |
| `notes` | `TEXT` | YES | `NULL` | — |

- **Indexes:** `PK (id)`, `idx_indent_items_indent (organization_id, material_indent_id)`.

---

#### `purchase_orders`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` POs → `1` Project, `1` Supplier, `0..1` Material Indent; `1` PO → `1..N` `purchase_order_items`, `0..N` GRNs.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `supplier_id` | `UUID` | NO | — | Composite `FK (organization_id, supplier_id) -> suppliers(organization_id, id)` |
| `material_indent_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, material_indent_id) -> material_indents(organization_id, id)` |
| `po_number` | `VARCHAR(40)` | NO | — | e.g., `PO-2026-0042` |
| `po_date` | `DATE` | NO | — | — |
| `expected_delivery_date` | `DATE` | YES | `NULL` | — |
| `subtotal_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (subtotal_amount >= 0)` |
| `gst_total_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (gst_total_amount >= 0)` |
| `grand_total_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (grand_total_amount >= 0)` |
| `payment_terms` | `VARCHAR(120)` | YES | `NULL` | — |
| `delivery_address` | `TEXT` | YES | `NULL` | — |
| `status` | `VARCHAR(25)` | NO | `'DRAFT'` | `CHECK (status IN ('DRAFT','PENDING_APPROVAL','APPROVED','PARTIALLY_RECEIVED','CLOSED','CANCELLED'))` |
| `created_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `approved_by_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `approved_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `pdf_file_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, pdf_file_id) -> file_objects(organization_id, id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_po_org_number` (`organization_id`, `po_number`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, po_number)`, `idx_po_proj_status (organization_id, project_id, status)`.

---

#### `purchase_order_items`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Items → `1` PO, `1` Material, `0..1` BOQ Item.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `purchase_order_id` | `UUID` | NO | — | Composite `FK (organization_id, purchase_order_id) -> purchase_orders(organization_id, id) ON DELETE CASCADE` |
| `material_id` | `UUID` | NO | — | Composite `FK (organization_id, material_id) -> materials(organization_id, id)` |
| `boq_item_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, boq_item_id) -> boq_items(organization_id, id)` |
| `ordered_qty` | `NUMERIC(14,4)` | NO | — | `CHECK (ordered_qty > 0)` |
| `received_qty` | `NUMERIC(14,4)` | NO | `0.0000` | `CHECK (received_qty >= 0)` |
| `unit` | `VARCHAR(20)` | NO | — | — |
| `unit_rate` | `NUMERIC(14,2)` | NO | — | `CHECK (unit_rate >= 0)` |
| `gst_rate_pct` | `NUMERIC(5,2)` | NO | `0.00` | `CHECK (gst_rate_pct IN (0, 5, 12, 18, 28))` |
| `line_total` | `NUMERIC(14,2)` | NO | — | `CHECK (line_total >= 0)` |

- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `idx_po_items_po (organization_id, purchase_order_id)`.

---

#### `goods_receipt_notes`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` GRNs → `1` Project, `0..1` PO; `1` GRN → `1..N` `inventory_transactions`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `purchase_order_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, purchase_order_id) -> purchase_orders(organization_id, id)` |
| `grn_number` | `VARCHAR(40)` | NO | — | e.g. `GRN-2026-0115` |
| `received_date` | `DATE` | NO | — | — |
| `received_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `challan_number` | `VARCHAR(80)` | YES | `NULL` | Delivery challan /LR no. |
| `challan_file_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, challan_file_id) -> file_objects(organization_id, id)` |
| `notes` | `TEXT` | YES | `NULL` | Damaged/shortage remarks |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_grn_org_number` (`organization_id`, `grn_number`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, grn_number)`, `idx_grn_po (organization_id, purchase_order_id)`.

---

#### `inventory_transactions`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`), **append-only ledger**.
- **Cardinality:** `N` Transactions → `1` Project, `1` Material, `0..1` GRN, `0..1` PO Item, `0..1` Task.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `material_id` | `UUID` | NO | — | Composite `FK (organization_id, material_id) -> materials(organization_id, id)` |
| `transaction_type` | `VARCHAR(20)` | NO | — | `CHECK (transaction_type IN ('GRN_IN','ISSUE_OUT','RETURN_IN','ADJUSTMENT'))` |
| `quantity_delta` | `NUMERIC(14,4)` | NO | — | Positive for receipts/returns, negative for issues (`CHECK (quantity_delta <> 0)`) |
| `unit` | `VARCHAR(20)` | NO | — | — |
| `unit_cost` | `NUMERIC(14,2)` | YES | `NULL` | `CHECK (unit_cost IS NULL OR unit_cost >= 0)` |
| `grn_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, grn_id) -> goods_receipt_notes(organization_id, id)` |
| `purchase_order_item_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, purchase_order_item_id) -> purchase_order_items(organization_id, id)` |
| `task_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, task_id) -> tasks(organization_id, id)` |
| `issued_to_name` | `VARCHAR(150)` | YES | `NULL` | Sub-contractor/mason team name |
| `override_negative_flag` | `BOOLEAN` | NO | `false` | Audited flag if negative stock override allowed |
| `created_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `notes` | `TEXT` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `idx_inv_tx_stock_balance (organization_id, project_id, material_id, created_at)` (fast `SUM(quantity_delta)` stock balance queries).

---

### 3.6 Labour & Sub-Contractor RA Billing

#### `labour_attendance`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Records → `1` Project, `0..1` Supplier (petty labour contractor).

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `attendance_date` | `DATE` | NO | — | — |
| `trade_category` | `VARCHAR(60)` | NO | — | e.g., `Mason`, `Helper`, `Carpenter`, `Bar Bender` |
| `worker_name` | `VARCHAR(150)` | YES | `NULL` | Named worker or `NULL` for bulk trade headcount |
| `supplier_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, supplier_id) -> suppliers(organization_id, id)` |
| `headcount` | `INTEGER` | NO | `1` | `CHECK (headcount > 0)` |
| `shift_type` | `VARCHAR(20)` | NO | `'FULL_DAY'` | `CHECK (shift_type IN ('FULL_DAY','HALF_DAY','OVERTIME'))` |
| `overtime_hours` | `NUMERIC(4,2)` | NO | `0.00` | `CHECK (overtime_hours >= 0)` |
| `daily_wage_rate` | `NUMERIC(10,2)` | NO | `0.00` | `CHECK (daily_wage_rate >= 0)` |
| `estimated_cost` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (estimated_cost >= 0)` |
| `recorded_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `idx_labour_proj_date (organization_id, project_id, attendance_date DESC)`.

---

#### `subcontractor_work_orders`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Work Orders → `1` Project, `1` Supplier, `0..1` BOQ Item; `1` Work Order → `0..N` `ra_bills`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `supplier_id` | `UUID` | NO | — | Composite `FK (organization_id, supplier_id) -> suppliers(organization_id, id)` |
| `boq_item_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, boq_item_id) -> boq_items(organization_id, id)` |
| `wo_number` | `VARCHAR(40)` | NO | — | e.g., `WO-2026-0008` |
| `scope_summary` | `TEXT` | NO | — | — |
| `contract_value` | `NUMERIC(14,2)` | NO | — | `CHECK (contract_value >= 0)` |
| `retention_pct` | `NUMERIC(5,2)` | NO | `5.00` | `CHECK (retention_pct >= 0 AND retention_pct <= 25)` |
| `tds_rate_pct` | `NUMERIC(5,2)` | NO | `1.00` | `CHECK (tds_rate_pct >= 0 AND tds_rate_pct <= 20)` |
| `gst_rate_pct` | `NUMERIC(5,2)` | NO | `18.00` | `CHECK (gst_rate_pct IN (0, 5, 12, 18, 28))` |
| `status` | `VARCHAR(20)` | NO | `'DRAFT'` | `CHECK (status IN ('DRAFT','ACTIVE','COMPLETED','CANCELLED'))` |
| `created_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_wo_org_number` (`organization_id`, `wo_number`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, wo_number)`, `idx_wo_proj (organization_id, project_id, status)`.

---

#### `ra_bills`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` RA Bills → `1` Project, `1` Work Order.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `work_order_id` | `UUID` | NO | — | Composite `FK (organization_id, work_order_id) -> subcontractor_work_orders(organization_id, id)` |
| `bill_number` | `VARCHAR(40)` | NO | — | e.g., `RA-01`, `RA-02` |
| `bill_period_start` | `DATE` | NO | — | — |
| `bill_period_end` | `DATE` | NO | — | `CHECK (bill_period_end >= bill_period_start)` |
| `cumulative_gross_amount` | `NUMERIC(14,2)` | NO | — | `CHECK (cumulative_gross_amount >= 0)` |
| `previous_billed_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (previous_billed_amount >= 0)` |
| `current_gross_amount` | `NUMERIC(14,2)` | NO | — | `CHECK (current_gross_amount >= 0)` |
| `retention_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (retention_amount >= 0)` |
| `advance_recovery_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (advance_recovery_amount >= 0)` |
| `gst_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (gst_amount >= 0)` |
| `tds_amount` | `NUMERIC(14,2)` | NO | `0.00` | `CHECK (tds_amount >= 0)` |
| `net_payable_amount` | `NUMERIC(14,2)` | NO | — | `CHECK (net_payable_amount >= 0)` |
| `status` | `VARCHAR(20)` | NO | `'DRAFT'` | `CHECK (status IN ('DRAFT','VERIFIED','APPROVED','PAID','REJECTED'))` |
| `submitted_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `verified_by_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `approved_by_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` |
| `paid_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_ra_bill_wo_num` (`organization_id`, `work_order_id`, `bill_number`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, work_order_id, bill_number)`, `idx_ra_bills_proj_status (organization_id, project_id, status)`.

---

### 3.7 Documents & Document Versions

#### `documents`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Documents → `1` Project; `1` Document → `1..N` `document_versions` (`current_version_id` is a `DEFERRABLE INITIALLY DEFERRED` FK to active version).

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `doc_code` | `VARCHAR(60)` | NO | — | Drawing sheet/doc code e.g. `STR-104` |
| `title` | `VARCHAR(250)` | NO | — | — |
| `category` | `VARCHAR(30)` | NO | — | `CHECK (category IN ('ARCHITECTURAL','STRUCTURAL','MEP','CONTRACT','PERMIT','OTHER'))` |
| `current_version_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, current_version_id) -> document_versions(organization_id, id) DEFERRABLE INITIALLY DEFERRED` |
| `is_client_visible` | `BOOLEAN` | NO | `false` | Exposed on Client Portal when `true` |
| `created_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_doc_project_code` (`organization_id`, `project_id`, `doc_code`).
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, project_id, doc_code)`, `idx_docs_proj_cat (organization_id, project_id, category)`.

---

#### `document_versions`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Versions → `1` Document, `1` `file_objects`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK`; `UNIQUE (organization_id, id)` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | NO | — | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `document_id` | `UUID` | NO | — | Composite `FK (organization_id, document_id) -> documents(organization_id, id) ON DELETE CASCADE` |
| `version_number` | `INTEGER` | NO | — | `CHECK (version_number >= 1)` |
| `revision_label` | `VARCHAR(30)` | YES | `NULL` | e.g., `Rev 2`, `R1` |
| `file_object_id` | `UUID` | NO | — | Composite `FK (organization_id, file_object_id) -> file_objects(organization_id, id)` |
| `status` | `VARCHAR(20)` | NO | `'DRAFT'` | `CHECK (status IN ('DRAFT','CURRENT_GFC','SUPERSEDED'))` |
| `change_notes` | `TEXT` | YES | `NULL` | Revision summary |
| `uploaded_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `published_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Unique Constraints:** `uq_doc_version_num` (`organization_id`, `document_id`, `version_number`).
- **Partial Unique Index (At Most One Current/GFC Version per Document):** `uq_doc_single_current_gfc ON document_versions (organization_id, document_id) WHERE status = 'CURRENT_GFC'`.
- **Indexes:** `PK (id)`, `UNIQUE (organization_id, id)`, `UNIQUE (organization_id, document_id, version_number)`.

---

### 3.8 Notifications, Background Exports & Audit Logs

#### `notifications`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Notifications → `1` Organization, `1` Recipient (`users`), `0..1` Project.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `recipient_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `project_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `notification_type` | `VARCHAR(50)` | NO | — | e.g. `INDENT_APPROVAL`, `DPR_APPROVED`, `GFC_PUBLISHED` |
| `title` | `VARCHAR(200)` | NO | — | — |
| `body` | `TEXT` | NO | — | — |
| `entity_type` | `VARCHAR(40)` | YES | `NULL` | Target entity for deep link |
| `entity_id` | `UUID` | YES | `NULL` | — |
| `is_read` | `BOOLEAN` | NO | `false` | — |
| `read_at` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `idx_notifications_unread (organization_id, recipient_user_id, created_at DESC) WHERE is_read = false`.

---

#### `export_jobs`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`).
- **Cardinality:** `N` Export Jobs → `1` Organization, `0..1` Project, `0..1` `file_objects`.

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `requested_by_user_id` | `UUID` | NO | — | `FK -> users(id)` |
| `export_type` | `VARCHAR(40)` | NO | — | `CHECK (export_type IN ('GST_TDS_CSV','MUSTER_ROLL_CSV','STOCK_LEDGER_CSV','DPR_BUNDLE_PDF','PO_PDF','RA_BILL_PDF'))` |
| `filters_json` | `JSONB` | NO | `'{}'::jsonb` | Query parameters used |
| `status` | `VARCHAR(20)` | NO | `'QUEUED'` | `CHECK (status IN ('QUEUED','RUNNING','COMPLETED','FAILED'))` |
| `file_object_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, file_object_id) -> file_objects(organization_id, id)` |
| `error_message` | `TEXT` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |
| `completed_at` | `TIMESTAMPTZ` | YES | `NULL` | — |

- **Indexes:** `PK (id)`, `idx_export_jobs_user (organization_id, requested_by_user_id, created_at DESC)`.

---

#### `audit_logs`
- **Tenant Ownership:** Tenant-scoped (`organization_id NOT NULL`), **immutable append-only**.
- **Cardinality:** `N` Audit Logs → `1` Organization, `0..1` Project, `0..1` Actor (`users`).

| Column | PostgreSQL Type | Nullable | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | `PK` |
| `organization_id` | `UUID` | NO | — | `FK -> organizations(id)` |
| `project_id` | `UUID` | YES | `NULL` | Composite `FK (organization_id, project_id) -> projects(organization_id, id)` |
| `actor_user_id` | `UUID` | YES | `NULL` | `FK -> users(id)` (`NULL` for system/beat actions) |
| `action` | `VARCHAR(80)` | NO | — | e.g., `PO_APPROVED`, `BOQ_BASELINED`, `ROLE_CHANGED`, `LOGIN_SUCCESS` |
| `entity_type` | `VARCHAR(50)` | NO | — | Table/domain resource |
| `entity_id` | `UUID` | NO | — | Target record ID |
| `before_state` | `JSONB` | YES | `NULL` | Redacted snapshot before change (no secrets/tokens) |
| `after_state` | `JSONB` | YES | `NULL` | Redacted snapshot after change |
| `ip_address` | `INET` | YES | `NULL` | Client IP |
| `request_id` | `VARCHAR(64)` | YES | `NULL` | Correlates HTTP request & Celery jobs |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | — |

- **Indexes:** `PK (id)`, `idx_audit_org_time (organization_id, created_at DESC)`, `idx_audit_entity (organization_id, entity_type, entity_id, created_at DESC)`, `idx_audit_actor (organization_id, actor_user_id, created_at DESC)`.

---

## 4. Tenant Isolation Rules

1. **Mandatory `organization_id` on Every Domain Table:** All 25+ business tables include `organization_id UUID NOT NULL` with `organization_id` as the leading column in primary query indexes.
2. **Composite Foreign Keys Prevent Cross-Tenant Linking:** Every parent table exposes `UNIQUE (organization_id, id)`, and child tables reference `(organization_id, parent_id)` rather than `(parent_id)` alone. PostgreSQL rejects any `INSERT`/`UPDATE` attempting to attach Org A's task, PO, or file to Org B's project.
3. **PostgreSQL Row-Level Security (RLS) Policy Standard:**
   - The application connects using a **non-superuser, non-`BYPASSRLS`** role (`buildflow_app`).
   - FastAPI request dependencies and Celery task wrappers execute at transaction start:
     ```sql
     SET LOCAL app.current_organization_id = '<verified-org-uuid>';
     ```
   - Every tenant-owned table enables `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` and `FORCE ROW LEVEL SECURITY;` with policy:
     ```sql
     CREATE POLICY tenant_isolation_policy ON <table_name>
         USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
         WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);
     ```
   - If `app.current_organization_id` is unset or empty, `NULLIF(...)` returns `NULL` and **all rows fail closed** (zero rows visible/writable).
   - Alembic migrations run under a dedicated migration role (`buildflow_migrator`), separated from runtime `buildflow_app`.
4. **Global Auth Lookup Boundary:** During login/OTP verification (before an organization is selected), auth services query `users` and `organization_memberships` by verified user identity using a narrowly scoped auth lookup function/context, then immediately bind the session/JWT to a single active `organization_id`.
5. **Immutable Audit & Inventory Tables:** `buildflow_app` holds `SELECT, INSERT` (no `UPDATE`, no `DELETE`) on `audit_logs` and `inventory_transactions` (enforced via PostgreSQL `REVOKE UPDATE, DELETE` privileges).

---

## 5. Important Indexes, Constraints & Operational Notes

### 5.1 High-Value Indexes Summary
| Purpose | Table & Index | Rationale |
| :--- | :--- | :--- |
| Stock balance aggregation | `inventory_transactions (organization_id, project_id, material_id, created_at)` | Fast `SUM(quantity_delta)` per site material without scanning other tenants |
| Unread notification bell | `notifications (organization_id, recipient_user_id, created_at DESC) WHERE is_read = false` | Partial index keeps notification badge queries sub-millisecond |
| Pending approvals inbox | `approval_requests (organization_id, status, required_role) WHERE status = 'PENDING'` | Partial index for Owner/PM pending approval queues |
| Client Portal DPR feed | `daily_site_reports (organization_id, project_id, report_date DESC) WHERE status = 'APPROVED' AND is_client_visible = true` | Isolates and accelerates external Client/Architect portal queries |
| Single GFC drawing version | `document_versions UNIQUE (organization_id, document_id) WHERE status = 'CURRENT_GFC'` | Database-level guarantee that a drawing never has two active GFC versions |
| Orphaned S3 upload cleanup | `file_objects (status, created_at) WHERE status = 'PENDING'` | Fast nightly Celery Beat sweep of abandoned presigned uploads |
| Audit trail queries | `audit_logs (organization_id, entity_type, entity_id, created_at DESC)` | Instant history lookup for any PO, RA bill, BOQ item, or drawing |

### 5.2 Key Architectural Design Explanations (For Approval)
1. **Unified `expenses` vs. Separate Petty Cash Table:** Petty cash expenses live inside `expenses` (`expense_type = 'PETTY_CASH'`) rather than a duplicate expense table, while `petty_cash_advances` records cash issued to custodians. Custodian balance is computed cleanly as `SUM(advances) - SUM(approved/paid PETTY_CASH expenses)`.
2. **Unified `approval_requests` Queue:** Instead of building separate approval-routing tables for Indents, POs, Budgets, Expenses, and RA Bills, `approval_requests` provides a consistent approval inbox (`PENDING` / `APPROVED` / `REJECTED`) while domain tables retain their own fast-filter `status` columns.
3. **Computed Stock vs. Cached Stock Column:** `inventory_transactions` is the immutable source of truth; site stock balances are computed via indexed `SUM(quantity_delta)`. A materialized view or project-material summary table can be added later via Alembic if sites exceed tens of thousands of movements.
4. **`CITEXT` Extension Requirement:** Using `CITEXT` on `users.email` and `suppliers.email` requires `CREATE EXTENSION IF NOT EXISTS citext;` in the initial Alembic migration (standard and supported on AWS RDS PostgreSQL).

---

## 6. Next Step Upon Approval
Once you approve this database design (and confirm whether you want any adjustments—e.g. adding project-specific material stock summary tables or adjusting PO/RA bill fields), the next step will be **creating the initial Alembic setup and SQLAlchemy 2.0 models** in `buildflow/backend/` one domain module at a time.

