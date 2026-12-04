/**
 * Estimated GPA. SRVUSD's official GPA rules are not assumed: the scale,
 * weighted bonus and cap are user-configurable. Results are estimates.
 */
import type { GpaSettings } from "@/types/domain";
import { letterFamily } from "./letter-grade";

export const DEFAULT_GPA: GpaSettings = {
  scale: [
    { letter: "A+", points: 4 }, { letter: "A", points: 4 }, { letter: "A-", points: 4 },
    { letter: "B+", points: 3 }, { letter: "B", points: 3 }, { letter: "B-", points: 3 },
    { letter: "C+", points: 2 }, { letter: "C", points: 2 }, { letter: "C-", points: 2 },
    { letter: "D+", points: 1 }, { letter: "D", points: 1 }, { letter: "D-", points: 1 },
    { letter: "F", points: 0 },
  ],
  weightedBonus: 1,
  weightedCap: 5,
  bonusMinPoints: 1,
};

export const PLUS_MINUS_GPA: GpaSettings["scale"] = [
  { letter: "A+", points: 4 }, { letter: "A", points: 4 }, { letter: "A-", points: 3.7 },
  { letter: "B+", points: 3.3 }, { letter: "B", points: 3 }, { letter: "B-", points: 2.7 },
  { letter: "C+", points: 2.3 }, { letter: "C", points: 2 }, { letter: "C-", points: 1.7 },
  { letter: "D+", points: 1.3 }, { letter: "D", points: 1 }, { letter: "D-", points: 0.7 },
  { letter: "F", points: 0 },
];

export function pointsFor(letter: string | null, settings: GpaSettings): number | null {
  if (!letter) return null;
  const exact = settings.scale.find((r) => r.letter === letter);
  if (exact) return exact.points;
  const fam = letterFamily(letter);
  const famRule = fam ? settings.scale.find((r) => r.letter === fam) : undefined;
  return famRule ? famRule.points : null;
}

export interface GpaCourse {
  letter: string | null;
  credits: number;
  weighted: boolean;
  include: boolean;
}

export interface GpaResult {
  unweighted: number | null;
  weighted: number | null;
  credits: number;
  counted: number;
  perCourse: { unweighted: number | null; weighted: number | null }[];
}

export function computeGpa(courses: GpaCourse[], settings: GpaSettings): GpaResult {
  let uSum = 0;
  let wSum = 0;
  let credits = 0;
  let counted = 0;
  const perCourse = courses.map((c) => {
    const u = pointsFor(c.letter, settings);
    if (u == null || !c.include || !(c.credits > 0)) return { unweighted: u, weighted: u == null ? null : weightedPoints(u, c.weighted, settings) };
    const w = weightedPoints(u, c.weighted, settings);
    uSum += u * c.credits;
    wSum += w * c.credits;
    credits += c.credits;
    counted++;
    return { unweighted: u, weighted: w };
  });
  return {
    unweighted: credits > 0 ? uSum / credits : null,
    weighted: credits > 0 ? wSum / credits : null,
    credits,
    counted,
    perCourse,
  };
}

function weightedPoints(u: number, weighted: boolean, s: GpaSettings) {
  if (!weighted || u < s.bonusMinPoints) return u;
  const w = u + s.weightedBonus;
  return s.weightedCap == null ? w : Math.min(w, s.weightedCap);
}
