/**
 * Reverse calculation: what score(s) are needed to reach a target.
 */
import type { ID } from "@/types/domain";
import { prepareCourse, syntheticAssignment, type CourseInput, type PreparedCourse } from "./engine";
import { roundTo } from "./letter-grade";

export interface SolveResult {
  /** Target already met even with 0% on the variable assignments. */
  alreadyMet: boolean;
  achievable: boolean;
  /** Minimal uniform percent on every variable assignment, or null if impossible. */
  requiredPct: number | null;
  minAchievable: number | null;
  maxAchievable: number | null;
  maxPct: number;
}

function meets(p: number | null, target: number, rounding: number | null) {
  if (p == null) return false;
  const v = rounding == null ? p : roundTo(p, rounding);
  return v >= target - 1e-9;
}

/**
 * Find the minimum uniform percentage x ∈ [0, maxPct] on all `ids` such that the
 * course grade ≥ target. The grade is monotone non-decreasing in x, so
 * bisection is exact to the requested precision.
 */
export function solveUniform(prepared: PreparedCourse, ids: ID[], target: number, maxPct = 100, precision = 1e-4): SolveResult {
  const evalAt = (x: number) => {
    const s: Record<ID, number> = {};
    for (const id of ids) s[id] = x;
    return prepared.evaluateWith(s);
  };
  const r = prepared.config.letterRounding;
  const lo0 = evalAt(0);
  const hi0 = evalAt(maxPct);
  const base = { minAchievable: lo0, maxAchievable: hi0, maxPct };
  if (meets(lo0, target, r)) return { ...base, alreadyMet: true, achievable: true, requiredPct: 0 };
  if (!meets(hi0, target, r)) return { ...base, alreadyMet: false, achievable: false, requiredPct: null };
  let lo = 0;
  let hi = maxPct;
  while (hi - lo > precision) {
    const mid = (lo + hi) / 2;
    if (meets(evalAt(mid), target, r)) hi = mid;
    else lo = mid;
  }
  return { ...base, alreadyMet: false, achievable: true, requiredPct: hi };
}

export interface PlanRequest {
  categoryId: ID;
  count: number;
  possibleEach: number;
  target: number;
  maxPct?: number;
}

export interface PlanResult extends SolveResult {
  ids: ID[];
  requiredPointsEach: number | null;
  /** For count ≥ 2: first score → uniform score needed on the rest. */
  alternatives: { first: number; rest: number | null }[];
  /** Grade at sample uniform scores. */
  table: { pct: number; grade: number | null }[];
  explanation: string;
}

export function planFuture(input: CourseInput, req: PlanRequest): PlanResult {
  const count = Math.max(1, Math.min(50, Math.floor(req.count)));
  const maxPct = req.maxPct ?? 100;
  const ids = Array.from({ length: count }, (_, i) => `__plan_${i}`);
  const extra = ids.map((id) => syntheticAssignment(id, req.categoryId, req.possibleEach));
  const prepared = prepareCourse(input, extra);
  const solved = solveUniform(prepared, ids, req.target, maxPct);

  const alternatives: PlanResult["alternatives"] = [];
  if (count >= 2) {
    const rest = ids.slice(1);
    for (let first = 0; first <= maxPct + 1e-9; first += 5) {
      const s = solveSub(prepared, ids[0]!, first, rest, req.target, maxPct);
      alternatives.push({ first, rest: s });
    }
  }
  const table: PlanResult["table"] = [];
  for (let pct = 0; pct <= maxPct + 1e-9; pct += 10) {
    const s: Record<ID, number> = {};
    for (const id of ids) s[id] = pct;
    table.push({ pct, grade: prepared.evaluateWith(s) });
  }

  let explanation: string;
  const fmt = (n: number | null) => (n == null ? "—" : `${n.toFixed(2)}%`);
  if (solved.alreadyMet) explanation = `You reach ${req.target}% even with 0% on ${count === 1 ? "this assignment" : `these ${count} assignments`}.`;
  else if (!solved.achievable)
    explanation = `Not reachable under these assumptions: scoring ${maxPct}% on ${count === 1 ? "it" : `all ${count}`} yields at most ${fmt(solved.maxAchievable)}. Add more assignments, raise possible points, or allow extra credit.`;
  else explanation = `Score at least ${fmt(solved.requiredPct)} on ${count === 1 ? "this assignment" : `each of the ${count} assignments`} to reach ${req.target}%.`;

  return {
    ...solved,
    ids,
    requiredPointsEach: solved.requiredPct == null ? null : (solved.requiredPct / 100) * req.possibleEach,
    alternatives,
    table,
    explanation,
  };
}

function solveSub(prepared: PreparedCourse, firstId: ID, first: number, rest: ID[], target: number, maxPct: number): number | null {
  const r = prepared.config.letterRounding;
  const at = (x: number) => {
    const s: Record<ID, number> = { [firstId]: first };
    for (const id of rest) s[id] = x;
    return prepared.evaluateWith(s);
  };
  if (meets(at(0), target, r)) return 0;
  if (!meets(at(maxPct), target, r)) return null;
  let lo = 0;
  let hi = maxPct;
  while (hi - lo > 1e-3) {
    const m = (lo + hi) / 2;
    if (meets(at(m), target, r)) hi = m;
    else lo = m;
  }
  return hi;
}
