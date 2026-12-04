/**
 * Model A — weighted categories.
 *
 *   Category average_i = earned_i / possible_i
 *   normalize: Overall = Σ(avg_i × w_i) / Σ w_i   over categories with graded work
 *   raw:       Overall = Σ(avg_i × w_i / 100)
 *
 * Extra-credit categories add avg × w / 100 on top and never join the
 * normalization denominator. Excluded categories never count.
 */
import type { WeightPolicy } from "@/types/domain";
import type { CategoryResult } from "./types";

export interface WeightedInput {
  categoryId: string;
  weight: number;
  earned: number;
  possible: number;
  excluded: boolean;
  extraCredit: boolean;
}

export interface WeightedOutput {
  percent: number | null;
  contributions: Map<string, { effectiveWeight: number; contribution: number }>;
  warnings: string[];
}

export function combineWeighted(inputs: WeightedInput[], policy: WeightPolicy): WeightedOutput {
  const warnings: string[] = [];
  const contributions = new Map<string, { effectiveWeight: number; contribution: number }>();

  const regular = inputs.filter((c) => !c.excluded && !c.extraCredit);
  const declaredSum = regular.reduce((s, c) => s + Math.max(0, c.weight), 0);
  if (regular.length && Math.abs(declaredSum - 100) > 0.005) {
    warnings.push(
      policy === "normalize"
        ? `Category weights sum to ${fmt(declaredSum)}%, not 100%. Weights are normalized.`
        : `Category weights sum to ${fmt(declaredSum)}%, not 100%. Raw policy does not renormalize.`,
    );
  }
  for (const c of inputs) {
    if (c.weight < 0) warnings.push("A category has a negative weight; it is treated as 0.");
  }

  const graded = regular.filter((c) => c.possible > 0 && c.weight > 0);
  const activeSum = graded.reduce((s, c) => s + c.weight, 0);

  let percent: number | null = null;
  if (graded.length) {
    let total = 0;
    for (const c of graded) {
      const avg = (c.earned / c.possible) * 100;
      const effectiveWeight = policy === "normalize" ? (c.weight / activeSum) * 100 : c.weight;
      const contribution = (avg * effectiveWeight) / 100;
      contributions.set(c.categoryId, { effectiveWeight, contribution });
      total += contribution;
    }
    percent = total;
    if (policy === "normalize" && regular.some((c) => c.possible <= 0 && c.weight > 0)) {
      warnings.push("Some weighted categories have no graded work; their weight is redistributed.");
    }
  } else if (regular.length && regular.every((c) => c.weight <= 0) && regular.some((c) => c.possible > 0)) {
    warnings.push("All category weights are 0, so a weighted grade cannot be computed.");
  }

  for (const c of inputs) {
    if (!c.extraCredit || c.excluded || c.possible <= 0 || c.weight <= 0) continue;
    const avg = (c.earned / c.possible) * 100;
    const contribution = (avg * c.weight) / 100;
    contributions.set(c.categoryId, { effectiveWeight: c.weight, contribution });
    if (percent != null) percent += contribution;
  }

  return { percent, contributions, warnings };
}

function fmt(n: number) {
  return Number(n.toFixed(2)).toString();
}

export function emptyContribution(r: CategoryResult): CategoryResult {
  return { ...r, effectiveWeight: 0, contribution: 0 };
}
