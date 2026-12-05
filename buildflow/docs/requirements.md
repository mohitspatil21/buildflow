# BuildFlow — Product Requirements Document (PRD)

**Document Status:** Baseline v1.0 (Decisions Confirmed)  
**Product:** BuildFlow — Multi-Tenant Construction Project Management SaaS  
**Target Market:** Small and Medium-Sized (SMB) Construction Contractors in India  
**Architecture Baseline:** Modular Monolith (per `AGENTS.md`)

---

## 1. Product Requirements Document (PRD)

### 1.1 Executive Summary & Vision
Small and medium-sized construction contractors in India manage projects using a fragmented mix of WhatsApp groups, paper muster rolls, spreadsheets, and ad-hoc phone calls. This causes material pilferage, delayed Daily Progress Reports (DPRs), untracked petty cash leakage, BOQ budget overruns, disputed sub-contractor Running Account (RA) bills, and lost drawing revisions.

**BuildFlow** is a multi-tenant B2B SaaS platform purpose-built for Indian SMB contractors across residential, commercial, interior, civil, and infrastructure sub-contracting workflows. It unifies project execution, site reporting, material procurement and inventory, labour muster rolls, sub-contractor RA billing, BOQ budget tracking, and versioned drawing management in a single mobile-responsive web application with strict organization-level tenant isolation.

### 1.2 Target Customer Profile (ICP)
- **Primary ICP:** General SMB construction contractors in India (5–150 employees, managing 2–25 concurrent sites, ₹1 Cr – ₹100 Cr annual project volume).
- **Supported Segments (via Configurable Project Templates):**
  - Residential & Commercial Building Contractors (turnkey / civil / finishing)
  - Interior & Fit-Out Contractors
  - Civil & Infrastructure Sub-Contractors (roads, utilities, MEP)
- **Key Personas:**
  - **Contractor Owner / Managing Director:** Wants real-time visibility into cash burn, BOQ vs. actuals, site delays, and approval control.
  - **Project Manager (PM):** Coordinates BOQs, tasks, schedules, drawing revisions, material approvals, and RA bills.
  - **Site Engineer / Supervisor:** Needs fast mobile entry (including Phone OTP login) for daily attendance, DPRs, site photos, material indents, and Goods Receipt Notes (GRNs).
  - **Store Keeper / Procurement Officer:** Tracks vendor POs, site deliveries, stock ledger, and material issues.
  - **Accounts / Billing Officer:** Verifies bills, applies GST/TDS metadata, tracks petty cash, and exports reports for Tally/CA reconciliation.
  - **Client / Architect (External Stakeholder):** Needs read-only portal access to approved DPRs, milestone progress, and published drawing revisions.

### 1.3 Business Objectives & Success Metrics (KPIs)
| Objective | Target Metric (MVP / 6 Months Post-Launch) |
| :--- | :--- |
| Rapid site adoption | Site engineers submit DPR + labour attendance in **< 5 minutes/day** |
| Cost & material visibility | **100%** of material receipts/issues and petty cash mapped to a project & BOQ/cost head |
| Billing accuracy | Reduce RA bill reconciliation discrepancies and cycle time by **≥ 40%** |
| Tenant security | **0** cross-tenant data leaks; 100% backend RBAC & `organization_id` isolation |
| Export & audit readiness | Complete audit trail on financial/approval mutations and 1-click CSV/PDF GST/TDS exports |

### 1.4 Technical & Architectural Alignment (`AGENTS.md`)
- **Frontend:** Next.js, React, TypeScript, Tailwind CSS (mobile-responsive web app + Client/Architect portal).
- **Backend:** Python, FastAPI, SQLAlchemy, Alembic (modular monolith; business logic in service layer, never in route handlers).
- **Database:** PostgreSQL (shared schema with strict `organization_id` tenant isolation; all schema changes via Alembic migrations).
- **Async Jobs & Cache:** Redis + Celery (PDF/CSV report exports, OTP dispatch, notifications, background file processing).
- **Object Storage:** S3-compatible storage (presigned URLs for site photos, PDFs, CAD drawings, bills/challans).
- **AI Service (`ai-service/`):** Explicitly **deferred to Phase 2**; MVP stores clean structured metadata and S3 document references so RAG indexing (OpenAI API + embeddings) can be added cleanly later without refactoring core domain models.
- **DevOps:** Docker, GitHub Actions, AWS.

