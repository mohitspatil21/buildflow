"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  FolderKanban,
  HardHat,
  LayoutDashboard,
  Package,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

import { env } from "@/lib/env";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  implemented: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    implemented: true,
  },
  {
    label: "Projects & WBS",
    href: "/projects",
    icon: FolderKanban,
    implemented: false,
  },
  {
    label: "Daily Site Reports",
    href: "/dpr",
    icon: ClipboardCheck,
    implemented: false,
  },
  {
    label: "BOQ & Budgets",
    href: "/boq",
    icon: FileSpreadsheet,
    implemented: false,
  },
  {
    label: "Materials & POs",
    href: "/procurement",
    icon: Package,
    implemented: false,
  },
  {
    label: "Labour & RA Bills",
    href: "/labour",
    icon: Users,
    implemented: false,
  },
  {
    label: "Drawings & Docs",
    href: "/documents",
    icon: Building2,
    implemented: false,
  },
  {
    label: "Audit & Security",
    href: "/settings",
    icon: ShieldCheck,
    implemented: false,
  },
];

export interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();

  const navContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <Link
          href="/"
          className="flex items-center gap-2.5 focus-visible:outline-none"
          onClick={onCloseMobile}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600 text-white shadow-sm">
            <HardHat className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-white">
              {env.appName}
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Site &amp; Cost Ops
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.implemented && pathname === item.href;

          if (!item.implemented) {
            return (
              <div
                key={item.label}
                aria-disabled="true"
                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-slate-400/80 cursor-not-allowed"
                title="Scheduled in upcoming feature milestone"
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Soon
                </span>
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-amber-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="rounded-lg bg-slate-800/80 p-3 text-xs">
          <p className="font-semibold text-slate-200">Tenant Workspace</p>
          <p className="mt-0.5 text-slate-400">
            Authentication &amp; organization switching will attach here.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>

      {/* Mobile & tablet slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}

