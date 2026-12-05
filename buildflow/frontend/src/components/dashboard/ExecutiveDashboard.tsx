"use client";

import * as React from "react";
import {
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  FlaskConical,
  IndianRupee,
  MapPin,
  Search,
  Users,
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
import { Input, Select } from "@/components/ui/FormControls";
import { StatusBadge, type BadgeTone } from "@/components/ui/StatusBadge";
import { DataTable, type TableColumn } from "@/components/ui/Table";
import {
  DASHBOARD_IS_MOCK_DATA,
  MOCK_ACTIVE_SITES,
  MOCK_DASHBOARD_METRICS,
  MOCK_PENDING_APPROVALS,
  MOCK_RECENT_DPRS,
  type ActiveSiteRow,
  type PendingApprovalItem,
} from "@/lib/mock-data/dashboard";
import { BackendStatusBanner } from "./BackendStatusBanner";

const METRIC_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "active-sites": Building2,
  "todays-dprs": ClipboardCheck,
  "pending-approvals": Clock,
  "mtd-spend": IndianRupee,
};

function dprStatusTone(status: ActiveSiteRow["dprTodayStatus"] | string): BadgeTone {
  switch (status) {
    case "Approved":
    case "Preview Approved":
      return "success";
    case "Submitted":
      return "info";
    case "Revision Requested":
    case "Preview Held":
      return "danger";
    default:
      return "warning";
  }
}

