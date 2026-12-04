/**
 * Centralized grade calculation engine. Pure TypeScript — no React.
 */
import type {
  Assignment,
  AssignmentOverride,
  Category,
  Course,
  GradingScale,
  HypotheticalAssignment,
  ID,
  Scenario,
} from "@/types/domain";
import { aggregateCategory, isValidNumber } from "./custom";
import { letterFor } from "./letter-grade";
import { combinePoints } from "./points";
import type { CategoryResult, CourseResult, EffectiveAssignment, EngineCategory, EngineCourseConfig } from "./types";
import { configFromCourse } from "./types";
import { combineWeighted } from "./weighted";

export interface CourseInput {
  course: Course;
  categories: Category[];
  assignments: Assignment[];
  scenario?: Scenario | null;
  scale: GradingScale;
}

/** Merge a single actual assignment with an optional override. */
export function effectiveFromActual(
  a: Assignment,
  override: AssignmentOverride | undefined,
  missingPolicy: EngineCourseConfig["missingPolicy"],
  categoryExcluded: boolean,
): EffectiveAssignment {
  const hasEarnedOverride = override !== undefined && "earned" in override && override.earned !== undefined;
  const rawEarned = hasEarnedOverride ? (override!.earned ?? null) : a.earned;
  const rawPossible = override?.possible ?? a.possible;
  const excluded = override?.excluded ?? a.excluded;
  const isOverridden =
    override !== undefined &&
    (hasEarnedOverride || override.possible !== undefined || override.excluded !== undefined);
  const mult = isValidNumber(a.multiplier) && a.multiplier >= 0 ? a.multiplier : 1;

  const base = {
    id: a.id,
    categoryId: a.categoryId,
    name: a.name,
    dueDate: a.dueDate,
    isHypothetical: false,
    isOverridden,
    missingAsZero: false,
  };

  if (!isValidNumber(rawPossible) || rawPossible < 0 || (rawEarned != null && (!isValidNumber(rawEarned) || rawEarned < 0))) {
    return { ...base, earned: null, possible: 0, counts: false, reason: "invalid" };
  }
  const possible = rawPossible * mult;
  if (categoryExcluded) return { ...base, earned: rawEarned == null ? null : rawEarned * mult, possible, counts: false, reason: "category-excluded" };
  if (excluded) return { ...base, earned: rawEarned == null ? null : rawEarned * mult, possible, counts: false, reason: "excluded" };
  // A what-if score on an exempt/dropped assignment means the user wants it counted.
  if (a.flags.exempt && !hasEarnedOverride) return { ...base, earned: rawEarned == null ? null : rawEarned * mult, possible, counts: false, reason: "exempt" };
  if (a.flags.dropped && !hasEarnedOverride) return { ...base, earned: rawEarned == null ? null : rawEarned * mult, possible, counts: false, reason: "dropped-by-teacher" };

  if (rawEarned == null) {
    if (a.flags.missing && missingPolicy === "zero") {
      return { ...base, earned: 0, possible, counts: true, missingAsZero: true };
    }
    return { ...base, earned: null, possible, counts: false, reason: a.flags.missing ? "missing-not-counted" : "ungraded" };
  }
  return { ...base, earned: rawEarned * mult, possible, counts: true };
}

export function effectiveFromHypothetical(h: HypotheticalAssignment, categoryExcluded: boolean): EffectiveAssignment {
  const mult = isValidNumber(h.multiplier) && h.multiplier >= 0 ? h.multiplier : 1;
  const base = {
    id: h.id,
    categoryId: h.categoryId,
    name: h.name,
    dueDate: h.dueDate,
    isHypothetical: true,
    isOverridden: false,
    missingAsZero: false,
  };
  if (!isValidNumber(h.possible) || h.possible < 0 || (h.earned != null && (!isValidNumber(h.earned) || h.earned < 0))) {
    return { ...base, earned: null, possible: 0, counts: false, reason: "invalid" };
  }
  const earned = h.earned == null ? null : h.earned * mult;
  const possible = h.possible * mult;
  if (!h.enabled) return { ...base, earned, possible, counts: false, reason: "disabled" };
  if (categoryExcluded) return { ...base, earned, possible, counts: false, reason: "category-excluded" };
  if (earned == null) return { ...base, earned, possible, counts: false, reason: "ungraded" };
  return { ...base, earned, possible, counts: true };
}