---

## 2. MVP Feature List (With Business Purpose & Acceptance Criteria)

> **Scope Note:** All MVP features operate strictly within the authenticated user's `organization_id` tenant boundary and enforce backend RBAC + audit logging.

### Module A: Multi-Tenancy, Auth & Organization Setup

#### F-01: Organization Onboarding & Tenant Isolation
- **Business Purpose:** Allow contracting firms to self-register and operate in an isolated workspace where projects, finances, vendors, and documents are strictly invisible to other tenants.
- **Acceptance Criteria:**
  1. An owner can register a new organization with firm name, primary contact, GSTIN (optional), and default project template preference.
  2. Every tenant-scoped database record stores a non-nullable `organization_id`.
  3. All API queries and mutations derive `organization_id` from the verified auth context (never trusted solely from client payload).
  4. Cross-tenant access attempts (e.g., guessing another tenant's resource UUID) return HTTP `403` or `404` and never leak existence or data.
  5. Organization creation and member role changes are recorded in the audit log.

#### F-02: Authentication (Email/Password & Phone OTP)
- **Business Purpose:** Support office staff (Email/Password) and Indian field engineers/supervisors who primarily rely on mobile numbers (Phone OTP).
- **Acceptance Criteria:**
  1. Users can sign up/log in using Email + Password (hashed with Argon2/bcrypt) OR Indian mobile number (`+91`) + 6-digit OTP.
  2. OTPs expire within 5 minutes, are rate-limited (e.g., max 5 requests/15 min per number/IP), and support single-use verification via Redis.
  3. Authenticated sessions issue short-lived JWT access tokens + secure refresh tokens; logout revokes refresh tokens.
  4. Invited users join the specified organization with their assigned role upon first login.

#### F-03: Configurable Project Templates
- **Business Purpose:** Support general Indian SMB contractors (residential, commercial, interior, civil/infra) without hardcoding a single construction workflow.
- **Acceptance Criteria:**
  1. Admins/PMs can select a starter template (e.g., *Residential Building*, *Commercial Fit-Out*, *Civil/Infra Sub-Contract*, or *Blank*) when creating a project.
  2. Templates pre-populate standard task stages/WBS groups and BOQ cost categories (e.g., Excavation, RCC, Masonry, MEP, Finishing).
  3. Users can customize, add, rename, or reorder stages and cost categories per project.

---

### Module B: Projects, Tasks & Daily Progress Reports (DPR)

#### F-04: Project & Task / Milestone Management
- **Business Purpose:** Provide structured WBS (Work Breakdown Structure) tracking so PMs and owners know what work is planned, in progress, delayed, or completed across sites.
- **Acceptance Criteria:**
  1. Users with permission can create projects with name, site address/city, client details, start/target end dates, contract value, and assigned team members.
  2. Within a project, PMs can create hierarchical tasks/milestones with assignee, planned start/end dates, status (`Not Started`, `In Progress`, `Blocked`, `Completed`), and % completion.
  3. Project dashboard displays overdue tasks, overall % progress, and status breakdown.
  4. Project creation, archival, and milestone status changes write audit log entries.

#### F-05: Daily Progress Report (DPR) with Site Photos
- **Business Purpose:** Replace unstructured WhatsApp updates with standardized daily site logs covering work done, weather/hindrances, equipment used, and timestamped photo evidence.
- **Acceptance Criteria:**
  1. Site Engineers can submit one or more DPRs per project per date via mobile-responsive UI.
  2. A DPR captures: date, work summary, linked tasks & quantities executed, weather/delay reasons, labour headcount summary (auto-linked or entered), and up to N site photos uploaded directly to S3 via presigned URLs.
  3. PMs can review, request revision, or approve a DPR; approved DPRs become locked for editing (changes require revision/re-approval with audit trail).
  4. PMs can mark specific DPRs as "Visible to Client Portal" (default: internal only until approved/shared).

---

### Module C: BOQ, Budget vs. Actuals & Petty Cash

#### F-06: Bill of Quantities (BOQ) & Project Budget Baseline
- **Business Purpose:** Establish itemized cost and quantity baselines using Indian construction units (`Sq.ft`, `Sq.m`, `Cu.m`, `Rft`, `MT`, `Bags`, `Nos`, `LS`) to prevent silent cost overruns.
- **Acceptance Criteria:**
  1. PMs can create/edit BOQ line items (Item Code, Description, Category, Unit of Measure, Estimated Qty, Unit Rate, Planned Amount) or import them via CSV.
  2. System automatically computes line totals and overall project budgeted cost.
  3. Once baselined, edits to BOQ quantities/rates require PM/Owner permission and log previous vs. new values in the audit log.

#### F-07: Budget vs. Actual Cost Tracking (Operational GST/TDS Ready)
- **Business Purpose:** Give contractors real-time visibility into committed and actual spend against BOQ budgets, capturing GST and TDS fields required by Indian accountants.
- **Acceptance Criteria:**
  1. Expenses (material invoices, sub-contractor RA bills, petty cash, equipment hire) can be tagged to a Project and optional BOQ line item / cost head.
  2. Expense entries support operational Indian tax fields: Vendor GSTIN, Invoice No., Invoice Date, Taxable Value, GST % (`0%`, `5%`, `12%`, `18%`, `28%`), CGST/SGST or IGST split, and TDS % + TDS Amount.
  3. Project financial summary displays: `Budgeted Cost`, `Committed (Approved POs/WOs)`, `Actual Certified Spend`, and `Variance (₹ and %)`.
  4. Accounts/Owners can export filtered cost ledgers to CSV/PDF via background job.

#### F-08: Site Petty Cash Management
- **Business Purpose:** Control daily site cash advances and miscellaneous spend (tea, local transport, urgent consumables) that commonly leak without receipts.
- **Acceptance Criteria:**
  1. Accounts/Owner can record cash advances issued to a Site Engineer/Supervisor for a specific project.
  2. Site Engineers can log petty cash expenses with amount, category, description, date, and optional receipt photo (S3 upload).
  3. System maintains running petty cash balance per custodian per project (`Issued - Approved Expenses = Balance`).
  4. PM/Accounts can approve or reject petty cash entries; rejected entries do not deduct from approved spend and carry a rejection reason.

---

### Module D: Material Indent, Purchase Orders & Site Inventory

#### F-09: Material Indent (Site Requisition)
- **Business Purpose:** Formalize site material requests before purchasing to prevent duplicate orders and unapproved buying.
- **Acceptance Criteria:**
  1. Site Engineers can raise a Material Indent specifying project, required-by date, material item(s), quantity, unit, and optional BOQ link.
  2. Indents follow a state workflow: `Draft` → `Submitted` → `Approved` / `Rejected` → `Converted to PO` / `Fulfilled from Stock`.
  3. Approvers (PM/Owner) receive in-app notifications and audit logs record approval/rejection timestamps and actor.

#### F-10: Vendor Directory & Purchase Orders (PO)
- **Business Purpose:** Standardize supplier rate tracking, formal PO generation, and delivery tracking against approved indents.
- **Acceptance Criteria:**
  1. Organization maintains a reusable Vendor Master (Name, Contact, Phone, Address, GSTIN, PAN, Material Categories).
  2. Procurement/PM can create a PO from an approved indent (or directly with permission), capturing vendor, item rates, GST%, delivery site, and payment terms.
  3. POs support `Draft` → `Pending Approval` → `Approved/Issued` → `Partially Received` → `Closed` / `Cancelled`.
  4. Approved POs generate a downloadable branded PDF with GST breakdown.

#### F-11: Goods Receipt Note (GRN) & Site Inventory Ledger
- **Business Purpose:** Verify physical quantities received at site against POs and maintain an accurate stock ledger as materials are issued for work.
- **Acceptance Criteria:**
  1. Store Keeper / Site Engineer can log a GRN against an Issued/Partially Received PO (or direct cash purchase), recording received qty, damaged/rejected qty, challan/invoice no., and challan photo.
  2. Submitting a GRN automatically updates PO fulfillment status (`Partially Received` when `received < ordered`, `Closed` when fully received) and increments site stock ledger.
  3. Store Keeper / Site Engineer can record Material Issue (stock out) to a task/floor/sub-contractor, preventing negative stock unless explicitly overridden with an audit flag.
  4. Site stock view shows Current Stock, Total Received, Total Issued, and Low-Stock threshold alerts.

---

### Module E: Labour Attendance, Muster Roll & Sub-Contractor RA Billing

#### F-12: Daily Labour Attendance & Muster Roll
- **Business Purpose:** Replace paper attendance registers with accurate daily headcount and wage tracking across skilled/unskilled trades (Mason, Helper, Carpenter, Bar Bender, Electrician, etc.).
- **Acceptance Criteria:**
  1. Site Engineer can log daily attendance by labour category or named worker (contractor own labour or petty labour supplier) with shift/hours (`Full Day`, `Half Day`, `Overtime hrs`).
  2. Daily attendance total automatically feeds into (or reconciles with) the project's DPR for that date.
  3. System generates a date-range Muster Roll summary showing total man-days and estimated wage liability per trade/supplier, exportable to CSV/PDF.

#### F-13: Sub-Contractor Work Orders & Running Account (RA) Billing
- **Business Purpose:** Track piece-rate/item-rate sub-contractor progress, retention money, advances, GST, and TDS in RA bills—a core pain point in Indian construction.
- **Acceptance Criteria:**
  1. PM/Procurement can create a Sub-Contractor Work Order linked to a project, vendor/sub-contractor, BOQ items/rates, retention %, and TDS %.
  2. Site Engineer/PM can create an RA Bill (`RA-1`, `RA-2`, etc.) referencing the Work Order, entering cumulative/current executed quantities (preventing billing above ordered qty without variation approval).
  3. System auto-calculates: `Gross Bill Amount`, `Previous Billed`, `Current Bill Amount`, `Retention Deduction`, `Advance Recovery`, `GST`, `TDS Deduction`, and `Net Payable`.
  4. RA Bills follow `Draft` → `Verified (Site/PM)` → `Approved (Owner/Accounts)` → `Paid (Recorded)`; every state transition is audit-logged and updates Project Actual Spend.

---

### Module F: Document & Drawing Management

#### F-14: Versioned Drawings & Document Repository
- **Business Purpose:** Ensure site teams always build from the latest "Good for Construction" (GFC) drawing revision and never execute work off outdated PDFs/CADs.
- **Acceptance Criteria:**
  1. Users can upload project documents (PDF drawings, `.dwg`/`.dxf` CAD files, BOQs, contracts, test certificates) to S3-compatible storage via presigned URLs.
  2. Documents are organized by category (`Architectural`, `Structural`, `MEP`, `Contracts`, `Permits`, `Invoices/Other`) and support automatic version numbering (`v1`, `v2`, `v3`) for the same drawing sheet/document code.
  3. Exactly one version can be marked `Current / GFC`; older versions remain accessible in read-only history marked `Superseded`.
  4. PMs can toggle whether a document/version is shared to the Client/Architect Portal.
  5. Browser-supported formats (PDF, PNG, JPG) preview in-app; CAD/other files download via time-limited signed URLs.

---

### Module G: Client / Architect Portal & Auditability

#### F-15: Read-Only Client / Architect Portal
- **Business Purpose:** Reduce constant status calls from clients/architects by giving them self-service visibility into approved site progress and shared drawings.
- **Acceptance Criteria:**
  1. PM/Owner can invite an external Client or Architect to specific project(s) with the `Client / Architect` role.
  2. Portal users ONLY see projects they are assigned to, and ONLY see: milestone progress summary, DPRs explicitly marked visible to client, and shared drawings/documents.
  3. Portal users CANNOT view internal vendor rates, sub-contractor RA bills, petty cash, labour wage rates, or internal BOQ cost margins.
  4. Portal users can add read-only review comments/acknowledgements on shared drawings or milestones (logged in audit history) without modifying project data.

#### F-16: Centralized Audit Log & Operational Reporting Exports
- **Business Purpose:** Provide accountability across distributed sites and enable Indian accountants/owners to reconcile data externally.
- **Acceptance Criteria:**
  1. System automatically records immutable audit events (`timestamp`, `organization_id`, `actor_user_id`, `action`, `entity_type`, `entity_id`, `before_summary`, `after_summary`, `ip_address`) for auth events, role changes, BOQ edits, PO/Indent/RA Bill/Petty Cash approvals, and drawing GFC changes.
  2. Owner/Accounts can filter and view audit logs by project, user, date range, and entity type.
  3. Async Celery jobs generate downloadable CSV/PDF exports (DPR bundle, Muster Roll, Stock Ledger, Expense & GST/TDS Register, RA Bill Summary) without blocking API requests.

---

## 3. User Roles and Permissions (Backend-Enforced RBAC)

All permissions are enforced on the FastAPI backend via dependency/service guards scoped to `organization_id` and assigned project memberships.

| Capability / Resource | Owner / MD | Project Manager (PM) | Site Engineer / Supervisor | Store Keeper / Procurement | Accounts / Billing | Client / Architect (External) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Org Settings, Billing & User Invites** | Full | View | — | — | View | — |
| **Audit Logs (View)** | Full (All) | Project-Scoped | — | — | Financial Logs | — |
| **Create / Archive Projects** | Full | Create / Edit Assigned | — | — | View | — |
| **Tasks & Milestones** | Full | Full (Assigned Projects) | Update Status | View | View | View (Summary) |
| **DPR & Site Photos** | Full | Create / Approve / Share | Create / Edit Own Draft | View | View | View (Shared Only) |
| **BOQ & Budget Baseline** | Full | Create / Edit | View (Qty Only / Configurable) | View (Qty Only) | View | — |
| **Expenses & Petty Cash** | Full / Approve | Verify / Approve | Submit Petty Cash | — | Full / Mark Paid | — |
| **Material Indents** | Approve / View | Approve / Create | Create / View | Create / Fulfill | View | — |
| **Vendor Master & POs** | Full / Approve | Create / Approve (up to limit) | View Delivery | Create / Manage | View / Match Invoice | — |
| **GRN & Site Stock Ledger** | Full | View / Adjust | Create GRN / Issue | Full (GRN & Issue) | View | — |
| **Labour Attendance / Muster** | Full | Verify / View | Create / Edit Daily | — | View / Export | — |
| **Sub-Contractor WO & RA Bills** | Full / Final Approve | Create WO / Verify RA | Enter Measurements | — | Verify Tax / Mark Paid | — |
| **Drawings & Documents** | Full | Upload / Mark GFC / Share | View / Download | View Specs | View Contracts/Bills | View (Shared Only) + Comment |

> **Security Rule:** Roles are assigned per user within an organization; project-level assignment further restricts PMs, Site Engineers, Store Keepers, and Clients to only their assigned projects unless granted organization-wide visibility (Owner/Accounts).

---

## 4. Core User Journeys

### Journey 1: Organization Onboarding & Project Setup (Owner / PM)
1. Contractor Owner registers via Email/Password or Phone OTP and creates their Organization (`Apex Buildcon Pvt. Ltd.`).
2. Owner invites team members (PM, Site Engineer, Store Keeper, Accounts) with specific roles via email/phone.
3. PM creates a new Project (`Greenview Residency - Tower B`), selects the *Residential Building* template, sets budget/dates, and assigns the Site Engineer and Store Keeper.
4. PM uploads initial GFC Architectural & Structural PDFs and imports/enters the baseline BOQ.
5. PM invites the external Client/Architect to the read-only portal for `Greenview Residency`.

### Journey 2: Daily Field Execution on Mobile Web (Site Engineer)
1. Site Engineer opens BuildFlow on a smartphone browser and logs in quickly via `+91` Phone OTP.
2. Selects `Greenview Residency`, opens **Daily Attendance**, taps trade categories/workers present, and saves the day's muster log.
3. Opens **New DPR**, links active tasks, enters executed quantities, notes a 2-hour rain delay, snaps/uploads 4 site photos (uploaded directly to S3 via presigned URLs), and submits.
4. Notices low cement stock, raises a **Material Indent** for 200 bags of OPC 53 grade cement, and submits for PM approval.
5. PM receives notification, reviews & approves the DPR (optionally toggling "Share with Client") and approves the Material Indent.

### Journey 3: Procurement to Site Inventory (Procurement → Store Keeper)
1. Procurement converts the approved Material Indent into a **Purchase Order** to a registered vendor with agreed unit rate and 28% GST, and submits for Owner/PM approval.
2. Upon approval, system generates a branded PO PDF for dispatch to the vendor.
3. When the truck arrives at site, Store Keeper opens the PO, creates a **GRN**, records 195 bags received and 5 damaged, and uploads a photo of the delivery challan.
4. Site Stock Ledger automatically increments by 195 bags; PO updates to `Partially Received`.
5. Later, Store Keeper records a **Material Issue** of 50 bags to the Ground Floor Slab task, updating remaining stock to 145 bags.

### Journey 4: Sub-Contractor RA Billing & Cost Control (Site Engineer → PM → Accounts)
1. PM creates a **Work Order** for a Masonry sub-contractor linked to BOQ brickwork items with 5% retention and 1% TDS.
2. At month-end, Site Engineer records measured quantities and drafts `RA-01`.
3. System computes gross amount, retention, advance recovery, CGST/SGST (or IGST), TDS, and net payable.
4. PM verifies execution against DPR/BOQ; Owner/Accounts approves and records payment reference.
5. Project **Budget vs. Actuals** dashboard updates in real time, and Accounts exports the monthly GST/TDS register CSV.

### Journey 5: Drawing Revision & Client Portal Visibility (PM → Client/Architect)
1. Architect sends revised structural drawing `STR-104 Rev 2`.
2. PM uploads `STR-104` as `v2` and marks it `Current / GFC`; `v1` automatically transitions to `Superseded`.
3. Site Engineer immediately sees a clear `v2 (GFC)` badge on mobile before bar-bending begins.
4. Client logs into the read-only portal, views the shared DPRs with progress photos, checks milestone completion, and downloads the shared `STR-104 v2` drawing without calling the PM.

---

## 5. Functional and Non-Functional Requirements

### 5.1 Functional Requirements (FR)

| ID | Category | Requirement |
| :--- | :--- | :--- |
| **FR-01** | Multi-Tenancy | Every domain table (`projects`, `tasks`, `dprs`, `boq_items`, `indents`, `pos`, `grns`, `stock_ledger`, `attendance`, `ra_bills`, `expenses`, `documents`, `audit_logs`) must enforce tenant isolation via `organization_id`. |
| **FR-02** | Auth & RBAC | Support Email+Password and Phone OTP authentication, role assignment, project-level membership scoping, and backend permission checks on every endpoint. |
| **FR-03** | Templates & WBS | Provide configurable project templates that seed task stages and BOQ cost categories on project creation. |
| **FR-04** | DPR & Media | Support daily DPR submission with task progress, weather/delay tags, labour summary, and S3-backed photo attachments. |
| **FR-05** | BOQ & Costing | Maintain itemized BOQ baselines, track committed vs. actual costs, and capture GST/TDS fields on expenses and RA bills. |
| **FR-06** | Petty Cash | Track project cash advances, expense claims with receipt uploads, approval workflow, and running custodian balances. |
| **FR-07** | Procurement | Support Material Indent → Approval → PO → GRN → Stock Ledger → Material Issue lifecycle with partial delivery support. |
| **FR-08** | Labour & RA Billing | Support daily muster roll entry, wage liability estimation, sub-contractor Work Orders, and cumulative RA bill calculation (retention, advances, GST, TDS). |
| **FR-09** | Documents | Support versioned drawing/document uploads, `Current / GFC` vs. `Superseded` state, and selective sharing to Client Portal. |
| **FR-10** | Client Portal | Provide a restricted read-only portal view for Clients/Architects exposing only shared DPRs, milestones, and shared drawings (excluding all cost/vendor/wage internals). |
| **FR-11** | Exports & Audit | Provide async CSV/PDF exports via Celery/Redis and immutable audit logs for all security and financial/approval state transitions. |

### 5.2 Non-Functional Requirements (NFR)

| Category | Requirement |
| :--- | :--- |
| **Security & Isolation** | Zero cross-tenant data leakage; parameterized ORM queries; strict Pydantic input validation; signed/expiring S3 presigned URLs (max 15 min TTL for private downloads); no secrets in code. |
| **Performance (Field Mobile)** | P95 API response time **< 300 ms** for standard CRUD endpoints; frontend optimized for 4G/variable mobile networks (lightweight payloads, client-side image compression before S3 upload). |
| **Scalability & Async Processing** | Heavy tasks (PDF generation, multi-month CSV exports, OTP delivery, image thumbnails) offloaded to Celery workers backed by Redis. |
| **Availability & Data Durability** | Target **99.5%** uptime during business hours (IST); daily automated PostgreSQL backups with point-in-time recovery (PITR) and S3 object versioning for drawings/receipts. |
| **Maintainability** | Modular monolith in FastAPI with clean domain modules (`auth`, `tenants`, `projects`, `dpr`, `boq`, `procurement`, `labour`, `documents`, `portal`, `audit`); business logic in services, never in route handlers; 100% Alembic migrations. |
| **Localization Readiness (India)** | Default currency `INR (₹)` with Indian numbering format (`Lakhs/Crores` display option), IST (`Asia/Kolkata`) timestamps, `+91` phone format, GSTIN/PAN validation patterns, and Indian construction UoMs. |
| **Testability** | Automated unit & integration tests (Pytest for backend tenant isolation, RBAC, billing math, stock ledger invariants; Playwright/RTL for critical frontend flows). |

---

## 6. MVP vs. Future Features Roadmap

| Capability Area | MVP (Phase 1) | Phase 2 (AI & Ecosystem Integrations) | Phase 3 (Enterprise & Automation) |
| :--- | :--- | :--- | :--- |
| **Project & Site Ops** | Projects, templates, tasks, DPRs with photos | Offline-first PWA DPR sync for zero-network sites; Gantt dependencies | Multi-site portfolio resource leveling & critical path forecasting |
| **AI & RAG (`ai-service/`)** | *Deferred* (clean S3 + metadata foundation only) | RAG Q&A over drawings/BOQs/contracts (OpenAI + embeddings); auto DPR daily digest; cost-overrun anomaly alerts | AI BOQ extraction from tender PDFs; automated schedule delay risk prediction |
| **Finance & Tax (India)** | Operational GST/TDS fields, petty cash, Budget vs. Actuals, CSV/PDF exports | Two-way Tally Prime / Zoho Books sync; payment reminders | Direct GST e-Invoicing / e-Way Bill portal integration; bank payout reconciliation |
| **Procurement & Inventory** | Vendor Master, Indents, POs, GRN, Site Stock Ledger | Vendor WhatsApp/email PO acknowledgment links; multi-site stock transfers | Dedicated Vendor Bid/RFQ portal & rate-comparison engine |
| **Labour & Sub-Contractors** | Daily muster roll, Work Orders, RA Bills (retention/GST/TDS) | Aadhaar/ID verification metadata; contractor scorecards | Biometric / GPS-geofenced attendance hardware integration |
| **Collaboration & Comms** | In-app notifications & Read-only Client/Architect Portal | WhatsApp Business API alerts & DPR bot | Client variation/change-order digital sign-off workflow |

---

## 7. Main Business Workflows

### 7.1 Procurement & Inventory Lifecycle
```mermaid
flowchart LR
    A[Site Engineer raises Material Indent] --> B{PM / Owner Approval}
    B -- Rejected --> C[Indent Rejected with Reason]
    B -- Approved --> D{In Central/Site Stock?}
    D -- Yes --> E[Issue from Site Stock Ledger]
    D -- No --> F[Procurement creates Purchase Order]
    F --> G{PO Approved?}
    G -- Yes --> H[PO Issued to Vendor / PDF Generated]
    H --> I[Store Keeper logs GRN + Challan Photo]
    I --> J[Stock Ledger Incremented + PO Status Updated]
    J --> E
```

### 7.2 Sub-Contractor RA Billing & Budget Control
```mermaid
flowchart TD
    A[Baselined BOQ Line Items] --> B[Create Sub-Contractor Work Order]
    B --> C[Site Engineer / PM enters Measured Qty in RA Bill]
    C --> D[Validate Qty <= WO Limit unless Variation Approved]
    D --> E[Auto-Compute Gross, Retention, Advance Recovery, GST & TDS]
    E --> F{PM Verification}
    F -- Revision Requested --> C
    F -- Verified --> G{Owner / Accounts Approval}
    G -- Approved --> H[Update Project Actual Spend + Audit Log]
    H --> I[Accounts Marks Paid & Exports GST/TDS Register]
```

### 7.3 Daily Site Execution & Client Visibility
```mermaid
stateDiagram-v2
    [*] --> Draft: Site Engineer creates DPR + Photos + Attendance
    Draft --> Submitted: Submit Daily Report
    Submitted --> RevisionRequested: PM requests clarification
    RevisionRequested --> Submitted: Site Engineer updates & resubmits
    Submitted --> Approved: PM approves (Locked + Audit Logged)
    Approved --> SharedWithClient: PM toggles Client Visibility
    SharedWithClient --> [*]
```

### 7.4 Drawing Version Control
```mermaid
flowchart LR
    A[Upload Drawing PDF/CAD to S3] --> B[Assign Sheet Code e.g. STR-104]
    B --> C[Auto-Increment Version v1 -> v2]
    C --> D{Mark as Current / GFC?}
    D -- Yes --> E[Previous GFC Auto-Marked Superseded]
    E --> F[Notify Assigned Site Team + Optional Client Portal Share]
    D -- No --> G[Stored as Reference / Draft Version]
```

---

## 8. Risks, Assumptions, and Open Decisions

### 8.1 Key Risks & Mitigations
| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Low site adoption (WhatsApp habit)** | Site engineers skip DPR/attendance entry | Keep mobile flows under 3 taps, support Phone OTP login, compress photos client-side, and provide fast 1-screen daily entry. |
| **Poor cellular connectivity on remote sites** | Failed photo uploads or lost DPR drafts | Upload photos asynchronously via S3 presigned URLs with retry & local browser draft persistence (`localStorage`), paving path for Phase 2 offline PWA. |
| **Cross-tenant data leak** | Severe trust & legal breach | Enforce `organization_id` scoping in service/repository base queries, automated cross-tenant negative integration tests, and PostgreSQL Row-Level Security (RLS) defense-in-depth if appropriate. |
| **Inventory / RA billing math discrepancies** | Financial disputes with vendors/sub-contractors | Use `NUMERIC/DECIMAL` types (never float) for all currency/quantities; enforce immutable ledger entries (append/adjust rather than silent overwrite) + audit logs. |
| **Scope creep in MVP** | Delayed launch across 5 modules | Keep each module focused on core happy-path workflows; defer Tally sync, e-Invoicing, AI RAG, and Gantt auto-scheduling strictly to Phase 2. |
| **Misinterpreting tax fields as legal filing** | Liability if contractors rely on app for GST filing | Label GST/TDS clearly as operational tracking & export helpers; advise CA/accounting software verification prior to statutory filing. |

### 8.2 Key Assumptions
1. **Connectivity:** Site supervisors have at least intermittent 3G/4G smartphone connectivity to upload DPRs and photos during or at the end of the shift (full offline-first sync is Phase 2).
2. **File Sizes:** Drawing PDFs/CADs and photo attachments are stored directly in S3-compatible object storage (not PostgreSQL) with reasonable per-file size caps (e.g., 25 MB for photos, 100 MB for drawings).
3. **Single Currency:** MVP operates solely in `INR (₹)`.
4. **SMS / OTP Provider:** An Indian DLT-compliant SMS/WhatsApp OTP gateway (e.g., MSG91 / Twilio / AWS SNS) will be configured via environment variables in `infrastructure/`.
5. **AI Readiness:** Even though `ai-service/` is deferred to Phase 2, document metadata, BOQ descriptions, and DPR text are persisted cleanly in PostgreSQL + S3 so Phase 2 RAG ingestion requires no breaking schema rewrites.

### 8.3 Minor Implementation Decisions to Confirm Before Coding Begins
1. **PO Approval Thresholds:** Should PO approval be mandatory for *all* POs in MVP, or configurable with an amount threshold (e.g., Site/PM up to ₹50,000, Owner above ₹50,000)?
2. **OTP Delivery Channel:** Should Phone OTP in MVP use SMS (DLT-registered in India), WhatsApp Business API, or an abstraction supporting SMS first?
3. **PostgreSQL Isolation Enforcement:** Confirm whether `organization_id` filtering in the SQLAlchemy repository/session layer is sufficient for MVP or if we should also enable PostgreSQL Row-Level Security (RLS) policies in Alembic migrations from Day 1.

