import { describe, expect, it } from "vitest";
import { prepareCourse, calculateCourse } from "@/lib/calculations/engine";
import { generateHeatmap, axisValues } from "@/lib/calculations/heatmap";
import { planFuture, solveUniform } from "@/lib/calculations/target-planner";
import { runForecast, mulberry32 } from "@/lib/calculations/monte-carlo";
import { computeGpa, DEFAULT_GPA, PLUS_MINUS_GPA } from "@/lib/calculations/gpa";
import { reconstructTimeline } from "@/lib/calculations/history";
import { asg, cat, course, scale, scenario } from "../fixtures";
import type { HypotheticalAssignment } from "@/types/domain";

const hyp = (id: string, categoryId: string, possible: number, earned: number | null = null): HypotheticalAssignment => ({
  id, courseId: "c1", categoryId, name: id, type: "test", earned, possible, multiplier: 1, enabled: true, createdAt: "",
});

const cats = [cat("t", 60), cat("h", 40)];
const as = [asg("t", 80, 100), asg("h", 45, 50)];

describe("heatmap", () => {
  const s = scenario({ hypotheticals: [hyp("x", "t", 100, 50), hyp("y", "h", 50, 25)] });
  const input = { course: course(), categories: cats, assignments: as, scenario: s, scale };

  it("axis values include endpoints", () => {
    expect(axisValues(0, 110, 5)).toHaveLength(23);
    expect(axisValues(0, 110, 10).at(-1)).toBe(110);
    expect(axisValues(0, 110, 1)).toHaveLength(111);
  });

  it("each cell matches a full recalculation", () => {
    const h = generateHeatmap(prepareCourse(input), "x", "y", { step: 10 });
    for (const [xi, yi] of [[0, 0], [3, 7], [11, 11], [5, 2]] as const) {
      const xp = h.xs[xi]!;
      const yp = h.ys[yi]!;
      const direct = calculateCourse({
        ...input,
        scenario: scenario({ hypotheticals: [hyp("x", "t", 100, xp), hyp("y", "h", 50, (yp / 100) * 50)] }),
      }).percent!;
      expect(h.values[yi * h.xs.length + xi]).toBeCloseTo(direct, 10);
    }
  });

  it("works on existing assignments and does not mutate the prepared baseline", () => {
    const p = prepareCourse({ ...input, assignments: [asg("t", 80, 100, { id: "e1" }), asg("h", 45, 50, { id: "e2" })], scenario: null });
    const before = p.baseline.percent;
    const h = generateHeatmap(p, "e1", "e2", { step: 5 });
    expect(h.values[0]).toBeCloseTo(0, 10);
    expect(p.evaluateWith({})).toBeCloseTo(before!, 10);
    expect(h.maxCell).toEqual({ xi: 22, yi: 22 });
    expect(h.minCell).toEqual({ xi: 0, yi: 0 });
  });

  it("generates a 1% grid quickly", () => {
    const h = generateHeatmap(prepareCourse(input), "x", "y", { step: 1 });
    expect(h.values.length).toBe(111 * 111);
    expect(h.elapsedMs).toBeLessThan(500);
  });

  it("disabled hypothetical becomes counted when forced in heatmap", () => {
    const s2 = scenario({ hypotheticals: [{ ...hyp("x", "t", 100, 50), enabled: false }, hyp("y", "h", 50, 25)] });
    const h = generateHeatmap(prepareCourse({ ...input, scenario: s2 }), "x", "y", { step: 110 });
    expect(h.values[0]).toBeCloseTo(0.6 * 40 + 0.4 * (45 / 100) * 100, 10);
  });
});

