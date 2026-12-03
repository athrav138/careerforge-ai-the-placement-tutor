"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpenCheck,
  BriefcaseBusiness,
  Calculator,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Map,
  Menu,
  Mic,
  Settings,
  Sparkles,
  Target,
  UserRound,
  X,
  Bot,
} from "lucide-react";
import BrandLogo from "@/components/brand-logo";

const groups = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/dashboard/placement-preparation", label: "Preparation center", icon: BookOpenCheck },
    ],
  },
  {
    label: "Build your profile",
    items: [
      { href: "/dashboard/career", label: "Career fit", icon: Target },
      { href: "/dashboard/skills", label: "Skill gaps", icon: BarChart3 },
      { href: "/dashboard/roadmap", label: "Learning roadmap", icon: Map },
      { href: "/dashboard/projects", label: "Projects", icon: FolderKanban },
      { href: "/dashboard/portfolio", label: "Career portfolio", icon: Award },
    ],
  },
  {
    label: "Practice",
    items: [
      { href: "/dashboard/resume", label: "Resume review", icon: FileText },
      { href: "/dashboard/aptitude", label: "Aptitude practice", icon: Calculator },
      { href: "/dashboard/interview", label: "Mock interviews", icon: Mic },
    ],
  },
  {
    label: "Grow your career",
    items: [
      { href: "/dashboard/analytics", label: "Readiness analytics", icon: Activity },
      { href: "/dashboard/mentor", label: "AI mentor", icon: Bot },
      { href: "/dashboard/profile-optimization", label: "Profile optimizer", icon: Sparkles },
      { href: "/dashboard/github", label: "GitHub insights", icon: FolderKanban },
      { href: "/dashboard/linkedin", label: "LinkedIn profile", icon: BriefcaseBusiness },
    ],
  },
  {
    label: "Opportunities",
    items: [
      { href: "/dashboard/jobs", label: "Job matching", icon: BriefcaseBusiness },
      { href: "/dashboard/placement-tracking", label: "Applications", icon: Target },
      { href: "/dashboard/action-center", label: "Action center", icon: Activity },
      { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
    ],
  },
];

