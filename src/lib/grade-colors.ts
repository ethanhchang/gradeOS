import { letterFamily, letterModifier } from "@/lib/calculations/letter-grade";

export type Family = "A" | "B" | "C" | "D" | "F";

export const FAMILY_HSL: Record<Family, { light: [number, number, number]; dark: [number, number, number] }> = {
  A: { light: [158, 64, 36], dark: [156, 62, 50] },
  B: { light: [199, 80, 40], dark: [196, 80, 56] },
  C: { light: [38, 92, 42], dark: [40, 92, 56] },
  D: { light: [24, 90, 48], dark: [24, 92, 58] },
  F: { light: [347, 75, 50], dark: [349, 85, 64] },
};

export const TEXT: Record<Family, string> = { A: "text-grade-a", B: "text-grade-b", C: "text-grade-c", D: "text-grade-d", F: "text-grade-f" };
export const BG_SOFT: Record<Family, string> = { A: "bg-grade-a/10", B: "bg-grade-b/10", C: "bg-grade-c/10", D: "bg-grade-d/10", F: "bg-grade-f/10" };
export const BG: Record<Family, string> = { A: "bg-grade-a", B: "bg-grade-b", C: "bg-grade-c", D: "bg-grade-d", F: "bg-grade-f" };
export const RING: Record<Family, string> = { A: "ring-grade-a/30", B: "ring-grade-b/30", C: "ring-grade-c/30", D: "ring-grade-d/30", F: "ring-grade-f/30" };

export function gradeClasses(letter: string | null | undefined) {
  const f = letterFamily(letter);
  if (!f) return { text: "text-muted-foreground", soft: "bg-muted", bg: "bg-subtle", ring: "ring-border" };
  return { text: TEXT[f], soft: BG_SOFT[f], bg: BG[f], ring: RING[f] };
}

/** Cell colour for canvases / charts: plus grades lighter, minus grades deeper. */
export function gradeColor(letter: string | null | undefined, dark: boolean, alpha = 1): string {
  const f = letterFamily(letter);
  if (!f) return dark ? `hsla(240,4%,20%,${alpha})` : `hsla(40,6%,88%,${alpha})`;
  const [h, s, l] = FAMILY_HSL[f][dark ? "dark" : "light"];
  const mod = letterModifier(letter);
  const adj = dark ? mod * 6 : mod * 5;
  return `hsla(${h},${s}%,${Math.max(15, Math.min(85, l + adj))}%,${alpha})`;
}

export function familyColor(f: Family, dark: boolean): string {
  const [h, s, l] = FAMILY_HSL[f][dark ? "dark" : "light"];
  return `hsl(${h},${s}%,${l}%)`;
}
