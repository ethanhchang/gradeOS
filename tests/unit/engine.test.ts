import { describe, expect, it } from "vitest";
import { calculateCourse } from "@/lib/calculations/engine";
import { asg, cat, course, scale, scenario } from "../fixtures";

const run = (c: ReturnType<typeof course>, cats: ReturnType<typeof cat>[], as: ReturnType<typeof asg>[], s?: ReturnType<typeof scenario>) =>
  calculateCourse({ course: c, categories: cats, assignments: as, scenario: s, scale });

describe("weighted categories (Model A)", () => {
  it("computes Σ avg × weight", () => {
    const r = run(course(), [cat("t", 60), cat("h", 40)], [asg("t", 80, 100), asg("h", 18, 20), asg("h", 10, 10)]);
    // tests 80%, hw 28/30 = 93.333%
    expect(r.percent).toBeCloseTo(0.6 * 80 + 0.4 * (28 / 30) * 100, 10);
    expect(r.letter).toBe("B"); // 85.33 → B
  });

  it("category average is Σearned/Σpossible, not mean of percents", () => {
    const r = run(course(), [cat("t", 100)], [asg("t", 1, 2), asg("t", 100, 100)]);
    expect(r.percent).toBeCloseTo((101 / 102) * 100, 10);
  });

  it("normalizes weights when categories are empty", () => {
    const r = run(course(), [cat("t", 50), cat("h", 30), cat("f", 20)], [asg("t", 90, 100), asg("h", 70, 100)]);
    expect(r.percent).toBeCloseTo((90 * 50 + 70 * 30) / 80, 10);
    expect(r.warnings.some((w) => w.includes("redistributed"))).toBe(true);
  });

  it("raw policy does not renormalize", () => {
    const r = run(course({ weightPolicy: "raw" }), [cat("t", 50), cat("h", 30), cat("f", 20)], [asg("t", 90, 100), asg("h", 70, 100)]);
    expect(r.percent).toBeCloseTo(0.5 * 90 + 0.3 * 70, 10);
  });

  it("warns and normalizes when weights do not sum to 100", () => {
    const r = run(course(), [cat("t", 30), cat("h", 30)], [asg("t", 90, 100), asg("h", 60, 100)]);
    expect(r.percent).toBeCloseTo(75, 10);
    expect(r.warnings[0]).toMatch(/sum to 60%/);
  });

  it("category contributions sum to overall", () => {
    const r = run(course(), [cat("t", 70), cat("h", 30)], [asg("t", 45, 50), asg("h", 9, 10)]);
    const sum = r.categories.reduce((s, c) => s + c.contribution, 0);
    expect(sum).toBeCloseTo(r.percent!, 10);
  });

  it("zero-weight categories never count", () => {
    const r = run(course(), [cat("t", 100), cat("p", 0)], [asg("t", 90, 100), asg("p", 0, 100)]);
    expect(r.percent).toBeCloseTo(90, 10);
  });

  it("all zero weights yields null with a warning, not an invented policy", () => {
    const r = run(course(), [cat("t", 0)], [asg("t", 90, 100)]);
    expect(r.percent).toBeNull();
    expect(r.warnings.join(" ")).toMatch(/weights are 0/);
  });

  it("empty course yields null", () => {
    expect(run(course(), [cat("t", 100)], []).percent).toBeNull();
  });

  it("excluded categories do not count", () => {
    const r = run(course(), [cat("t", 50), cat("x", 50, { excluded: true })], [asg("t", 80, 100), asg("x", 0, 100)]);
    expect(r.percent).toBeCloseTo(80, 10);
  });

  it("extra-credit category adds on top", () => {
    const r = run(course(), [cat("t", 100), cat("ec", 5, { extraCredit: true })], [asg("t", 80, 100), asg("ec", 10, 10)]);
    expect(r.percent).toBeCloseTo(85, 10);
  });
});

describe("total points (Model B)", () => {
  it("computes Σearned/Σpossible ignoring weights", () => {
    const r = run(course({ model: "points" }), [cat("t", 90), cat("h", 10)], [asg("t", 80, 100), asg("h", 20, 20)]);
    expect(r.percent).toBeCloseTo((100 / 120) * 100, 10);
    expect(r.totalEarned).toBe(100);
    expect(r.totalPossible).toBe(120);
  });

  it("contributions sum to overall", () => {
    const r = run(course({ model: "points" }), [cat("t", 0), cat("h", 0)], [asg("t", 70, 100), asg("h", 15, 20)]);
    expect(r.categories.reduce((s, c) => s + c.contribution, 0)).toBeCloseTo(r.percent!, 10);
  });

  it("extra-credit category adds earned only", () => {
    const r = run(course({ model: "points" }), [cat("t", 0), cat("ec", 0, { extraCredit: true })], [asg("t", 80, 100), asg("ec", 5, 10)]);
    expect(r.percent).toBeCloseTo(85, 10);
  });

  it("zero possible returns null", () => {
    expect(run(course({ model: "points" }), [cat("t", 0)], [asg("t", null, 10)]).percent).toBeNull();
  });
});

