"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LayoutDashboard, Menu, X } from "lucide-react";
import Button from "@/components/ui/button";
import BrandLogo from "@/components/brand-logo";
import { getSession, UserSession } from "@/lib/auth";

const links = [
  { href: "/features", label: "Features" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/about", label: "About" },
  { href: "/research", label: "Research" },
];

export default function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<UserSession | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    getSession()
      .then((session) => {
        if (active && session) {
          setUser(session);
        }
      })
      .catch(() => {
        console.warn("Navigation session details are temporarily unavailable.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#08111f]/80 backdrop-blur-xl">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link href="/" aria-label="CareerForge AI home" className="flex items-center gap-2.5 group">
          <BrandLogo className="h-10 w-32 sm:h-12 sm:w-36" />
        </Link>
      <nav aria-label="Main navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname === l.href ? "page" : undefined}
              className={`rounded-md py-2 transition-colors hover:text-white ${pathname === l.href ? "text-white" : "text-slate-400"}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Link
                href="/dashboard"
                className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-[#4dd4df]/30 bg-[#4dd4df]/10 px-3.5 py-1.5 text-xs font-semibold text-[#4dd4df] hover:bg-[#4dd4df]/20 transition-all shadow-[0_0_12px_rgba(77,212,223,0.15)]"
              >
                <LayoutDashboard size={14} />
                <span>Go to Dashboard</span>
              </Link>
              <Link
                href="/dashboard"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#4dd4df]/40 bg-[#4dd4df]/15 text-xs font-mono font-bold text-[#4dd4df] shadow-[0_0_12px_rgba(77,212,223,0.25)] hover:border-[#4dd4df] transition-all"
                title={user.name || "Logged in"}
              >
                {initials || "ST"}
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden sm:block text-sm font-medium text-slate-300 hover:text-white transition-colors"
              >
                Login
              </Link>
              <Button href="/register" className="hidden sm:inline-flex !px-4 !py-2 text-sm">
                Get started
              </Button>
            </>
          )}
          <button
            ref={menuButtonRef}
            type="button"
            className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:text-white hover:bg-white/10"
            aria-label={open ? "Close navigation" : "Open navigation"}
            aria-expanded={open}
            aria-controls="site-mobile-navigation"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      {open ? (
        <nav id="site-mobile-navigation" aria-label="Main navigation" className="md:hidden border-t border-white/10 bg-[#101c2d]/95 backdrop-blur-2xl px-6 py-5 shadow-2xl">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 text-sm text-slate-300">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={pathname === l.href ? "page" : undefined}
                className="rounded-xl px-3 py-2.5 hover:bg-white/5 hover:text-[#4dd4df] transition-colors font-medium"
                onClick={() => setOpen(false)}
              >
                {l.label}
              </Link>
            ))}
            {user ? (
              <Link
                href="/dashboard"
                className="rounded-xl px-3 py-2.5 bg-[#4dd4df]/10 border border-[#4dd4df]/30 text-[#4dd4df] hover:bg-[#4dd4df]/20 transition-colors font-semibold flex items-center justify-between"
                onClick={() => setOpen(false)}
              >
                <span>Dashboard ({user.name})</span>
                <LayoutDashboard size={16} />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-3 py-2.5 hover:bg-white/5 hover:text-white transition-colors font-medium"
                  onClick={() => setOpen(false)}
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  className="rounded-xl px-3 py-2.5 bg-[#2563eb] text-white transition-colors font-semibold text-center"
                  onClick={() => setOpen(false)}
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
