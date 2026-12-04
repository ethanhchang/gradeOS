/**
 * Custom grading rules shared by every model: dropped scores, extra credit,
 * exclusions and input validation.
 */
import type { DropMode, ID } from "@/types/domain";
import type { EffectiveAssignment } from "./types";

export interface DropItem {
  id: ID;
  earned: number;
  possible: number;
}

export function isValidNumber(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

/**
 * Choose which assignments to drop.
 *
 * - "lowest-percent": drop the k assignments with the lowest percentage
 *   (Infinite Campus documents drop-lowest as "by percentage").
 * - "optimal": drop the k assignments whose removal maximises
 *   (baseEarned + Σkept earned) / (basePossible + Σkept possible).
 *   Solved exactly with a parametric search (Dinkelbach style).
 *
 * Only items with possible > 0 are eligible. At least one eligible item is
 * always kept.
 */
export function chooseDrops(
  items: DropItem[],
  k: number,
  mode: DropMode,
  baseEarned = 0,
  basePossible = 0,
): Set<ID> {
  const eligible = items.filter((i) => i.possible > 0);
  const n = eligible.length;
  const drop = Math.max(0, Math.min(Math.floor(k), n - 1));
  if (drop <= 0) return new Set();

  if (mode === "lowest-percent") {
    const sorted = [...eligible].sort((a, b) => {
      const d = a.earned / a.possible - b.earned / b.possible;
      if (Math.abs(d) > 1e-12) return d;
      return b.possible - a.possible; // tie: drop the heavier one (larger benefit)
    });
    return new Set(sorted.slice(0, drop).map((i) => i.id));
  }

  // Optimal: Dinkelbach iteration converges in a handful of steps.
  const keep = n - drop;
  let q = 0;
  let chosen: DropItem[] = eligible;
  for (let iter = 0; iter < 100; iter++) {
    const ranked = [...eligible].sort(
      (a, b) => b.earned - q * b.possible - (a.earned - q * a.possible),
    );
    chosen = ranked.slice(0, keep);
    const e = baseEarned + chosen.reduce((s, i) => s + i.earned, 0);
    const p = basePossible + chosen.reduce((s, i) => s + i.possible, 0);
    const next = p > 0 ? e / p : 0;
    if (Math.abs(next - q) < 1e-13) break;
    q = next;
  }
  const keptIds = new Set(chosen.map((i) => i.id));
  return new Set(eligible.filter((i) => !keptIds.has(i.id)).map((i) => i.id));
}

export interface CategoryAggregate {
  earned: number;
  possible: number;
  assignmentCount: number;
  gradedCount: number;
  droppedIds: ID[];
}

/** Sum counted assignments of one category, applying drop rules. */
export function aggregateCategory(
  list: EffectiveAssignment[],
  dropLowest: number,
  dropMode: DropMode,
  baseEarned = 0,
  basePossible = 0,
): CategoryAggregate {
  let earned = 0;
  let possible = 0;
  let gradedCount = 0;
  const counted: DropItem[] = [];
  for (const a of list) {
    if (!a.counts || a.earned == null) continue;
    counted.push({ id: a.id, earned: a.earned, possible: a.possible });
  }
  const dropped = dropLowest > 0 ? chooseDrops(counted, dropLowest, dropMode, baseEarned, basePossible) : new Set<ID>();
  for (const c of counted) {
    if (dropped.has(c.id)) continue;
    earned += c.earned;
    possible += c.possible;
    gradedCount++;
  }
  return { earned, possible, assignmentCount: list.length, gradedCount, droppedIds: [...dropped] };
}
