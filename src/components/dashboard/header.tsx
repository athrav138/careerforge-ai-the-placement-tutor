"use client";

import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { clearSession, getSession } from "@/lib/auth";
import { useRouter } from "next/navigation";
import NotificationsDropdown from "./notifications";

export default function DashboardHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const router = useRouter();
  const [userName, setUserName] = useState("ST");

  useEffect(() => {
    // Only fetch user info for display — do NOT redirect here.
    // Redirection is ProtectedRoute's responsibility.
    let active = true;

    getSession()
      .then((session) => {
        if (!active || !session) return;
        const initials = session.name
          .split(" ")
          .map((part) => part[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
        setUserName(initials || "ST");
      })
      .catch(() => {
        console.warn("Dashboard header session details are temporarily unavailable.");
      });

    return () => {
      active = false;
    };
  }, []); // empty deps — only run on mount

  const handleLogout = async () => {
    await clearSession();
    router.replace("/");
    router.refresh();
  };

  return (
    <header className="mb-7 flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="mb-2 text-[0.68rem] font-semibold uppercase tracking-[0.15em] text-[#79d8e3]">CareerForge workspace</p>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400 sm:text-[0.94rem]">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <NotificationsDropdown />
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Log out of CareerForge AI"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
        >
          <LogOut size={15} aria-hidden="true" />
          <span className="hidden sm:inline">Log out</span>
        </button>
          <div role="img" aria-label={`Account profile, initials ${userName}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-blue-300/25 bg-blue-300/10 text-xs font-bold text-blue-100">
          {userName}
        </div>
      </div>
    </header>
  );
}