export function resolveConfig(course: Course, scenario?: Scenario | null): EngineCourseConfig {
  const cfg = configFromCourse(course);
  const o = scenario?.courseSettings?.[course.id];
  if (o) {
    if (o.model) cfg.model = o.model;
    if (o.weightPolicy) cfg.weightPolicy = o.weightPolicy;
    if (o.missingPolicy) cfg.missingPolicy = o.missingPolicy;
  }
  return cfg;
}

export function buildEffective(input: CourseInput, cfg?: EngineCourseConfig): EffectiveAssignment[] {
  const { course, categories, assignments, scenario } = input;
  const config = cfg ?? resolveConfig(course, scenario);
  const excludedCats = new Set(categories.filter((c) => c.excluded).map((c) => c.id));
  const out: EffectiveAssignment[] = [];
  for (const a of assignments) {
    if (a.courseId !== course.id) continue;
    out.push(effectiveFromActual(a, scenario?.overrides[a.id], config.missingPolicy, excludedCats.has(a.categoryId)));
  }
  if (scenario) {
    for (const h of scenario.hypotheticals) {
      if (h.courseId !== course.id) continue;
      out.push(effectiveFromHypothetical(h, excludedCats.has(h.categoryId)));
    }
  }
  return out;
}

/**
 * Evaluate a course from an effective assignment list. This is the hot path
 * used by the heatmap, target planner and Monte Carlo simulator.
 */
export function evaluate(
  config: EngineCourseConfig,
  categories: EngineCategory[],
  effective: EffectiveAssignment[],
  scale: GradingScale,
  collectWarnings = true,
): CourseResult {
  const warnings: string[] = [];
  const byCat = new Map<ID, EffectiveAssignment[]>();
  for (const c of categories) byCat.set(c.id, []);
  let orphan = 0;
  let missingCount = 0;
  let invalid = 0;
  for (const a of effective) {
    const bucket = byCat.get(a.categoryId);
    if (!bucket) {
      orphan++;
      continue;
    }
    bucket.push(a);
    if (a.reason === "missing-not-counted" || a.missingAsZero) missingCount++;
    if (a.reason === "invalid") invalid++;
  }
  if (collectWarnings) {
    if (orphan) warnings.push(`${orphan} assignment(s) reference an unknown category and are not counted.`);
    if (invalid) warnings.push(`${invalid} assignment(s) have invalid scores and are not counted.`);
  }

  const aggs = categories.map((c) => ({ c, agg: aggregateCategory(byCat.get(c.id)!, c.dropLowest, config.dropMode) }));

  // Points model + optimal drop: second pass with other categories as a base so
  // the drop maximises the course total rather than the category average.
  if (config.model === "points" && config.dropMode === "optimal" && aggs.some((x) => x.c.dropLowest > 0)) {
    const totE = aggs.reduce((s, x) => s + (x.c.excluded ? 0 : x.agg.earned), 0);
    const totP = aggs.reduce((s, x) => s + (x.c.excluded || x.c.extraCredit ? 0 : x.agg.possible), 0);
    for (const x of aggs) {
      if (x.c.dropLowest <= 0 || x.c.excluded || x.c.extraCredit) continue;
      x.agg = aggregateCategory(byCat.get(x.c.id)!, x.c.dropLowest, "optimal", totE - x.agg.earned, totP - x.agg.possible);
    }
  }

  let percent: number | null;
  let contributions: Map<string, { effectiveWeight: number; contribution: number }>;
  let totalEarned = 0;
  let totalPossible = 0;

  if (config.model === "weighted") {
    const out = combineWeighted(
      aggs.map(({ c, agg }) => ({
        categoryId: c.id,
        weight: c.weight,
        earned: agg.earned,
        possible: agg.possible,
        excluded: c.excluded,
        extraCredit: c.extraCredit,
      })),
      config.weightPolicy,
    );
    percent = out.percent;
    contributions = out.contributions;
    if (collectWarnings) warnings.push(...out.warnings);
    for (const { c, agg } of aggs) {
      if (c.excluded) continue;
      totalEarned += agg.earned;
      if (!c.extraCredit) totalPossible += agg.possible;
    }
  } else {
    const out = combinePoints(
      aggs.map(({ c, agg }) => ({
        categoryId: c.id,
        earned: agg.earned,
        possible: agg.possible,
        excluded: c.excluded,
        extraCredit: c.extraCredit,
      })),
    );
    percent = out.percent;
    contributions = out.contributions;
    totalEarned = out.totalEarned;
    totalPossible = out.totalPossible;
  }

  const catResults: CategoryResult[] = aggs.map(({ c, agg }) => {
    const contrib = contributions.get(c.id);
    return {
      categoryId: c.id,
      name: c.name,
      weight: c.weight,
      effectiveWeight: contrib?.effectiveWeight ?? 0,
      earned: agg.earned,
      possible: agg.possible,
      percent: agg.possible > 0 ? (agg.earned / agg.possible) * 100 : null,
      contribution: contrib?.contribution ?? 0,
      assignmentCount: agg.assignmentCount,
      gradedCount: agg.gradedCount,
      droppedIds: agg.droppedIds,
      excluded: c.excluded,
      extraCredit: c.extraCredit,
    };
  });

  if (collectWarnings && percent == null && effective.some((a) => a.counts)) {
    warnings.push("Graded work exists but no grade can be computed under the current settings.");
  }

  return {
    courseId: config.id,
    model: config.model,
    percent,
    letter: letterFor(percent, scale, config.letterRounding),
    totalEarned,
    totalPossible,
    categories: catResults,
    warnings,
    gradedCount: effective.filter((a) => a.counts).length,
    missingCount,
  };
}

