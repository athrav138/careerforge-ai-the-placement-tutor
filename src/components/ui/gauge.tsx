import { useId } from "react";

export default function Gauge({ value }: { value: number | null }) {
  const chartId = `readiness-gauge-${useId().replace(/:/g, "")}`;
  const available = value !== null && Number.isFinite(value);
  const safeValue = available ? Math.min(100, Math.max(0, value)) : 0;
  const cx = 160;
  const cy = 200;
  const r = 120;
  const pct = safeValue / 100;
  const endAngle = 180 - pct * 180;
  const rad = (endAngle * Math.PI) / 180;
  const ex = cx + r * Math.cos(rad);
  const ey = cy - r * Math.sin(rad);

  return (
    <svg role="img" aria-label={available ? `Placement readiness: ${safeValue} out of 100` : "Placement readiness has not been measured"} viewBox="0 0 320 260" className="mx-auto w-full max-w-sm">
      <defs>
        <linearGradient id={`${chartId}-gradient`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="50%" stopColor="#4dd4df" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <filter id={`${chartId}-glow`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#4dd4df" floodOpacity="0.4" />
        </filter>
      </defs>
      {available && <>
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke="rgba(255, 255, 255, 0.08)"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${ex} ${ey}`}
        fill="none"
        stroke={`url(#${chartId}-gradient)`}
        strokeWidth="14"
        strokeLinecap="round"
        filter={`url(#${chartId}-glow)`}
      />
      </>}
      {available && <><line x1={cx} y1={cy} x2={ex} y2={ey} stroke="#4dd4df" strokeWidth="2.5" opacity="0.9" />
      <circle cx={cx} cy={cy} r="6" fill="#4dd4df" />
      <circle cx={cx} cy={cy} r="2" fill="#08111f" /></>}
      <text
        x={cx}
        y={cy - 34}
        textAnchor="middle"
        fill="#ffffff"
        fontSize="44"
        fontWeight="800"
        fontFamily="ui-monospace, monospace"
      >
        {available ? safeValue : "—"}
      </text>
      <text
        x={cx}
        y={cy - 8}
        textAnchor="middle"
        fill="#4dd4df"
        fontSize="11"
        letterSpacing="2"
        fontWeight="600"
        fontFamily="ui-monospace, monospace"
      >
        {available ? "PLACEMENT READY" : "NOT MEASURED"}
      </text>
      <text
        x={cx - r}
        y={cy + 24}
        textAnchor="middle"
        fill="#b2bfd0"
        fontSize="10"
        fontFamily="ui-monospace, monospace"
      >
        0
      </text>
      <text
        x={cx + r}
        y={cy + 24}
        textAnchor="middle"
        fill="#b2bfd0"
        fontSize="10"
        fontFamily="ui-monospace, monospace"
      >
        100
      </text>
    </svg>
  );
}
