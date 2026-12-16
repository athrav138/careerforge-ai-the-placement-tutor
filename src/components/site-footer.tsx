import Link from "next/link";
import BrandLogo from "@/components/brand-logo";
import PwaInstallButton from "@/components/pwa-install-button";

const cols = [
  {
    title: "Platform",
    links: [
      { href: "/dashboard/career", label: "Career Recommendation" },
      { href: "/dashboard/skills", label: "Skill Gap Analysis" },
      { href: "/dashboard/resume", label: "Resume Analyzer" },
      { href: "/dashboard/aptitude", label: "Aptitude Practice" },
      { href: "/dashboard/interview", label: "Interview Preparation" },
      { href: "/dashboard/roadmap", label: "Roadmap" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/dashboard/roadmap", label: "Learning Roadmap" },
      { href: "/dashboard/projects", label: "Projects" },
      { href: "/dashboard/career", label: "Career Guidance" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Login" },
      { href: "/register", label: "Register" },
      { href: "/dashboard", label: "Dashboard" },
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#08111f] py-16 text-slate-300">
      <div className="max-w-6xl mx-auto px-6">
        <div className="grid sm:grid-cols-4 gap-10 mb-12">
          <div>
            <BrandLogo className="h-12 w-36" />
            <p className="text-sm text-slate-400 mt-4 leading-relaxed max-w-[260px]">
              The intelligent placement tutor for personalized career guidance, preparation planning, and placement-readiness tracking.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#79d8e3]" aria-hidden="true" />
              <span>Your career preparation, in one place</span>
            </div>
            <PwaInstallButton className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#4dd4df]/25 bg-[#4dd4df]/10 px-3 text-xs font-semibold text-[#79d8e3] transition-colors hover:bg-[#4dd4df]/15" />
          </div>
          {cols.map((c) => (
            <div key={c.title}>
              <div className="mb-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#79d8e3]">
                {c.title.toUpperCase()}
              </div>
              <ul className="space-y-2.5">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="text-sm text-slate-400 hover:text-white transition-colors"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-slate-400 sm:flex-row">
          <span>&copy; {new Date().getFullYear()} CareerForge AI. All rights reserved.</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/privacy-policy" className="transition-colors hover:text-white">
              Privacy Policy
            </Link>
            <Link href="/contact" className="transition-colors hover:text-white">
              Contact
            </Link>
            <span>The Placement Tutor</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