describe("missing / ungraded / exempt", () => {
  it("missing without score is excluded by default", () => {
    const r = run(course(), [cat("t", 100)], [asg("t", 90, 100), asg("t", null, 100, { flags: { missing: true, late: false, incomplete: false, exempt: false, dropped: false, turnedIn: false } })]);
    expect(r.percent).toBeCloseTo(90, 10);
    expect(r.missingCount).toBe(1);
  });

  it("missing counts as zero only when policy says so", () => {
    const r = run(course({ missingPolicy: "zero" }), [cat("t", 100)], [asg("t", 90, 100), asg("t", null, 100, { flags: { missing: true, late: false, incomplete: false, exempt: false, dropped: false, turnedIn: false } })]);
    expect(r.percent).toBeCloseTo(45, 10);
  });

  it("ungraded assignments never count", () => {
    const r = run(course({ missingPolicy: "zero" }), [cat("t", 100)], [asg("t", 90, 100), asg("t", null, 100)]);
    expect(r.percent).toBeCloseTo(90, 10);
  });

  it("exempt, dropped-by-teacher and excluded assignments do not count", () => {
    const f = { missing: false, late: false, incomplete: false, exempt: false, dropped: false, turnedIn: false };
    const r = run(course(), [cat("t", 100)], [
      asg("t", 90, 100),
      asg("t", 0, 100, { flags: { ...f, exempt: true } }),
      asg("t", 0, 100, { flags: { ...f, dropped: true } }),
      asg("t", 0, 100, { excluded: true }),
    ]);
    expect(r.percent).toBeCloseTo(90, 10);
  });
});

describe("extra credit & edge values", () => {
  it("scores above possible are allowed", () => {
    const r = run(course(), [cat("t", 100)], [asg("t", 22, 20)]);
    expect(r.percent).toBeCloseTo(110, 10);
  });

  it("zero-possible assignment with points is category extra credit", () => {
    const r = run(course(), [cat("t", 50), cat("h", 50)], [asg("t", 80, 100), asg("t", 5, 0), asg("h", 90, 100)]);
    expect(r.categories[0]!.percent).toBeCloseTo(85, 10);
    expect(r.percent).toBeCloseTo(87.5, 10);
  });

  it("zero-point assignment with zero earned has no effect", () => {
    const r = run(course(), [cat("t", 100)], [asg("t", 80, 100), asg("t", 0, 0)]);
    expect(r.percent).toBeCloseTo(80, 10);
  });

  it("invalid inputs are ignored with a warning", () => {
    const r = run(course(), [cat("t", 100)], [asg("t", 80, 100), asg("t", -5, 10), asg("t", 5, -10), asg("t", NaN, 10)]);
    expect(r.percent).toBeCloseTo(80, 10);
    expect(r.warnings.join(" ")).toMatch(/invalid/);
  });

  it("unknown categories are reported", () => {
    const r = run(course(), [cat("t", 100)], [asg("t", 80, 100), asg("zzz", 0, 100)]);
    expect(r.percent).toBeCloseTo(80, 10);
    expect(r.warnings.join(" ")).toMatch(/unknown category/);
  });

  it("multipliers weight assignments", () => {
    const r = run(course(), [cat("t", 100)], [asg("t", 50, 100, { multiplier: 3 }), asg("t", 100, 100)]);
    expect(r.percent).toBeCloseTo((150 + 100) / 400 * 100, 10);
  });
});

describe("dropped lowest", () => {
  it("drops the lowest percentage", () => {
    const r = run(course(), [cat("q", 100, { dropLowest: 1 })], [asg("q", 5, 10, { id: "low" }), asg("q", 9, 10), asg("q", 18, 20)]);
    expect(r.percent).toBeCloseTo((27 / 30) * 100, 10);
    expect(r.categories[0]!.droppedIds).toEqual(["low"]);
  });

  it("always keeps at least one score", () => {
    const r = run(course(), [cat("q", 100, { dropLowest: 5 })], [asg("q", 5, 10), asg("q", 9, 10)]);
    expect(r.percent).toBeCloseTo(90, 10);
  });

  it("optimal drop can differ from lowest percent", () => {
    // dropping the 0/1 (lowest %) gives 50/100=50%; dropping 50/100 gives 0/1... check heavier case
    const items = [asg("q", 80, 100, { id: "big" }), asg("q", 1, 2, { id: "small" }), asg("q", 10, 10, { id: "p" })];
    const lowest = run(course({ dropMode: "lowest-percent" }), [cat("q", 100, { dropLowest: 1 })], items);
    const optimal = run(course({ dropMode: "optimal" }), [cat("q", 100, { dropLowest: 1 })], items);
    // lowest-percent drops 'small' (50%) → 90/110 = 81.8%; optimal drops 'big' → 11/12 = 91.67%
    expect(lowest.percent).toBeCloseTo((90 / 110) * 100, 8);
    expect(optimal.percent).toBeCloseTo((11 / 12) * 100, 8);
  });

  it("ungraded items are never dropped", () => {
    const r = run(course(), [cat("q", 100, { dropLowest: 1 })], [asg("q", null, 10), asg("q", 9, 10), asg("q", 6, 10)]);
    expect(r.percent).toBeCloseTo(90, 10);
  });
});

