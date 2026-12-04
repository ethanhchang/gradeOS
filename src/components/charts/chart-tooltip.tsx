"use client";

/** Shared Recharts tooltip: text uses text tokens; a swatch carries identity. */
export function ChartTooltip({ active, payload, label, format, labelFormat }: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; payload?: Record<string, unknown> }[];
  label?: string | number;
  format?: (v: number) => string;
  labelFormat?: (l: string | number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border bg-popover px-2.5 py-2 text-xs shadow-lg">
      {label != null && <div className="mb-1 font-medium">{labelFormat ? labelFormat(label) : label}</div>}
      <div className="space-y-0.5">
        {payload
          .filter((p) => p.value != null)
          .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
          .map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="size-2 rounded-sm" style={{ background: p.color }} aria-hidden />
              <span className="flex-1 text-muted-foreground">{p.name}</span>
              <span className="tabular text-foreground">{format && p.value != null ? format(p.value) : p.value}</span>
            </div>
          ))}
      </div>
    </div>
  );
}

export const axisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fill: "hsl(var(--muted-foreground))", fontSize: 11 },
} as const;
