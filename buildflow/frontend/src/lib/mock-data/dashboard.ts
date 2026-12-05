/**
 * Realistic sample data for the BuildFlow Executive Dashboard (Indian SMB Contractor).
 * IMPORTANT: Strictly mock data for UI preview until real backend APIs are connected.
 */

export const DASHBOARD_IS_MOCK_DATA = true;

export interface DashboardMetric {
  id: string;
  label: string;
  value: string;
  subtext: string;
  trendLabel: string;
  trendTone: "success" | "warning" | "info" | "neutral";
}

export interface ActiveSiteRow {
  id: string;
  code: string;
  name: string;
  city: string;
  templateType: "Residential" | "Commercial" | "Interior" | "Infra";
  projectManager: string;
  progressPct: number;
  budgetFormatted: string;
  spentFormatted: string;
  dprTodayStatus: "Approved" | "Submitted" | "Pending";
}

export interface PendingApprovalItem {
  id: string;
  refNumber: string;
  type: "Purchase Order" | "RA Bill" | "Material Indent" | "Petty Cash";
  projectName: string;
  partyName: string;
  amountFormatted: string;
  taxNote: string;
  requestedBy: string;
  submittedAgo: string;
  status: "Pending" | "Preview Approved" | "Preview Held";
}

export interface RecentDprItem {
  id: string;
  projectName: string;
  reportDate: string;
  engineerName: string;
  labourCount: number;
  photoCount: number;
  summary: string;
  delayNote: string | null;
  status: "Approved" | "Submitted" | "Revision Requested";
}

export const MOCK_DASHBOARD_METRICS: DashboardMetric[] = [
  {
    id: "active-sites",
    label: "Active Sites",
    value: "6",
    subtext: "4 Building · 1 Fit-Out · 1 Infra",
    trendLabel: "2 nearing handover",
    trendTone: "info",
  },
  {
    id: "todays-dprs",
    label: "Today's DPRs",
    value: "5 / 6",
    subtext: "3 Approved · 2 Submitted · 1 Pending",
    trendLabel: "83% site compliance",
    trendTone: "success",
  },
  {
    id: "pending-approvals",
    label: "Pending Approvals",
    value: "8",
    subtext: "3 Indents · 2 POs · 2 RA Bills · 1 Petty Cash",
    trendLabel: "₹7.42 L awaiting sign-off",
    trendTone: "warning",
  },
  {
    id: "mtd-spend",
    label: "Certified Spend (MTD)",
    value: "₹48.65 L",
    subtext: "Against ₹75.80 L monthly budget",
    trendLabel: "64.2% utilized",
    trendTone: "neutral",
  },
];

export const MOCK_ACTIVE_SITES: ActiveSiteRow[] = [
  {
    id: "site-1",
    code: "PRJ-PUN-01",
    name: "Greenview Residency — Tower B",
    city: "Pune, MH",
    templateType: "Residential",
    projectManager: "Rajesh Kulkarni",
    progressPct: 68,
    budgetFormatted: "₹4.80 Cr",
    spentFormatted: "₹3.18 Cr",
    dprTodayStatus: "Approved",
  },
  {
    id: "site-2",
    code: "PRJ-BLR-04",
    name: "Orion Tech Park — Floor 5 Fit-Out",
    city: "Bengaluru, KA",
    templateType: "Interior",
    projectManager: "Ananya Deshmukh",
    progressPct: 84,
    budgetFormatted: "₹1.65 Cr",
    spentFormatted: "₹1.36 Cr",
    dprTodayStatus: "Approved",
  },
  {
    id: "site-3",
    code: "PRJ-HYD-02",
    name: "Kaveri Commercial Annex",
    city: "Hyderabad, TS",
    templateType: "Commercial",
    projectManager: "Vikram Reddy",
    progressPct: 42,
    budgetFormatted: "₹6.20 Cr",
    spentFormatted: "₹2.54 Cr",
    dprTodayStatus: "Submitted",
  },
  {
    id: "site-4",
    code: "PRJ-GGN-07",
    name: "Sector 45 Turnkey Villa",
    city: "Gurugram, HR",
    templateType: "Residential",
    projectManager: "Sandeep Verma",
    progressPct: 31,
    budgetFormatted: "₹2.10 Cr",
    spentFormatted: "₹64.50 L",
    dprTodayStatus: "Pending",
  },
  {
    id: "site-5",
    code: "PRJ-AHM-03",
    name: "Sanand Industrial Drain & Road",
    city: "Ahmedabad, GJ",
    templateType: "Infra",
    projectManager: "Harshad Patel",
    progressPct: 55,
    budgetFormatted: "₹3.40 Cr",
    spentFormatted: "₹1.89 Cr",
    dprTodayStatus: "Submitted",
  },
];