const accountLinks = [
  { href: "/dashboard/profile", label: "Student profile", icon: UserRound },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;

    const navElement = mobileNavRef.current;
    const toggleElement = mobileToggleRef.current;
    const focusable = () => Array.from(navElement?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? []);
    focusable()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      toggleElement?.focus();
    };
  }, [mobileOpen]);

  const isActive = (href: string) =>
    pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));

  const linkClass = (href: string, collapsed = false) =>
    `group flex min-h-10 items-center rounded-xl border py-2 text-[0.82rem] font-medium transition-colors duration-150 ${collapsed ? "justify-center px-0" : "gap-3 px-3"} ${
      isActive(href)
        ? "border-blue-400/25 bg-blue-400/10 text-blue-100"
        : "border-transparent text-slate-400 hover:border-white/10 hover:bg-white/[0.045] hover:text-slate-100"
    }`;

  const renderLinks = (closeAfterNavigate = false, collapsed = false) => (
    <>
      <div className="space-y-5">
        {groups.map((group) => (
          <div key={group.label}>
            <h2 className={collapsed ? "sr-only" : "mb-1.5 px-3 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-slate-500"}>
              {group.label}
            </h2>
            <div className="space-y-0.5">
              {group.items.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={isActive(href) ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  onClick={closeAfterNavigate ? () => setMobileOpen(false) : undefined}
                  className={linkClass(href, collapsed)}
                >
                  <Icon size={16} aria-hidden="true" className={isActive(href) ? "text-[#79d8e3]" : "text-slate-500 group-hover:text-slate-300"} />
                  <span className={collapsed ? "sr-only" : undefined}>{label}</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className={`mt-6 border-t border-white/10 pt-4 ${collapsed ? "px-0" : ""}`}>
        <h2 className={collapsed ? "sr-only" : "mb-1.5 px-3 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-slate-500"}>Account</h2>
        <div className="space-y-0.5">
          {accountLinks.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              title={collapsed ? label : undefined}
              onClick={closeAfterNavigate ? () => setMobileOpen(false) : undefined}
              className={linkClass(href, collapsed)}
            >
              <Icon size={16} aria-hidden="true" className={isActive(href) ? "text-[#79d8e3]" : "text-slate-500 group-hover:text-slate-300"} />
              <span className={collapsed ? "sr-only" : undefined}>{label}</span>
            </Link>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-40 flex h-[4.5rem] items-center justify-between border-b border-white/10 bg-[#0b1524]/95 px-4 backdrop-blur-xl md:hidden">
        <Link href="/dashboard" aria-label="CareerForge AI dashboard" className="flex h-9 w-40 items-center">
          <BrandLogo className="h-9 w-full" />
        </Link>
        <button
          ref={mobileToggleRef}
          type="button"
          aria-label={mobileOpen ? "Close dashboard navigation" : "Open dashboard navigation"}
          aria-expanded={mobileOpen}
          aria-controls="dashboard-mobile-navigation"
          onClick={() => setMobileOpen((open) => !open)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/[0.08]"
        >
          {mobileOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>

      <aside className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-white/10 bg-[#0a1422] transition-[width] duration-200 md:flex ${desktopCollapsed ? "w-20" : "w-[14rem]"}`}>
        <div className={`flex h-[4.75rem] shrink-0 items-center border-b border-white/10 ${desktopCollapsed ? "justify-center gap-1 px-1" : "justify-between gap-1 px-3"}`}>
          <Link href="/dashboard" aria-label="CareerForge AI dashboard" title={desktopCollapsed ? "CareerForge AI dashboard" : undefined} className={`flex min-w-0 items-center ${desktopCollapsed ? "h-9 w-9 shrink-0 justify-center" : "h-9 flex-1"}`}>
            <BrandLogo className={desktopCollapsed ? "h-8 w-8" : "h-9 w-40"} markOnly={desktopCollapsed} />
          </Link>
          <button
            type="button"
            aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!desktopCollapsed}
            aria-controls="dashboard-sidebar-navigation"
            title={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setDesktopCollapsed((collapsed) => !collapsed)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            {desktopCollapsed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronLeft size={16} aria-hidden="true" />}
          </button>
        </div>
        <nav id="dashboard-sidebar-navigation" aria-label="Student dashboard" className={`flex-1 overflow-y-auto py-5 ${desktopCollapsed ? "px-2" : "px-3"}`}>
          {renderLinks(false, desktopCollapsed)}
        </nav>
        <div title={desktopCollapsed ? "Your preparation workspace" : undefined} className={`flex min-h-12 shrink-0 items-center border-t border-white/10 py-3 text-[0.68rem] text-slate-500 ${desktopCollapsed ? "justify-center px-2" : "px-5"}`}>
          <span className={desktopCollapsed ? "h-1.5 w-1.5 rounded-full bg-emerald-400" : "flex items-center gap-2"}>
            {!desktopCollapsed && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
            {!desktopCollapsed && "Your preparation workspace"}
          </span>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="presentation">
          <button
            type="button"
            aria-label="Close dashboard navigation"
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            ref={mobileNavRef}
            role="dialog"
            aria-modal="true"
            aria-label="Student dashboard navigation"
            className="relative flex h-full w-[min(72vw,16rem)] flex-col border-r border-white/10 bg-[#0b1524] shadow-2xl"
          >
            <div className="flex h-[4.5rem] items-center justify-between border-b border-white/10 px-4">
              <Link href="/dashboard" aria-label="CareerForge AI dashboard" onClick={() => setMobileOpen(false)} className="flex h-9 w-36 items-center">
                <BrandLogo className="h-9 w-full" />
              </Link>
              <button type="button" aria-label="Close dashboard navigation" onClick={() => setMobileOpen(false)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5">
                <X size={18} />
              </button>
            </div>
            <nav aria-label="Student dashboard" className="flex-1 overflow-y-auto px-3 py-5" id="dashboard-mobile-navigation">
              {renderLinks(true)}
            </nav>
          </aside>
        </div>
      )}
    </>
  );
}
