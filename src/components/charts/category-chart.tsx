"use client";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { ChartTooltip, axisProps } from "./chart-tooltip";

export function CategoryChart({ data, height = 220, precision = 1 }: { data: { group: string; percent: number; courses: number }[]; height?: number; precision?: number }) {
  const min = Math.max(0, Math.floor((Math.min(...data.map((d) => d.percent), 100) - 5) / 10) * 10);
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 8 }} barCategoryGap="30%">
          <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
          <XAxis type="number" {...axisProps} domain={[min, (max: number) => Math.max(100, Math.ceil(max))]} tickFormatter={(v) => `${v}%`} />
          <YAxis type="category" dataKey="group" {...axisProps} width={92} />
          <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltip format={(v) => `${v.toFixed(precision)}%`} />} />
          <Bar dataKey="percent" name="Average" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} isAnimationActive={false} label={{ position: "right", fill: "hsl(var(--muted-foreground))", fontSize: 11, formatter: (v: number) => `${v.toFixed(precision)}%` }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
