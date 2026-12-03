import { useId } from "react";

export default function BrandLogo({ className = "", markOnly = false }: { className?: string; markOnly?: boolean }) {
  const gradientId = `careerforge-mark-${useId().replace(/:/g, "")}`;
  return (
    <span
      role="img"
      aria-label="CareerForge AI — The Placement Tutor"
      className={`inline-flex min-w-0 items-center gap-2.5 ${className}`}
    >
      <svg
        viewBox="0 0 52 52"
        aria-hidden="true"
        className={`h-full w-auto shrink-0 ${markOnly ? "" : "max-w-[38%]"}`}
        fill="none"
      >
        <defs>
          <linearGradient id={gradientId} x1="7" y1="42" x2="43" y2="9" gradientUnits="userSpaceOnUse">
            <stop stopColor="#2563EB" />
            <stop offset="1" stopColor="#4DD4DF" />
          </linearGradient>
        </defs>
        <path d="M40.4 13.3A19 19 0 1 0 40.4 38.7" stroke={`url(#${gradientId})`} strokeWidth="5.5" strokeLinecap="round" />
        <path d="M25.8 35V17.5h12.5M31.4 23.1l6.9-6.9 6.1 6.1" stroke="#F5F8FC" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="14.7" cy="17" r="2.3" fill="#4DD4DF" />
        <circle cx="14.7" cy="35" r="2.3" fill="#60A5FA" />
      </svg>
      {!markOnly && (
        <span className="flex min-w-0 flex-col justify-center leading-none">
          <span className="whitespace-nowrap text-[0.68rem] font-bold tracking-[-0.035em] text-slate-50 sm:text-[0.76rem]">
            CareerForge <span className="text-[#60a5fa]">AI</span>
          </span>
          <span className="mt-1 whitespace-nowrap text-[0.43rem] font-semibold uppercase tracking-[0.14em] text-slate-400 sm:text-[0.48rem]">
            The Placement Tutor
          </span>
        </span>
      )}
    </span>
  );
}
