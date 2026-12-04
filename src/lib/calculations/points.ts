/**
 * Model B — total points.
 *
 *   Overall = Σ earned / Σ possible × 100
 *
 * Category weights are ignored. Extra-credit categories contribute earned
 * points only. Excluded categories never count.
 */
export interface PointsInput {
  categoryId: string;
  earned: number;
  possible: number;
  excluded: boolean;
  extraCredit: boolean;
}

export interface PointsOutput {
  percent: number | null;
  totalEarned: number;
  totalPossible: number;
  contributions: Map<string, { effectiveWeight: number; contribution: number }>;
}

export function combinePoints(inputs: PointsInput[]): PointsOutput {
  let totalEarned = 0;
  let totalPossible = 0;
  for (const c of inputs) {
    if (c.excluded) continue;
    totalEarned += c.earned;
    if (!c.extraCredit) totalPossible += c.possible;
  }
  const contributions = new Map<string, { effectiveWeight: number; contribution: number }>();
  const percent = totalPossible > 0 ? (totalEarned / totalPossible) * 100 : null;
  for (const c of inputs) {
    if (c.excluded) continue;
    contributions.set(c.categoryId, {
      effectiveWeight: totalPossible > 0 && !c.extraCredit ? (c.possible / totalPossible) * 100 : 0,
      contribution: totalPossible > 0 ? (c.earned / totalPossible) * 100 : 0,
    });
  }
  return { percent, totalEarned, totalPossible, contributions };
}