describe("target planner", () => {
  const input = { course: course(), categories: cats, assignments: as, scale };

  it("solves required score exactly (closed form check)", () => {
    // Current tests 80/100, add one 100-pt test with x%: tests avg = (80+x)/200
    // overall = 0.6*(80+x)/2 + 0.4*90 = 93  →  x = 2*(93-36)/0.6 - 80 = 110
    const r = planFuture(input, { categoryId: "t", count: 1, possibleEach: 100, target: 93, maxPct: 120 });
    expect(r.achievable).toBe(true);
    expect(r.requiredPct!).toBeCloseTo(110, 3);
  });

  it("reports impossibility and max achievable", () => {
    const r = planFuture(input, { categoryId: "t", count: 1, possibleEach: 100, target: 99, maxPct: 100 });
    expect(r.achievable).toBe(false);
    expect(r.maxAchievable!).toBeCloseTo(0.6 * 90 + 36, 8);
    expect(r.explanation).toMatch(/Not reachable/);
  });

  it("reports already met", () => {
    const r = planFuture(input, { categoryId: "t", count: 1, possibleEach: 10, target: 70 });
    expect(r.alreadyMet).toBe(true);
  });

  it("multiple assignments with alternatives", () => {
    const r = planFuture(input, { categoryId: "t", count: 3, possibleEach: 100, target: 90 });
    // tests avg = (80 + 3x)/400 → 0.6*avg*100 + 36 = 90 → avg = 90% → x = (360-80)/3 = 93.33
    expect(r.requiredPct!).toBeCloseTo(280 / 3, 3);
    expect(r.alternatives.length).toBeGreaterThan(0);
    const at100 = r.alternatives.find((a) => a.first === 100)!;
    expect(at100.rest!).toBeCloseTo(90, 2);
  });

  it("solveUniform honours letter rounding", () => {
    const p = prepareCourse({ course: course({ letterRounding: 0 }), categories: [cat("t", 100)], assignments: [asg("t", 0, 100, { id: "z" })], scale });
    const r = solveUniform(p, ["z"], 90, 100, 1e-6);
    expect(r.requiredPct!).toBeCloseTo(89.5, 4);
  });
});

describe("monte carlo", () => {
  const input = { course: course(), categories: cats, assignments: as, scale };

  it("is reproducible with a seed", () => {
    const g = [{ categoryId: "t", count: 3, possible: 100, mean: 85, sd: 8 }];
    const a = runForecast(input, g, { seed: 7, runs: 2000, target: 85 })!;
    const b = runForecast(input, g, { seed: 7, runs: 2000, target: 85 })!;
    expect(a.median).toBe(b.median);
    expect(a.probTarget).toBe(b.probTarget);
    expect(a.histogram.reduce((s, h) => s + h.count, 0)).toBe(2000);
  });

  it("zero variance collapses to a deterministic grade", () => {
    const r = runForecast(input, [{ categoryId: "t", count: 1, possible: 100, mean: 100, sd: 0 }], { runs: 200 })!;
    expect(r.median).toBeCloseTo(0.6 * 90 + 36, 8);
    expect(r.p5).toBeCloseTo(r.p95, 8);
  });

  it("quantiles are ordered and within best/worst", () => {
    const r = runForecast(input, [{ categoryId: "t", count: 4, possible: 50, mean: 80, sd: 15 }], { runs: 3000 })!;
    expect(r.p5).toBeLessThanOrEqual(r.p25);
    expect(r.p25).toBeLessThanOrEqual(r.median);
    expect(r.median).toBeLessThanOrEqual(r.p75);
    expect(r.worst!).toBeLessThanOrEqual(r.median);
    expect(r.best!).toBeGreaterThanOrEqual(r.median);
  });

  it("prng outputs in [0,1)", () => {
    const r = mulberry32(1);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("returns null without future assignments", () => {
    expect(runForecast(input, [])).toBeNull();
  });
});

describe("gpa", () => {
  it("unweighted and weighted with credits", () => {
    const r = computeGpa(
      [
        { letter: "A", credits: 5, weighted: true, include: true },
        { letter: "B", credits: 5, weighted: false, include: true },
        { letter: "C", credits: 5, weighted: false, include: false },
        { letter: null, credits: 5, weighted: false, include: true },
      ],
      DEFAULT_GPA,
    );
    expect(r.unweighted).toBeCloseTo(3.5, 10);
    expect(r.weighted).toBeCloseTo(4, 10);
    expect(r.counted).toBe(2);
  });
  it("plus/minus scale and cap", () => {
    const r = computeGpa([{ letter: "A-", credits: 1, weighted: true, include: true }], { ...DEFAULT_GPA, scale: PLUS_MINUS_GPA, weightedCap: 4.5 });
    expect(r.unweighted).toBeCloseTo(3.7, 10);
    expect(r.weighted).toBeCloseTo(4.5, 10);
  });
  it("D does not get honors bonus when min is 2", () => {
    const r = computeGpa([{ letter: "D", credits: 1, weighted: true, include: true }], { ...DEFAULT_GPA, bonusMinPoints: 2 });
    expect(r.weighted).toBe(1);
  });
});

describe("history reconstruction", () => {
  it("builds a cumulative series by due date", () => {
    const list = [asg("t", 50, 100, { dueDate: "2026-09-01" }), asg("t", 100, 100, { dueDate: "2026-09-10" }), asg("t", 90, 100)];
    const tl = reconstructTimeline({ course: course(), categories: [cat("t", 100)], assignments: list, scale });
    expect(tl).toEqual([
      { date: "2026-09-01", percent: 50 },
      { date: "2026-09-10", percent: 75 },
    ]);
  });
});
