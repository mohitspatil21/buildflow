# BuildFlow Frontend

Next.js App Router, React, TypeScript, and Tailwind CSS application shell for **BuildFlow**.

## Tech Stack

- **Next.js 15** (App Router) & **React 19**
- **TypeScript** (strict mode)
- **Tailwind CSS** (Construction SaaS palette: Blueprint Navy `#0F172A`, Safety Amber `#D97706`, Concrete Canvas `#F8FAFC`)
- **Lucide React** icons

## Folder Structure

```text
frontend/
├── src/
│   ├── app/
│   │   ├── layout.tsx          # Root App Router layout wrapping AppShell
│   │   ├── page.tsx            # Placeholder Dashboard route (/)
│   │   ├── loading.tsx         # Route-level loading state
│   │   ├── error.tsx           # Route-level error boundary
│   │   └── globals.css         # Tailwind base styles
│   ├── components/
│   │   ├── layout/             # AppShell, responsive Sidebar (drawer on mobile), Topbar
│   │   ├── dashboard/          # PlaceholderDashboard & live BackendStatusBanner
│   │   └── ui/                 # Button, Card, Dialog, FormControls, Table, States, StatusBadge
│   └── lib/
│       ├── api-client.ts       # Typed fetch wrapper with timeout, Idempotency-Key & ApiError
│       ├── env.ts              # NEXT_PUBLIC_API_BASE_URL & NEXT_PUBLIC_API_PREFIX resolver
│       └── utils.ts            # Class merging helper
├── .env.example                # Public frontend environment variable template
└── package.json
```

## Setup & Running Locally

From `buildflow/frontend/`:

```powershell
# 1. Install dependencies
npm install

# 2. Configure environment variables
Copy-Item .env.example .env.local
# Ensure NEXT_PUBLIC_API_BASE_URL points to your running FastAPI server (default http://localhost:8000)

# 3. Start the Next.js development server
npm run dev
```

Open `http://localhost:3000`.

## Quality Checks

```powershell
npm run typecheck
npm run lint
npm run build
```

