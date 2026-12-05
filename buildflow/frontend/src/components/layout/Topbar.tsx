"use client";

import { Bell, Menu } from "lucide-react";

import { StatusBadge } from "@/components/ui/StatusBadge";
import { env } from "@/lib/env";

export interface TopbarProps {
  onOpenMobileMenu: () => void;
}

export function Topbar({ onOpenMobileMenu }: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-slate-900 sm:text-lg">
              Dashboard
            </h1>
            <StatusBadge tone="warning" className="hidden sm:inline-flex">
              Mock Data Preview
            </StatusBadge>
          </div>
          <p className="hidden text-xs text-slate-500 sm:block">
            Construction Project Management &amp; Site Operations (INR)
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <span
          className="hidden rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-600 md:inline-block"
          title="Configured backend API base URL"
        >
          API: {env.apiBaseUrl}
        </span>

        <button
          type="button"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          aria-label="Notifications (coming soon)"
          title="Notifications module pending"
        >
          <Bell className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
            BF
          </div>
          <span className="hidden text-xs font-medium text-slate-700 sm:inline">
            Setup Mode
          </span>
        </div>
      </div>
    </header>
  );
}

