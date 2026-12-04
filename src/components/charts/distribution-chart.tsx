"use client";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { useIsDark } from "@/hooks/use-is-dark";
import { familyColor, type Family } from "@/lib/grade-colors";
import { ChartTooltip, axisProps } from "./chart-tooltip";

export function DistributionChart({ letters, height = 200 }: { letters: (string | null)[]; height?: number }) {
  const dark = useIsDark();
  const fams: Family[] = ["A", "B", "C", "D", "F"];
  const data = fams.map((f) => ({ letter: f, count: letters.filter((l) => l?.startsWith(f)).length }));
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 16, right: 4, bottom: 0, left: -24 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="letter" {...axisProps} tick={{ ...axisProps.tick, fontSize: 12, fontWeight: 600 }} />
          <YAxis {...axisProps} allowDecimals={false} />
          <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltip format={(v) => `${v} class${v === 1 ? "" : "es"}`} labelFormat={(l) => `${l} range`} />} />
          <Bar dataKey="count" name="Classes" radius={[4, 4, 0, 0]} isAnimationActive={false} label={{ position: "top", fill: "hsl(var(--muted-foreground))", fontSize: 11 }}>
            {data.map((d) => (
              <Cell key={d.letter} fill={familyColor(d.letter as Family, dark)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
