/**
 * 2D grade heatmap: overall course % as a function of two assignment scores.
 */
import type { ID } from "@/types/domain";
import type { PreparedCourse } from "./engine";
import { letterFor, roundTo } from "./letter-grade";

export interface HeatmapOptions {
  min?: number;
  max?: number;
  step?: number;
}

export interface HeatmapResult {
  idX: ID;
  idY: ID;
  xs: number[];
  ys: number[];
  /** Row-major: values[yi * xs.length + xi]. NaN = no grade. */
  values: Float64Array;
  letters: (string | null)[];
  minValue: number;
  maxValue: number;
  minCell: { xi: number; yi: number } | null;
  maxCell: { xi: number; yi: number } | null;
  baseline: number | null;
  elapsedMs: number;
}

export function axisValues(min: number, max: number, step: number): number[] {
  const s = step > 0 ? step : 5;
  const out: number[] = [];
  const n = Math.floor((max - min) / s + 1e-9);
  for (let i = 0; i <= n; i++) out.push(roundTo(min + i * s, 6));
  if (out[out.length - 1]! < max - 1e-9) out.push(max);
  return out;
}

export function generateHeatmap(prepared: PreparedCourse, idX: ID, idY: ID, opts: HeatmapOptions = {}): HeatmapResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const xs = axisValues(opts.min ?? 0, opts.max ?? 110, opts.step ?? 5);
  const ys = xs.slice();
  const values = new Float64Array(xs.length * ys.length);
  const letters: (string | null)[] = new Array(values.length);
  let minValue = Infinity;
  let maxValue = -Infinity;
  let minCell: HeatmapResult["minCell"] = null;
  let maxCell: HeatmapResult["maxCell"] = null;
  const scores: Record<ID, number> = {};
  for (let yi = 0; yi < ys.length; yi++) {
    for (let xi = 0; xi < xs.length; xi++) {
      scores[idX] = xs[xi]!;
      scores[idY] = ys[yi]!;
      const v = prepared.evaluateWith(scores);
      const k = yi * xs.length + xi;
      values[k] = v ?? NaN;
      letters[k] = letterFor(v, prepared.scale, prepared.config.letterRounding);
      if (v != null) {
        if (v < minValue) { minValue = v; minCell = { xi, yi }; }
        if (v > maxValue) { maxValue = v; maxCell = { xi, yi }; }
      }
    }
  }
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    idX, idY, xs, ys, values, letters,
    minValue: Number.isFinite(minValue) ? minValue : NaN,
    maxValue: Number.isFinite(maxValue) ? maxValue : NaN,
    minCell, maxCell,
    baseline: prepared.baseline.percent,
    elapsedMs: t1 - t0,
  };
}

/** True when the cell's letter differs from its right / bottom neighbour. */
export function boundaryEdges(h: HeatmapResult, xi: number, yi: number): { right: boolean; bottom: boolean } {
  const w = h.xs.length;
  const k = yi * w + xi;
  const right = xi + 1 < w && h.letters[k] !== h.letters[k + 1];
  const bottom = yi + 1 < h.ys.length && h.letters[k] !== h.letters[k + w];
  return { right, bottom };
}

export function nearestIndex(values: number[], v: number): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (Math.abs(values[i]! - v) < Math.abs(values[best]! - v)) best = i;
  return best;
}