export function ExecutiveDashboard() {
  const [siteSearch, setSiteSearch] = React.useState("");
  const [dprFilter, setDprFilter] = React.useState<string>("ALL");
  const [selectedSite, setSelectedSite] = React.useState<ActiveSiteRow | null>(null);
  const [approvals, setApprovals] = React.useState<PendingApprovalItem[]>(
    MOCK_PENDING_APPROVALS
  );
  const [reviewingApproval, setReviewingApproval] =
    React.useState<PendingApprovalItem | null>(null);

  const filteredSites = React.useMemo(() => {
    const query = siteSearch.trim().toLowerCase();
    return MOCK_ACTIVE_SITES.filter((site) => {
      const matchesQuery =
        !query ||
        site.name.toLowerCase().includes(query) ||
        site.code.toLowerCase().includes(query) ||
        site.city.toLowerCase().includes(query) ||
        site.projectManager.toLowerCase().includes(query);
      const matchesDpr =
        dprFilter === "ALL" || site.dprTodayStatus === dprFilter;
      return matchesQuery && matchesDpr;
    });
  }, [siteSearch, dprFilter]);

  const siteColumns: TableColumn<ActiveSiteRow>[] = [
    {
      key: "project",
      header: "Project / Site",
      render: (row) => (
        <div className="min-w-[190px]">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-amber-700">
              {row.code}
            </span>
            <StatusBadge tone="neutral">{row.templateType}</StatusBadge>
          </div>
          <p className="mt-0.5 font-medium text-slate-900">{row.name}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {row.city} · PM: {row.projectManager}
            </span>
          </p>
        </div>
      ),
    },
    {
      key: "progress",
      header: "Progress",
      render: (row) => (
        <div className="min-w-[120px]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700">
            <span>Physical</span>
            <span>{row.progressPct}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-amber-600"
              style={{ width: `${row.progressPct}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: "budget",
      header: "Budget vs. Spend",
      render: (row) => (
        <div className="min-w-[130px] text-xs">
          <p className="font-semibold text-slate-900">{row.spentFormatted}</p>
          <p className="text-slate-500">of {row.budgetFormatted}</p>
        </div>
      ),
    },
    {
      key: "dpr",
      header: "Today's DPR",
      render: (row) => (
        <StatusBadge tone={dprStatusTone(row.dprTodayStatus)}>
          {row.dprTodayStatus}
        </StatusBadge>
      ),
    },
    {
      key: "action",
      header: "Action",
      className: "text-right",
      render: (row) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedSite(row)}
        >
          Inspect
        </Button>
      ),
    },
  ];

  const handleApprovalDecision = (
    itemId: string,
    nextStatus: "Preview Approved" | "Preview Held"
  ) => {
    setApprovals((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, status: nextStatus } : item
      )
    );
    setReviewingApproval(null);
  };

  return (
    <div className="space-y-6">
      {/* Live FastAPI connectivity probe */}
      <BackendStatusBanner />

      {/* Explicit Mock Data Notice */}
      {DASHBOARD_IS_MOCK_DATA && (
        <div
          className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center"
          role="note"
        >
          <div className="flex items-start gap-2.5 sm:items-center">
            <FlaskConical
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:mt-0"
              aria-hidden="true"
            />
            <p>
              <span className="font-semibold">Mock Data Preview:</span>{" "}
              Metrics, sites, approvals, and DPR entries below use realistic
              Indian contractor sample data until backend domain APIs are
              connected.
            </p>
          </div>
          <StatusBadge tone="warning" className="self-start sm:self-auto">
            MOCK DATA
          </StatusBadge>
        </div>
      )}

      {/* KPI Summary Cards */}
      <section aria-label="Dashboard summary metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {MOCK_DASHBOARD_METRICS.map((metric) => {
            const Icon = METRIC_ICONS[metric.id] ?? Building2;
            return (
              <Card key={metric.id}>
                <CardContent className="space-y-3 py-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {metric.label}
                        </p>
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Mock
                        </span>
                      </div>
                      <p className="text-2xl font-bold tracking-tight text-slate-900">
                        {metric.value}
                      </p>
                    </div>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <span className="text-slate-500">{metric.subtext}</span>
                    <StatusBadge tone={metric.trendTone}>
                      {metric.trendLabel}
                    </StatusBadge>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Active Construction Sites Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle>Active Construction Sites</CardTitle>
              <StatusBadge tone="warning">Mock Data</StatusBadge>
            </div>
            <CardDescription>
              Site progress, BOQ budget utilization (INR), and daily report
              compliance.
            </CardDescription>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={siteSearch}
                onChange={(e) => setSiteSearch(e.target.value)}
                placeholder="Search site, code, city, PM..."
                className="pl-9"
                aria-label="Search active construction sites"
              />
            </div>

            <Select
              value={dprFilter}
              onChange={(e) => setDprFilter(e.target.value)}
              className="sm:w-44"
              aria-label="Filter by today's DPR status"
            >
              <option value="ALL">All DPR Statuses</option>
              <option value="Approved">DPR Approved</option>
              <option value="Submitted">DPR Submitted</option>
              <option value="Pending">DPR Pending</option>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          <DataTable
            columns={siteColumns}
            data={filteredSites}
            rowKey={(row) => row.id}
            emptyTitle="No matching construction sites"
            emptyDescription="Try clearing your search or DPR status filter."
            emptyAction={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSiteSearch("");
                  setDprFilter("ALL");
                }}
              >
                Reset Filters
              </Button>
            }
          />
        </CardContent>
      </Card>

      {/* Operational Feeds: Pending Approvals & Recent DPRs */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Pending Approvals Queue */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Pending Approvals Queue</CardTitle>
                <StatusBadge tone="warning">Mock Data</StatusBadge>
              </div>
              <CardDescription>
                Indents, Purchase Orders, RA Bills &amp; Petty Cash awaiting
                review.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {approvals.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-800">
                      {item.refNumber}
                    </span>
                    <StatusBadge tone="info">{item.type}</StatusBadge>
                    {item.status !== "Pending" && (
                      <StatusBadge tone={dprStatusTone(item.status)}>
                        {item.status}
                      </StatusBadge>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900">
                    {item.partyName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.projectName} · {item.requestedBy} ·{" "}
                    {item.submittedAgo}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                  <div className="text-left sm:text-right">
                    <p className="text-sm font-bold text-slate-900">
                      {item.amountFormatted}
                    </p>
                    <p className="text-[11px] text-slate-500">{item.taxNote}</p>
                  </div>
                  <Button
                    variant={item.status === "Pending" ? "primary" : "outline"}
                    size="sm"
                    onClick={() => setReviewingApproval(item)}
                  >
                    {item.status === "Pending" ? "Review" : "Update"}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Recent Daily Site Reports */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle>Recent Daily Site Reports (DPRs)</CardTitle>
              <StatusBadge tone="warning">Mock Data</StatusBadge>
            </div>
            <CardDescription>
              Latest field updates, labour headcounts, and delay flags.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {MOCK_RECENT_DPRS.map((dpr) => (
              <div key={dpr.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {dpr.projectName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {dpr.reportDate} · By {dpr.engineerName}
                    </p>
                  </div>
                  <StatusBadge tone={dprStatusTone(dpr.status)}>
                    {dpr.status}
                  </StatusBadge>
                </div>

                <p className="text-sm text-slate-700">{dpr.summary}</p>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {dpr.labourCount} workers
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    {dpr.photoCount} site photos
                  </span>
                  {dpr.delayNote && (
                    <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                      <FileWarning className="h-3.5 w-3.5" aria-hidden="true" />
                      {dpr.delayNote}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Site Quick Inspect Dialog */}
      <Dialog
        open={Boolean(selectedSite)}
        onClose={() => setSelectedSite(null)}
        title={selectedSite ? `${selectedSite.code} — ${selectedSite.name}` : ""}
        description="Sample site snapshot (Mock Data — full Projects & WBS screen coming next)."
        footer={
          <Button variant="secondary" onClick={() => setSelectedSite(null)}>
            Close
          </Button>
        }
      >
        {selectedSite && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div>
                <p className="text-xs text-slate-500">City &amp; Template</p>
                <p className="font-medium text-slate-900">
                  {selectedSite.city} ({selectedSite.templateType})
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Project Manager</p>
                <p className="font-medium text-slate-900">
                  {selectedSite.projectManager}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Budget Baseline</p>
                <p className="font-medium text-slate-900">
                  {selectedSite.budgetFormatted}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Certified Spend</p>
                <p className="font-medium text-slate-900">
                  {selectedSite.spentFormatted} ({selectedSite.progressPct}% work)
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Dedicated WBS tasks, BOQ variance, inventory stock, and RA billing
              tabs will connect here once their respective APIs are built.
            </p>
          </div>
        )}
      </Dialog>

      {/* Approval Preview Dialog */}
      <Dialog
        open={Boolean(reviewingApproval)}
        onClose={() => setReviewingApproval(null)}
        title={
          reviewingApproval
            ? `Review ${reviewingApproval.refNumber} (${reviewingApproval.type})`
            : ""
        }
        description="Local UI preview only — decisions update mock state in browser memory."
        footer={
          reviewingApproval ? (
            <>
              <Button
                variant="outline"
                onClick={() =>
                  handleApprovalDecision(reviewingApproval.id, "Preview Held")
                }
              >
                Hold / Request Clarification
              </Button>
              <Button
                variant="primary"
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                onClick={() =>
                  handleApprovalDecision(
                    reviewingApproval.id,
                    "Preview Approved"
                  )
                }
              >
                Approve (Mock Preview)
              </Button>
            </>
          ) : null
        }
      >
        {reviewingApproval && (
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
              <p className="font-semibold text-slate-900">
                {reviewingApproval.partyName}
              </p>
              <p className="text-xs text-slate-600">
                Project: {reviewingApproval.projectName}
              </p>
              <p className="text-xs text-slate-600">
                Requested by: {reviewingApproval.requestedBy} (
                {reviewingApproval.submittedAgo})
              </p>
              <div className="pt-1 flex items-center justify-between border-t border-slate-200">
                <span className="text-xs text-slate-500">
                  {reviewingApproval.taxNote}
                </span>
                <span className="text-base font-bold text-slate-900">
                  {reviewingApproval.amountFormatted}
                </span>
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