export function calculateCourse(input: CourseInput): CourseResult {
  const cfg = resolveConfig(input.course, input.scenario);
  const cats = input.categories
    .filter((c) => c.courseId === input.course.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return evaluate(cfg, cats, buildEffective(input, cfg), input.scale);
}

/**
 * Prepared evaluator: builds the effective list once and lets callers vary the
 * earned values of specific assignments (by percent of their possible points)
 * without rebuilding everything. Used by heatmap / planner / Monte Carlo.
 */
export interface PreparedCourse {
  config: EngineCourseConfig;
  categories: EngineCategory[];
  effective: EffectiveAssignment[];
  scale: GradingScale;
  baseline: CourseResult;
  /** Evaluate with given assignments forced to percent scores (0–∞). */
  evaluateWith(scores: Record<ID, number>): number | null;
  /** Possible points (after multiplier) of an assignment in the list. */
  possibleOf(id: ID): number | null;
}

export function prepareCourse(input: CourseInput, extra: EffectiveAssignment[] = []): PreparedCourse {
  const config = resolveConfig(input.course, input.scenario);
  const categories = input.categories
    .filter((c) => c.courseId === input.course.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const effective = [...buildEffective(input, config), ...extra];
  const index = new Map<ID, number>();
  effective.forEach((a, i) => index.set(a.id, i));
  const baseline = evaluate(config, categories, effective, input.scale);
  const work = effective.map((a) => ({ ...a }));

  return {
    config,
    categories,
    effective,
    scale: input.scale,
    baseline,
    possibleOf(id) {
      const i = index.get(id);
      return i == null ? null : effective[i]!.possible;
    },
    evaluateWith(scores) {
      const touched: number[] = [];
      for (const [id, pct] of Object.entries(scores)) {
        const i = index.get(id);
        if (i == null) continue;
        const orig = effective[i]!;
        const w = work[i]!;
        w.earned = (orig.possible * pct) / 100;
        // A forced score always counts (unless the category is excluded / invalid).
        w.counts = orig.reason !== "category-excluded" && orig.reason !== "invalid";
        w.reason = w.counts ? undefined : orig.reason;
        touched.push(i);
      }
      const r = evaluate(config, categories, work, input.scale, false).percent;
      for (const i of touched) Object.assign(work[i]!, effective[i]!);
      return r;
    },
  };
}

/** Hypothetical effective assignment helper (for planner / forecast). */
export function syntheticAssignment(id: ID, categoryId: ID, possible: number, pct: number | null = null): EffectiveAssignment {
  return {
    id,
    categoryId,
    name: id,
    earned: pct == null ? null : (possible * pct) / 100,
    possible,
    counts: pct != null,
    reason: pct == null ? "ungraded" : undefined,
    isHypothetical: true,
    isOverridden: false,
    missingAsZero: false,
  };
}
