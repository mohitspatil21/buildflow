"use client";

import * as React from "react";
import {
  Building2,
  ClipboardList,
  FolderPlus,
  IndianRupee,
  Layers,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import {
  FormField,
  Input,
  Select,
  Textarea,
} from "@/components/ui/FormControls";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTable, TableColumn } from "@/components/ui/Table";
import { BackendStatusBanner } from "./BackendStatusBanner";

interface ModuleFoundationRow {
  id: string;
  module: string;
  purpose: string;
  status: "Ready" | "Planned";
}

const MODULE_STATUS_ROWS: ModuleFoundationRow[] = [
  {
    id: "core-shell",
    module: "Application Shell & Design System",
    purpose: "Responsive layout, sidebar, topbar, reusable UI primitives & API client",
    status: "Ready",
  },
  {
    id: "auth-tenants",
    module: "Authentication & Multi-Tenant Orgs",
    purpose: "Email/Password, +91 Phone OTP, organization & project RBAC",
    status: "Planned",
  },
  {
    id: "projects-dpr",
    module: "Projects, Tasks & Daily Site Reports",
    purpose: "Configurable templates, WBS milestones, DPR & S3 site photos",
    status: "Planned",
  },
  {
    id: "boq-finance",
    module: "BOQ, Budgets & Petty Cash",
    purpose: "Baseline BOQ, committed vs. actuals, GST/TDS fields & approvals",
    status: "Planned",
  },
  {
    id: "procurement",
    module: "Material Indents, POs & Stock Ledger",
    purpose: "Vendor master, purchase orders, GRN receipts & site stock tracking",
    status: "Planned",
  },
  {
    id: "labour-ra",
    module: "Labour Muster & Sub-Contractor RA Bills",
    purpose: "Daily attendance, work orders, retention, GST & TDS net payable",
    status: "Planned",
  },
];

const PLACEHOLDER_METRICS = [
  {
    label: "Active Construction Sites",
    value: "—",
    note: "Available after Projects module",
    icon: Building2,
  },
  {
    label: "Daily Site Reports (Today)",
    value: "—",
    note: "Available after DPR module",
    icon: ClipboardList,
  },
  {
    label: "Pending Approvals",
    value: "—",
    note: "Indents, POs & RA Bills",
    icon: Layers,
  },
  {
    label: "Certified Project Spend (INR)",
    value: "—",
    note: "Available after BOQ & Expenses",
    icon: IndianRupee,
  },
];

