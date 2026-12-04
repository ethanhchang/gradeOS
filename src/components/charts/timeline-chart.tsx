"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { seriesColor, MAX_SERIES } from "@/lib/chart-palette";
import { useIsDark } from "@/hooks/use-is-dark";
import { ChartTooltip, axisProps } from "./chart-tooltip";
import { fmtDate } from "@/lib/utils";

export interface Series {
  id: string;
  name: string;
  points: { date: string; value: number }[];
}

/** Multi-series line chart over time. >8 series are capped (never cycled colours). */
export function TimelineChart({ series, height = 260, precision = 2, target }: { series: Series[]; height?: number; precision?: number; target?: number }) {
  const dark = useIsDark();
  const shown = series.slice(0, MAX_SERIES);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const data = useMemo(() => {
    const dates = [...new Set(shown.flatMap((s) => s.points.map((p) => p.date.slice(0, 10))))].sort();
    return dates.map((d) => {
      const row: Record<string, number | string> = { date: d };
      for (const s of shown) {
        const pts = s.points.filter((p) => p.date.slice(0, 10) <= d);
        if (pts.length) row[s.id] = pts[pts.length - 1]!.value;
      }
      return row;
    });
  }, [shown]);
  const values = shown.flatMap((s) => s.points.map((p) => p.value));
  const lo = Math.max(0, Math.floor((Math.min(...values, target ?? 100) - 3) / 5) * 5);
  const hi = Math.min(120, Math.ceil((Math.max(...values, target ?? 0) + 2) / 5) * 5);
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1" role="group" aria-label="Legend: toggle series">
        {shown.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            aria-pressed={!hidden.has(s.id)}
          >
            <span className="h-0.5 w-3 rounded" style={{ background: seriesColor(i, dark) ?? undefined, opacity: hidden.has(s.id) ? 0.3 : 1 }} />
            <span className={hidden.has(s.id) ? "line-through opacity-60" : ""}>{s.name}</span>
          </button>
        ))}
        {series.length > MAX_SERIES && <span className="text-xs text-subtle">+{series.length - MAX_SERIES} more not shown</span>}
      </div>
      <div style={{ height }}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="0" />
            <XAxis dataKey="date" {...axisProps} tickFormatter={(d) => fmtDate(String(d))} minTickGap={24} />
            <YAxis {...axisProps} domain={[lo, hi]} tickFormatter={(v) => `${v}%`} />
            {target != null && <ReferenceLine y={target} stroke="hsl(var(--subtle))" strokeDasharray="4 4" label={{ value: `Target ${target}%`, position: "insideTopRight", fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />}
            <Tooltip cursor={{ stroke: "hsl(var(--subtle))", strokeWidth: 1 }} content={<ChartTooltip format={(v) => `${v.toFixed(precision)}%`} labelFormat={(l) => fmtDate(String(l), { month: "short", day: "numeric", year: "numeric" })} />} />
            {shown.map((s, i) =>
              hidden.has(s.id) ? null : (
                <Line key={s.id} type="monotone" dataKey={s.id} name={s.name} stroke={seriesColor(i, dark) ?? undefined} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--card))" }} connectNulls isAnimationActive={false} />
              ),
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