export const MOCK_PENDING_APPROVALS: PendingApprovalItem[] = [
  {
    id: "apr-1",
    refNumber: "PO-2026-0142",
    type: "Purchase Order",
    projectName: "Greenview Residency — Tower B",
    partyName: "Mahalaxmi Cement Agencies",
    amountFormatted: "₹1,84,500",
    taxNote: "Incl. 28% GST (CGST + SGST)",
    requestedBy: "Kiran Jadhav (Store)",
    submittedAgo: "35m ago",
    status: "Pending",
  },
  {
    id: "apr-2",
    refNumber: "RA-03 / WO-08",
    type: "RA Bill",
    projectName: "Kaveri Commercial Annex",
    partyName: "Shree Balaji Masonry Works",
    amountFormatted: "₹4,12,800",
    taxNote: "Net after 5% Retention & 1% TDS",
    requestedBy: "Vikram Reddy (PM)",
    submittedAgo: "2h ago",
    status: "Pending",
  },
  {
    id: "apr-3",
    refNumber: "IND-2026-089",
    type: "Material Indent",
    projectName: "Sector 45 Turnkey Villa",
    partyName: "6.5 MT TMT Fe550D (12mm & 16mm)",
    amountFormatted: "Est. ₹3,95,000",
    taxNote: "Required by 08 Dec",
    requestedBy: "Amit Chauhan (Site Eng.)",
    submittedAgo: "4h ago",
    status: "Pending",
  },
  {
    id: "apr-4",
    refNumber: "PC-019",
    type: "Petty Cash",
    projectName: "Orion Tech Park — Floor 5",
    partyName: "Site Consumables & Debris Shifting",
    amountFormatted: "₹8,450",
    taxNote: "3 receipt photos attached",
    requestedBy: "Prakash Nair (Site Eng.)",
    submittedAgo: "Yesterday",
    status: "Pending",
  },
];

export const MOCK_RECENT_DPRS: RecentDprItem[] = [
  {
    id: "dpr-1",
    projectName: "Greenview Residency — Tower B",
    reportDate: "05 Dec 2026",
    engineerName: "Nikhil Pawar",
    labourCount: 46,
    photoCount: 6,
    summary: "4th floor slab shuttering 85% complete; electrical conduit laying in Wing B.",
    delayNote: null,
    status: "Approved",
  },
  {
    id: "dpr-2",
    projectName: "Kaveri Commercial Annex",
    reportDate: "05 Dec 2026",
    engineerName: "Mahesh Babu K.",
    labourCount: 38,
    photoCount: 4,
    summary: "Basement retaining wall waterproofing coat 2 applied; curing in progress.",
    delayNote: "1.5h delay due to RMC transit mixer arrival",
    status: "Submitted",
  },
  {
    id: "dpr-3",
    projectName: "Sanand Industrial Drain & Road",
    reportDate: "05 Dec 2026",
    engineerName: "Chirag Solanki",
    labourCount: 29,
    photoCount: 5,
    summary: "120 Rmt storm-water PCC bed poured; compaction test passed.",
    delayNote: null,
    status: "Submitted",
  },
  {
    id: "dpr-4",
    projectName: "Orion Tech Park — Floor 5 Fit-Out",
    reportDate: "04 Dec 2026",
    engineerName: "Prakash Nair",
    labourCount: 22,
    photoCount: 3,
    summary: "Gypsum false ceiling framing in Conference Zone; HVAC duct pressure check.",
    delayNote: "Clarify revised AHU diffuser offset with MEP drawing v3",
    status: "Revision Requested",
  },
];

