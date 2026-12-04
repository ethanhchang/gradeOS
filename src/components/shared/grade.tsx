"use client";
import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { cn, fmtPct } from "@/lib/utils";
import { gradeClasses } from "@/lib/grade-colors";

export function GradeBadge({ letter, className, size = "md" }: { letter: string | null | undefined; className?: string; size?: "sm" | "md" | "lg" }) {
  const g = gradeClasses(letter);
  const sizes = { sm: "h-5 min-w-[1.5rem] text-2xs px-1", md: "h-6 min-w-[2rem] text-xs px-1.5", lg: "h-8 min-w-[2.75rem] text-sm px-2" };
  return (
    <span
      className={cn("inline-flex items-center justify-center rounded-md font-semibold tabular ring-1 ring-inset", g.soft, g.text, g.ring, sizes[size], className)}
      aria-label={letter ? `Letter grade ${letter.replace("+", " plus").replace("-", " minus")}` : "No grade"}
    >
      {letter ?? "—"}
    </span>
  );
}

/** Number that animates between values; respects reduced motion. */
export function AnimatedNumber({ value, precision = 2, suffix = "", className }: { value: number | null | undefined; precision?: number; suffix?: string; className?: string }) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(value ?? 0);
  const prev = useRef(value ?? 0);
  useEffect(() => {
    if (value == null) return;
    if (reduce) {
      setDisplay(value);
      prev.current = value;
      return;
    }
    const ctrl = animate(prev.current, value, { duration: 0.35, ease: [0.2, 0.8, 0.2, 1], onUpdate: setDisplay });
    prev.current = value;
    return () => ctrl.stop();
  }, [value, reduce]);
  if (value == null || !Number.isFinite(value)) return <span className={className}>—</span>;
  return (
    <span className={cn("tabular", className)} aria-label={`${value.toFixed(precision)}${suffix}`}>
      {display.toFixed(precision)}
      {suffix}
    </span>
  );
}

export function GradePercent({ value, letter, precision = 2, className }: { value: number | null; letter: string | null; precision?: number; className?: string }) {
  const g = gradeClasses(letter);
  return <AnimatedNumber value={value} precision={precision} suffix="%" className={cn(g.text, className)} />;
}

export function Delta({ value, precision = 2, className, suffix = " pts" }: { value: number | null | undefined; precision?: number; className?: string; suffix?: string }) {
  if (value == null || !Number.isFinite(value) || Math.abs(value) < 10 ** -precision / 2) {
    return <span className={cn("tabular text-subtle", className)}>±0{suffix}</span>;
  }
  const up = value > 0;
  return (
    <span className={cn("tabular", up ? "text-grade-a" : "text-grade-f", className)} aria-label={`${up ? "up" : "down"} ${Math.abs(value).toFixed(precision)}${suffix}`}>
      {up ? "▲" : "▼"} {Math.abs(value).toFixed(precision)}
      {suffix}
    </span>
  );
}

export function Sparkline({ points, className, height = 28, width = 96, letterColor }: { points: number[]; className?: string; height?: number; width?: number; letterColor?: string }) {
  if (points.length < 2) return <div className={cn("text-2xs text-subtle", className)} style={{ height }}>No history yet</div>;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(height - 3 - ((p - min) / span) * (height - 6)).toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={cn("overflow-visible", letterColor ?? "text-primary", className)} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={(points.length - 1) * step} cy={height - 3 - ((points[points.length - 1]! - min) / span) * (height - 6)} r={2} fill="currentColor" />
    </svg>
  );
}

export { fmtPct };
