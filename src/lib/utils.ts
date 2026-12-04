import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function fmtPct(v: number | null | undefined, precision = 2, suffix = "%"): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v.toFixed(precision)}${suffix}`;
}

export function fmtNum(v: number | null | undefined, max = 2): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return Number(v.toFixed(max)).toString();
}

export function fmtDelta(v: number | null | undefined, precision = 2): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = v.toFixed(precision);
  return v > 0 ? `+${s}` : s === (-0).toFixed(precision) ? (0).toFixed(precision) : s;
}

export function fmtDate(iso?: string | null, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }): string {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(undefined, opts);
}

export function relativeTime(iso?: string | null): string {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return "just now";
  const m = Math.round(diff / 60_000);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return fmtDate(iso, { month: "short", day: "numeric", year: "numeric" });
}

export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const modKey = () => (isMac() ? "⌘" : "Ctrl");

export function download(filename: string, content: BlobPart, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
