"use client";

import Link from "next/link";
import { House } from "lucide-react";

export default function DashboardHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="mb-5 flex flex-col gap-4 border-b border-white/10 pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-5">
      <div className="min-w-0">
        <p className="mb-1 text-[0.68rem] font-semibold uppercase tracking-[0.15em] text-[#79d8e3]">CareerForge workspace</p>
        <h1 className="text-xl font-bold leading-tight tracking-tight text-white sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-3xl text-sm leading-5 text-slate-400 sm:text-[0.94rem]">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 transition-colors hover:border-[#79d8e3]/50 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#79d8e3]"
        >
          <House size={16} aria-hidden="true" />
          <span>Landing page</span>
        </Link>
      </div>
    </header>
  );
}