describe("what-if overrides & hypotheticals", () => {
  const cats = [cat("t", 60), cat("h", 40)];
  const base = [asg("t", 70, 100, { id: "t1" }), asg("h", 20, 20, { id: "h1" })];

  it("overrides change the result but not the actual data", () => {
    const s = scenario({ overrides: { t1: { assignmentId: "t1", earned: 100 } } });
    const before = JSON.stringify(base);
    const r = run(course(), cats, base, s);
    expect(r.percent).toBeCloseTo(100, 10);
    expect(JSON.stringify(base)).toBe(before);
  });

  it("override with null clears a score", () => {
    const s = scenario({ overrides: { t1: { assignmentId: "t1", earned: null } } });
    expect(run(course(), cats, base, s).percent).toBeCloseTo(100, 10);
  });

  it("override possible points", () => {
    const s = scenario({ overrides: { t1: { assignmentId: "t1", possible: 70 } } });
    expect(run(course(), cats, base, s).percent).toBeCloseTo(100, 10);
  });

  it("override can score a missing assignment", () => {
    const f = { missing: true, late: false, incomplete: false, exempt: false, dropped: false, turnedIn: false };
    const as = [...base, asg("t", null, 100, { id: "m", flags: f })];
    const s = scenario({ overrides: { m: { assignmentId: "m", earned: 50 } } });
    const r = run(course(), cats, as, s);
    expect(r.categories[0]!.percent).toBeCloseTo(60, 10);
  });

  it("hypothetical assignments count when enabled", () => {
    const s = scenario({ hypotheticals: [{ id: "h", courseId: "c1", categoryId: "t", name: "Test 2", type: "test", earned: 90, possible: 100, multiplier: 1, enabled: true, createdAt: "" }] });
    const r = run(course(), cats, base, s);
    expect(r.categories[0]!.percent).toBeCloseTo(80, 10);
    expect(r.percent).toBeCloseTo(0.6 * 80 + 40, 10);
  });

  it("disabled hypotheticals are ignored", () => {
    const s = scenario({ hypotheticals: [{ id: "h", courseId: "c1", categoryId: "t", name: "T", type: "test", earned: 0, possible: 100, multiplier: 1, enabled: false, createdAt: "" }] });
    expect(run(course(), cats, base, s).percent).toBeCloseTo(0.6 * 70 + 40, 10);
  });

  it("hypotheticals for other courses are ignored", () => {
    const s = scenario({ hypotheticals: [{ id: "h", courseId: "other", categoryId: "t", name: "T", type: "test", earned: 0, possible: 100, multiplier: 1, enabled: true, createdAt: "" }] });
    expect(run(course(), cats, base, s).percent).toBeCloseTo(0.6 * 70 + 40, 10);
  });

  it("scenario course settings can switch model", () => {
    const s = scenario({ courseSettings: { c1: { model: "points" } } });
    expect(run(course(), cats, base, s).percent).toBeCloseTo((90 / 120) * 100, 10);
  });
});

describe("rounding before letter lookup", () => {
  it("no rounding by default", () => {
    const r = run(course(), [cat("t", 100)], [asg("t", 89.996, 100)]);
    expect(r.letter).toBe("B+");
  });
  it("rounds to 2 decimals when configured", () => {
    const r = run(course({ letterRounding: 2 }), [cat("t", 100)], [asg("t", 89.996, 100)]);
    expect(r.letter).toBe("A-");
  });
  it("rounds to integer when configured", () => {
    const r = run(course({ letterRounding: 0 }), [cat("t", 100)], [asg("t", 92.5, 100)]);
    expect(r.letter).toBe("A");
  });
});

describe("performance", () => {
  it("evaluates a typical course in well under 10ms", () => {
    const cats = [cat("t", 40), cat("q", 20), cat("h", 20), cat("l", 20, { dropLowest: 1 })];
    const as = Array.from({ length: 80 }, (_, i) => asg(["t", "q", "h", "l"][i % 4]!, (i * 7) % 20, 20));
    run(course(), cats, as);
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) run(course(), cats, as);
    expect((performance.now() - t0) / 100).toBeLessThan(10);
  });
});
