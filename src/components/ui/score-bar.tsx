import { formatScore } from "@/lib/format-score";

export default function ScoreBar({
  label,
  value,
  accent = "#4dd4df",
}: {
  label: string;
  value: number | null;
  accent?: string;
}) {
  const available = value !== null && Number.isFinite(value);
  const safeValue = available ? Math.min(100, Math.max(0, value)) : 0;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-slate-300">{label}</span>
        <span className="shrink-0 font-semibold tabular-nums text-slate-100">{available ? `${formatScore(safeValue)}%` : "Not measured"}</span>
      </div>
      <div
        role={available ? "meter" : undefined}
        aria-label={available ? label : undefined}
        aria-valuemin={available ? 0 : undefined}
        aria-valuemax={available ? 100 : undefined}
        aria-valuenow={available ? safeValue : undefined}
        className="h-2.5 w-full overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{
            width: available ? `${safeValue}%` : "0%",
            background: accent,
            boxShadow: `0 0 10px ${accent}66`,
          }}
        />
      </div>
    </div>
  );
}
