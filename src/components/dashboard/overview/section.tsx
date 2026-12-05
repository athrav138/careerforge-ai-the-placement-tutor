"use client";

import Link from "next/link";
import { ArrowRight, AlertTriangle, Inbox } from "lucide-react";
import Panel from "@/components/ui/panel";
import type { OverviewSection, OverviewSectionStatus } from "@/lib/dashboard-overview-types";

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#79d8e3]">{children}</div>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-2 text-xl font-bold tracking-tight text-white">{children}</h2>;
}

export function EmptyState({ title, body, href, action }: { title: string; body: string; href?: string; action?: string }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
        <Inbox size={16} className="text-[#79d8e3]" aria-hidden="true" />
        {title}
      </div>
      <p className="text-sm leading-6 text-slate-400">{body}</p>
      {href && action && (
        <Link href={href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
          {action}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-5" role="alert">
      <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
        <AlertTriangle size={16} aria-hidden="true" />
        This section could not be loaded.
      </div>
      <p className="text-sm text-slate-400">The rest of your dashboard is unaffected. Try again to reload this section.</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/5"
        >
          Retry
        </button>
      )}
    </div>
  );
}

type OverviewSectionProps<T> = {
  section: OverviewSection<T>;
  label: string;
  title: string;
  emptyTitle: string;
  emptyBody: string;
  emptyHref?: string;
  emptyAction?: string;
  onRetry?: () => void;
  children: (data: T) => React.ReactNode;
  className?: string;
};

/** Renders a dashboard panel that handles ready / empty / error states uniformly. */
export default function OverviewSectionPanel<T>({
  section,
  label,
  title,
  emptyTitle,
  emptyBody,
  emptyHref,
  emptyAction,
  onRetry,
  children,
  className = "",
}: OverviewSectionProps<T>) {
  const status: OverviewSectionStatus = section.status;
  return (
    <Panel className={`rounded-2xl p-5 ${className}`}>
      <div className="mb-5">
        <SectionLabel>{label}</SectionLabel>
        <SectionTitle>{title}</SectionTitle>
      </div>
      {status === "error" ? (
        <ErrorState onRetry={onRetry} />
      ) : status === "empty" || !section.data ? (
        <EmptyState title={emptyTitle} body={emptyBody} href={emptyHref} action={emptyAction} />
      ) : (
        children(section.data)
      )}
    </Panel>
  );
}
