import type { LucideIcon } from "lucide-react";
import Panel from "@/components/ui/panel";

type StatCardProps = {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  accent?: "cyan" | "forge" | "success" | "warning";
};

const accentStyles = {
  cyan: "bg-cyan-300/10 text-cyan-100 border-cyan-200/15",
  forge: "bg-blue-400/10 text-blue-100 border-blue-200/15",
  success: "bg-emerald-400/10 text-emerald-100 border-emerald-200/15",
  warning: "bg-amber-300/10 text-amber-100 border-amber-200/15",
};

export default function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  accent = "cyan",
}: StatCardProps) {
  return (
    <Panel className="h-full rounded-2xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 motion-reduce:transform-none">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="text-xs font-semibold tracking-wide text-slate-400">{label}</div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${accentStyles[accent]}`}>
          <Icon size={18} aria-hidden="true" />
        </div>
      </div>
      <div className="text-3xl font-bold tracking-tight text-white">{value}</div>
      <div className="mt-2 text-sm leading-6 text-slate-400">{detail}</div>
    </Panel>
  );
}
