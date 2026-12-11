"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatScore } from "@/lib/format-score";
import type { TrendPoint } from "@/lib/placement-analytics-logic";

export default function AnalyticsTrendChart({
  points,
  seriesLabel,
  unit = "%",
  heightClass = "h-44",
}: {
  points: TrendPoint[];
  seriesLabel: string;
  unit?: string;
  heightClass?: string;
}) {
  const data = points.map((point) => ({ label: point.label, value: point.value }));
  const summary = data.map((item) => `${item.label}: ${item.value}${unit}`).join("; ");
  return (
    <div className={`${heightClass} w-full`} role="img" aria-label={`${data.length} recorded ${seriesLabel} points. ${summary}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#263449" />
          <XAxis
            dataKey="label"
            tickFormatter={(value: string) => value.slice(5)}
            stroke="#94a3b8"
            minTickGap={28}
            fontSize={11}
          />
          <YAxis domain={[0, 100]} unit={unit} stroke="#94a3b8" width={44} fontSize={11} />
          <Tooltip
            labelFormatter={(value) => String(value)}
            formatter={(value) => [`${formatScore(Number(value))}${unit}`, seriesLabel]}
            contentStyle={{ background: "#101a2b", border: "1px solid #334155", borderRadius: 12 }}
          />
          <Line
            type="monotone"
            dataKey="value"
            name={seriesLabel}
            stroke="#00d9f5"
            strokeWidth={2}
            dot={{ r: 3, fill: "#00d9f5" }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