export function PlaceholderDashboard() {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [showEmptyTable, setShowEmptyTable] = React.useState(false);
  const [projectName, setProjectName] = React.useState("");
  const [templateType, setTemplateType] = React.useState("RESIDENTIAL");
  const [siteNotes, setSiteNotes] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [previewMessage, setPreviewMessage] = React.useState<string | null>(null);

  const columns: TableColumn<ModuleFoundationRow>[] = [
    {
      key: "module",
      header: "Module",
      render: (row) => (
        <span className="font-medium text-slate-900">{row.module}</span>
      ),
    },
    {
      key: "purpose",
      header: "Scope",
      render: (row) => <span className="text-slate-600">{row.purpose}</span>,
    },
    {
      key: "status",
      header: "Stage",
      render: (row) => (
        <StatusBadge tone={row.status === "Ready" ? "success" : "neutral"}>
          {row.status}
        </StatusBadge>
      ),
    },
  ];

  const handlePreviewSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!projectName.trim()) {
      setFormError("Project name is required to validate the form component.");
      return;
    }
    setFormError(null);
    setPreviewMessage(
      `UI form validated for "${projectName.trim()}" (${templateType}). Backend persistence will be enabled when the Projects module is implemented.`
    );
    setDialogOpen(false);
    setProjectName("");
    setSiteNotes("");
  };

  return (
    <div className="space-y-6">
      {/* Live API Client connectivity check */}
      <BackendStatusBanner />

      {/* Welcome & UI Component Preview Header */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 py-5 md:flex-row md:items-center">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">
              Welcome to BuildFlow
            </h2>
            <p className="max-w-2xl text-sm text-slate-600">
              This is the initial application shell and placeholder dashboard.
              No business modules or simulated production metrics are loaded
              yet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="md"
              onClick={() => setShowEmptyTable((prev) => !prev)}
            >
              {showEmptyTable ? "Show Rollout Table" : "Preview Empty State"}
            </Button>
            <Button
              variant="primary"
              size="md"
              leftIcon={<FolderPlus className="h-4 w-4" />}
              onClick={() => {
                setFormError(null);
                setDialogOpen(true);
              }}
            >
              Preview Dialog &amp; Form
            </Button>
          </div>
        </CardContent>
      </Card>

      {previewMessage && (
        <div
          className="flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          role="status"
        >
          <span>{previewMessage}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPreviewMessage(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* Placeholder KPI Grid (no fake production numbers) */}
      <section aria-label="Placeholder metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PLACEHOLDER_METRICS.map((metric) => {
            const Icon = metric.icon;
            return (
              <Card key={metric.label}>
                <CardContent className="flex items-start justify-between gap-3 py-5">
                  <div className="space-y-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      {metric.label}
                    </p>
                    <p className="text-2xl font-bold text-slate-400">
                      {metric.value}
                    </p>
                    <p className="text-xs text-slate-500">{metric.note}</p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Reusable DataTable + EmptyState showcase */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Platform Module Rollout</CardTitle>
            <CardDescription>
              Incremental build order per BuildFlow architecture rules.
            </CardDescription>
          </div>
          <StatusBadge tone="info">Placeholder Dashboard</StatusBadge>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={showEmptyTable ? [] : MODULE_STATUS_ROWS}
            rowKey={(row) => row.id}
            emptyTitle="No active project records yet"
            emptyDescription="Once authentication and the Projects module are built, your live construction sites and daily reports will appear here."
            emptyAction={
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowEmptyTable(false)}
              >
                Restore Rollout Table
              </Button>
            }
          />
        </CardContent>
      </Card>

      {/* Reusable Dialog + Form Controls showcase */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Project Form Component Preview"
        description="Demonstrates reusable Dialog, FormField, Input, Select, Textarea, and Button components."
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="preview-project-form" variant="primary">
              Validate Form
            </Button>
          </>
        }
      >
        <form
          id="preview-project-form"
          onSubmit={handlePreviewSubmit}
          className="space-y-4"
        >
          <FormField
            id="preview-project-name"
            label="Project Name"
            required
            error={formError ?? undefined}
            hint="Example: Greenview Residency - Tower B"
          >
            <Input
              id="preview-project-name"
              placeholder="Enter construction site name"
              value={projectName}
              hasError={Boolean(formError)}
              onChange={(e) => {
                setProjectName(e.target.value);
                if (formError) setFormError(null);
              }}
            />
          </FormField>

          <FormField id="preview-template" label="Project Template">
            <Select
              id="preview-template"
              value={templateType}
              onChange={(e) => setTemplateType(e.target.value)}
            >
              <option value="RESIDENTIAL">Residential Building</option>
              <option value="COMMERCIAL">Commercial Complex</option>
              <option value="INTERIOR">Interior &amp; Fit-Out</option>
              <option value="INFRA">Civil / Infra Sub-Contract</option>
              <option value="GENERAL">General Contractor</option>
            </Select>
          </FormField>

          <FormField
            id="preview-notes"
            label="Site Location / Notes"
            hint="UI validation preview only — nothing is saved to a database yet."
          >
            <Textarea
              id="preview-notes"
              placeholder="City, client name, or mobilization notes..."
              value={siteNotes}
              onChange={(e) => setSiteNotes(e.target.value)}
            />
          </FormField>
        </form>
      </Dialog>
    </div>
  );
}

