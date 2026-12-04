/**
 * Grade Forecast — Monte Carlo simulation of future assignments.
 * Results are simulations under user-supplied assumptions, not predictions.
 */
import type { ID } from "@/types/domain";
import { prepareCourse, syntheticAssignment, type CourseInput } from "./engine";
import { roundTo } from "./letter-grade";

export interface ForecastGroup {
  categoryId: ID;
  count: number;
  possible: number;
  /** Expected score percent. */
  mean: number;
  /** Score standard deviation in percentage points. */
  sd: number;
}

export interface ForecastOptions {
  runs?: number;
  seed?: number;
  maxPct?: number;
  target?: number;
  bins?: number;
}

export interface ForecastResult {
  runs: number;
  seed: number;
  median: number;
  mean: number;
  p5: number;
  p25: number;
  p75: number;
  p95: number;
  min: number;
  max: number;
  probTarget: number | null;
  best: number | null;
  worst: number | null;
  histogram: { from: number; to: number; count: number }[];
  elapsedMs: number;
}

/** Mulberry32 — small, fast, reproducible PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalSampler(rand: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare != null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    const mag = Math.sqrt(-2 * Math.log(u));
    spare = mag * Math.sin(2 * Math.PI * v);
    return mag * Math.cos(2 * Math.PI * v);
  };
}

export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function runForecast(input: CourseInput, groups: ForecastGroup[], opts: ForecastOptions = {}): ForecastResult | null {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const runs = Math.max(100, Math.min(50000, Math.floor(opts.runs ?? 5000)));
  const seed = opts.seed ?? 42;
  const maxPct = opts.maxPct ?? 100;
  const slots: { id: ID; mean: number; sd: number }[] = [];
  const extra = [];
  let n = 0;
  for (const g of groups) {
    const count = Math.max(0, Math.min(100, Math.floor(g.count)));
    for (let i = 0; i < count; i++) {
      const id = `__mc_${n++}`;
      slots.push({ id, mean: g.mean, sd: Math.max(0, g.sd) });
      extra.push(syntheticAssignment(id, g.categoryId, Math.max(0, g.possible)));
    }
  }
  if (!slots.length) return null;
  const prepared = prepareCourse(input, extra);
  const rand = mulberry32(seed);
  const normal = normalSampler(rand);
  const clamp = (x: number) => Math.min(maxPct, Math.max(0, x));
  const results: number[] = [];
  const scores: Record<ID, number> = {};
  for (let r = 0; r < runs; r++) {
    for (const s of slots) scores[s.id] = clamp(s.mean + s.sd * normal());
    const v = prepared.evaluateWith(scores);
    if (v != null) results.push(v);
  }
  if (!results.length) return null;
  results.sort((a, b) => a - b);

  const fixed = (k: number) => {
    for (const s of slots) scores[s.id] = clamp(s.mean + k * s.sd);
    return prepared.evaluateWith(scores);
  };
  const best = fixed(2);
  const worst = fixed(-2);

  const bins = opts.bins ?? 24;
  const lo = Math.floor(results[0]!);
  const hi = Math.ceil(results[results.length - 1]!) || lo + 1;
  const width = Math.max((hi - lo) / bins, 0.1);
  const histogram = Array.from({ length: bins }, (_, i) => ({ from: roundTo(lo + i * width, 4), to: roundTo(lo + (i + 1) * width, 4), count: 0 }));
  for (const v of results) {
    const i = Math.min(bins - 1, Math.max(0, Math.floor((v - lo) / width)));
    histogram[i]!.count++;
  }
  const target = opts.target;
  const probTarget = target == null ? null : results.filter((v) => v >= target - 1e-9).length / results.length;
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    runs: results.length,
    seed,
    median: quantile(results, 0.5),
    mean: results.reduce((s, v) => s + v, 0) / results.length,
    p5: quantile(results, 0.05),
    p25: quantile(results, 0.25),
    p75: quantile(results, 0.75),
    p95: quantile(results, 0.95),
    min: results[0]!,
    max: results[results.length - 1]!,
    probTarget,
    best,
    worst,
    histogram,
    elapsedMs: t1 - t0,
  };
}
