import type { GradingScale, ScaleTier } from "@/types/domain";

/** Example default scale from the product brief. Not a verified SRVUSD policy. */
export const DEFAULT_SCALE: GradingScale = {
  id: "scale-default",
  name: "Standard ± (example default — verify with your teacher)",
  tiers: [
    { letter: "A", min: 93 },
    { letter: "A-", min: 90 },
    { letter: "B+", min: 87 },
    { letter: "B", min: 83 },
    { letter: "B-", min: 80 },
    { letter: "C+", min: 77 },
    { letter: "C", min: 73 },
    { letter: "C-", min: 70 },
    { letter: "D", min: 60 },
    { letter: "F", min: 0 },
  ],
};

export const WHOLE_LETTER_SCALE: GradingScale = {
  id: "scale-whole",
  name: "Whole letters (90/80/70/60)",
  tiers: [
    { letter: "A", min: 90 },
    { letter: "B", min: 80 },
    { letter: "C", min: 70 },
    { letter: "D", min: 60 },
    { letter: "F", min: 0 },
  ],
};

export function sortedTiers(scale: GradingScale): ScaleTier[] {
  return [...scale.tiers].sort((a, b) => b.min - a.min);
}

/** Round half away from zero to `decimals` places, robust to float noise. */
export function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  const scaled = Math.abs(value) * f;
  const r = Math.round(Number((scaled).toPrecision(15)));
  return (Math.sign(value) * r) / f;
}

export function letterFor(
  percent: number | null | undefined,
  scale: GradingScale,
  rounding: number | null = null,
): string | null {
  if (percent == null || !Number.isFinite(percent)) return null;
  const p = rounding == null ? percent : roundTo(percent, rounding);
  const tiers = sortedTiers(scale);
  for (const t of tiers) if (p >= t.min) return t.letter;
  return tiers.length ? tiers[tiers.length - 1]!.letter : null;
}

/** Minimum percentage needed for a letter. */
export function minForLetter(letter: string, scale: GradingScale): number | null {
  const t = scale.tiers.find((x) => x.letter === letter);
  return t ? t.min : null;
}

/** Base family (A/B/C/D/F) used for colour coding. */
export function letterFamily(letter: string | null | undefined): "A" | "B" | "C" | "D" | "F" | null {
  if (!letter) return null;
  const c = letter.trim().charAt(0).toUpperCase();
  return c === "A" || c === "B" || c === "C" || c === "D" || c === "F" ? c : null;
}

/** -1 for minus, 0 plain, +1 plus. */
export function letterModifier(letter: string | null | undefined): -1 | 0 | 1 {
  if (!letter) return 0;
  if (letter.includes("+")) return 1;
  if (letter.includes("-")) return -1;
  return 0;
}

/** Ordered letter thresholds ascending (useful for "next boundary" insights). */
export function boundaries(scale: GradingScale): ScaleTier[] {
  return sortedTiers(scale).filter((t) => t.min > 0).reverse();
}

export function nextBoundaryAbove(percent: number, scale: GradingScale): ScaleTier | null {
  return boundaries(scale).find((t) => t.min > percent) ?? null;
}

export function boundaryBelow(percent: number, scale: GradingScale): ScaleTier | null {
  const below = boundaries(scale).filter((t) => t.min <= percent);
  return below.length ? below[below.length - 1]! : null;
}

export function validateScale(scale: GradingScale): string[] {
  const errors: string[] = [];
  if (!scale.tiers.length) errors.push("Scale has no tiers.");
  const letters = new Set<string>();
  for (const t of scale.tiers) {
    if (!t.letter.trim()) errors.push("Tier letter cannot be empty.");
    if (letters.has(t.letter)) errors.push(`Duplicate letter ${t.letter}.`);
    letters.add(t.letter);
    if (!Number.isFinite(t.min)) errors.push(`Tier ${t.letter} has an invalid minimum.`);
  }
  const mins = scale.tiers.map((t) => t.min);
  if (new Set(mins).size !== mins.length) errors.push("Two tiers share the same minimum.");
  return errors;
}
