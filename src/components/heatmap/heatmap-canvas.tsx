"use client";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { HeatmapResult } from "@/lib/calculations/heatmap";
import { nearestIndex } from "@/lib/calculations/heatmap";
import { gradeColor } from "@/lib/grade-colors";
import { fmtDelta } from "@/lib/utils";
import { useIsDark } from "@/hooks/use-is-dark";

export interface HeatmapHandle {
  exportPng: (title: string) => Promise<Blob | null>;
}

interface Props {
  data: HeatmapResult;
  labelX: string;
  labelY: string;
  target: number | null;
  current: { x: number | null; y: number | null };
  cellSize: number;
  precision: number;
  onApply: (xPct: number, yPct: number) => void;
}

const M = { left: 48, bottom: 40, top: 10, right: 12 };

export const HeatmapCanvas = forwardRef<HeatmapHandle, Props>(function HeatmapCanvas({ data, labelX, labelY, target, current, cellSize, precision, onApply }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dark = useIsDark();
  const [hover, setHover] = useState<{ xi: number; yi: number; px: number; py: number } | null>(null);
  const [focusCell, setFocusCell] = useState<{ xi: number; yi: number } | null>(null);
  const w = data.xs.length;
  const h = data.ys.length;
  const width = M.left + w * cellSize + M.right;
  const height = M.top + h * cellSize + M.bottom;

  const cellAt = useCallback((xi: number, yi: number) => {
    const k = yi * w + xi;
    return { value: data.values[k]!, letter: data.letters[k] ?? null };
  }, [data, w]);

  // y index 0 is drawn at the bottom
  const cx = (xi: number) => M.left + xi * cellSize;
  const cy = (yi: number) => M.top + (h - 1 - yi) * cellSize;

  const draw = useCallback((ctx: CanvasRenderingContext2D, isDark: boolean) => {
    const fg = isDark ? "rgba(235,235,240,0.92)" : "rgba(20,20,25,0.9)";
    const muted = isDark ? "rgba(160,160,170,0.9)" : "rgba(90,90,100,0.9)";
    const surface = isDark ? "#141416" : "#ffffff";
    ctx.fillStyle = surface;
    ctx.fillRect(0, 0, width, height);
    const gap = cellSize >= 10 ? 1 : 0;
    for (let yi = 0; yi < h; yi++) {
      for (let xi = 0; xi < w; xi++) {
        const { value, letter } = cellAt(xi, yi);
        const meets = target == null || (Number.isFinite(value) && value >= target - 1e-9);
        ctx.fillStyle = gradeColor(letter, isDark, meets ? 1 : 0.38);
        ctx.fillRect(cx(xi), cy(yi), cellSize - gap, cellSize - gap);
      }
    }
    // letter-boundary contours
    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let yi = 0; yi < h; yi++) {
      for (let xi = 0; xi < w; xi++) {
        const k = yi * w + xi;
        if (xi + 1 < w && data.letters[k] !== data.letters[k + 1]) {
          ctx.moveTo(cx(xi + 1) - gap / 2, cy(yi));
          ctx.lineTo(cx(xi + 1) - gap / 2, cy(yi) + cellSize);
        }
        if (yi + 1 < h && data.letters[k] !== data.letters[k + w]) {
          ctx.moveTo(cx(xi), cy(yi) - gap / 2);
          ctx.lineTo(cx(xi) + cellSize, cy(yi) - gap / 2);
        }
      }
    }
    ctx.stroke();
    // target boundary (thicker)
    if (target != null) {
      ctx.strokeStyle = fg;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      const ok = (xi: number, yi: number) => { const v = data.values[yi * w + xi]!; return Number.isFinite(v) && v >= target - 1e-9; };
      for (let yi = 0; yi < h; yi++) {
        for (let xi = 0; xi < w; xi++) {
          if (xi + 1 < w && ok(xi, yi) !== ok(xi + 1, yi)) { ctx.moveTo(cx(xi + 1), cy(yi)); ctx.lineTo(cx(xi + 1), cy(yi) + cellSize); }
          if (yi + 1 < h && ok(xi, yi) !== ok(xi, yi + 1)) { ctx.moveTo(cx(xi), cy(yi)); ctx.lineTo(cx(xi) + cellSize, cy(yi)); }
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // labels in cells when large enough
    if (cellSize >= 30) {
      ctx.font = `600 ${Math.min(12, cellSize / 3)}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let yi = 0; yi < h; yi++) for (let xi = 0; xi < w; xi++) {
        const { letter } = cellAt(xi, yi);
        ctx.fillStyle = isDark ? "rgba(10,10,12,0.85)" : "rgba(255,255,255,0.95)";
        if (letter) ctx.fillText(letter, cx(xi) + cellSize / 2, cy(yi) + cellSize / 2);
      }
    }
    // max / min markers
    const mark = (c: { xi: number; yi: number } | null, up: boolean) => {
      if (!c) return;
      const x = cx(c.xi) + cellSize / 2;
      const y = cy(c.yi) + cellSize / 2;
      const s = Math.max(4, Math.min(7, cellSize / 3));
      ctx.fillStyle = fg;
      ctx.strokeStyle = surface;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (up) { ctx.moveTo(x, y - s); ctx.lineTo(x + s, y + s * 0.7); ctx.lineTo(x - s, y + s * 0.7); }
      else { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y - s * 0.7); ctx.lineTo(x - s, y - s * 0.7); }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    mark(data.maxCell, true);
    mark(data.minCell, false);
    // current-score marker
    if (current.x != null && current.y != null) {
      const xi = nearestIndex(data.xs, current.x);
      const yi = nearestIndex(data.ys, current.y);
      ctx.beginPath();
      ctx.arc(cx(xi) + cellSize / 2, cy(yi) + cellSize / 2, Math.max(4, cellSize / 2.6), 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = surface;
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = fg;
      ctx.stroke();
    }
    // axes
    ctx.fillStyle = muted;
    ctx.font = "11px ui-sans-serif, system-ui";
    const every = Math.max(1, Math.ceil(28 / cellSize));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    data.xs.forEach((v, i) => { if (i % every === 0 || i === w - 1) ctx.fillText(`${v}`, cx(i) + cellSize / 2, M.top + h * cellSize + 5); });
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    data.ys.forEach((v, i) => { if (i % every === 0 || i === h - 1) ctx.fillText(`${v}`, M.left - 6, cy(i) + cellSize / 2); });
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.font = "500 11px ui-sans-serif, system-ui";
    ctx.fillText(`${labelX} (%) →`, M.left + (w * cellSize) / 2, height - 2);
    ctx.save();
    ctx.translate(12, M.top + (h * cellSize) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = "middle";
    ctx.fillText(`${labelY} (%) →`, 0, 0);
    ctx.restore();
    // focus outline
    const f = focusCell;
    if (f) {
      ctx.strokeStyle = isDark ? "#fff" : "#000";
      ctx.lineWidth = 2;
      ctx.strokeRect(cx(f.xi) + 1, cy(f.yi) + 1, cellSize - 2, cellSize - 2);
    }
  }, [cellAt, cellSize, current.x, current.y, data, focusCell, h, height, labelX, labelY, target, w, width]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = width * dpr;
    c.height = height * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, dark);
  }, [draw, dark, width, height]);

  useImperativeHandle(ref, () => ({
    exportPng: async (title: string) => {
      const scale = 2;
      const pad = 40;
      const legendH = 28;
      const out = document.createElement("canvas");
      out.width = (width + pad * 2) * scale;
      out.height = (height + pad * 2 + legendH) * scale;
      const ctx = out.getContext("2d");
      if (!ctx) return null;
      ctx.scale(scale, scale);
      ctx.fillStyle = dark ? "#141416" : "#ffffff";
      ctx.fillRect(0, 0, width + pad * 2, height + pad * 2 + legendH);
      ctx.fillStyle = dark ? "#eee" : "#111";
      ctx.font = "600 14px ui-sans-serif, system-ui";
      ctx.fillText(title, pad, 26);
      ctx.save();
      ctx.translate(pad, pad);
      draw(ctx, dark);
      ctx.restore();
      ctx.font = "11px ui-sans-serif, system-ui";
      ctx.fillStyle = dark ? "#aaa" : "#555";
      ctx.fillText(`Generated by GradeOS · ${new Date().toLocaleString()} · ▲ highest ▼ lowest ○ current${target != null ? ` · dashed = ${target}% target` : ""}`, pad, height + pad + 20);
      return new Promise((res) => out.toBlob((b) => res(b), "image/png"));
    },
  }), [draw, dark, width, height, target]);

  const fromEvent = (e: React.MouseEvent) => {
    const rect = canvas.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const xi = Math.floor((x - M.left) / cellSize);
    const yi = h - 1 - Math.floor((y - M.top) / cellSize);
    if (xi < 0 || xi >= w || yi < 0 || yi >= h) return null;
    return { xi, yi, px: x, py: y };
  };

  const active = hover ?? (focusCell ? { ...focusCell, px: cx(focusCell.xi) + cellSize, py: cy(focusCell.yi) } : null);
  const info = active ? cellAt(active.xi, active.yi) : null;
  const delta = info && data.baseline != null && Number.isFinite(info.value) ? info.value - data.baseline : null;
  const announce = useMemo(() => {
    if (!focusCell || !info) return "";
    return `${labelX} ${data.xs[focusCell.xi]}%, ${labelY} ${data.ys[focusCell.yi]}%: course grade ${Number.isFinite(info.value) ? info.value.toFixed(precision) : "none"}% ${info.letter ?? ""}. Press Enter to apply.`;
  }, [focusCell, info, labelX, labelY, data, precision]);

  return (
    <div className="relative inline-block">
      <canvas
        ref={canvas}
        style={{ width, height }}
        tabIndex={0}
        role="application"
        aria-roledescription="grade heatmap"
        aria-label={`Heatmap of course grade by ${labelX} (horizontal) and ${labelY} (vertical). Use arrow keys to move, Enter to apply scores.`}
        className="cursor-crosshair rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onMouseMove={(e) => setHover(fromEvent(e))}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => {
          const c = fromEvent(e);
          if (c) onApply(data.xs[c.xi]!, data.ys[c.yi]!);
        }}
        onFocus={() => setFocusCell((f) => f ?? { xi: Math.floor(w / 2), yi: Math.floor(h / 2) })}
        onBlur={() => setFocusCell(null)}
        onKeyDown={(e) => {
          const f = focusCell ?? { xi: 0, yi: 0 };
          const step = e.shiftKey ? 5 : 1;
          let n = f;
          if (e.key === "ArrowRight") n = { ...f, xi: Math.min(w - 1, f.xi + step) };
          else if (e.key === "ArrowLeft") n = { ...f, xi: Math.max(0, f.xi - step) };
          else if (e.key === "ArrowUp") n = { ...f, yi: Math.min(h - 1, f.yi + step) };
          else if (e.key === "ArrowDown") n = { ...f, yi: Math.max(0, f.yi - step) };
          else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onApply(data.xs[f.xi]!, data.ys[f.yi]!); return; }
          else return;
          e.preventDefault();
          setFocusCell(n);
        }}
      />
      <div className="sr-only" aria-live="polite">{announce}</div>
      <AnimatePresence>
        {active && info && (
          <motion.div
            key="tip"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.08 }}
            role="tooltip"
            className="pointer-events-none absolute z-10 w-56 rounded-lg border border-border bg-popover p-2.5 text-xs shadow-xl"
            style={{ left: Math.min(active.px + 14, width - 200), top: Math.max(0, active.py - 96) }}
          >
            <div className="flex justify-between"><span className="text-muted-foreground">{labelX}</span><span className="tabular">{data.xs[active.xi]}%</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">{labelY}</span><span className="tabular">{data.ys[active.yi]}%</span></div>
            <div className="my-1.5 h-px bg-border" />
            <div className="flex justify-between"><span className="text-muted-foreground">Projected grade</span><span className="font-semibold tabular">{Number.isFinite(info.value) ? `${info.value.toFixed(precision)}%` : "—"}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Letter grade</span><span className="font-semibold">{info.letter ?? "—"}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Change from current</span><span className="tabular">{fmtDelta(delta, precision)} pts</span></div>
            <div className="mt-1.5 text-2xs text-subtle">Click to apply these scores</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
