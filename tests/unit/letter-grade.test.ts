import { describe, expect, it } from "vitest";
import { DEFAULT_SCALE, letterFor, letterFamily, letterModifier, nextBoundaryAbove, roundTo, validateScale, minForLetter } from "@/lib/calculations/letter-grade";

describe("letter grades", () => {
  it.each([
    [100, "A"], [93, "A"], [92.99, "A-"], [90, "A-"], [89.99, "B+"], [87, "B+"], [83, "B"], [80, "B-"],
    [79.999, "C+"], [77, "C+"], [73, "C"], [70, "C-"], [69.99, "D"], [60, "D"], [59.99, "F"], [0, "F"], [115, "A"],
  ])("%s → %s", (p, l) => expect(letterFor(p, DEFAULT_SCALE)).toBe(l));

  it("null for null/NaN", () => {
    expect(letterFor(null, DEFAULT_SCALE)).toBeNull();
    expect(letterFor(NaN, DEFAULT_SCALE)).toBeNull();
  });

  it("negative percentages fall to the lowest tier", () => {
    expect(letterFor(-5, DEFAULT_SCALE)).toBe("F");
  });

  it("roundTo handles float noise and half-up", () => {
    expect(roundTo(89.995, 2)).toBe(90);
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(roundTo(92.5, 0)).toBe(93);
    expect(roundTo(-1.5, 0)).toBe(-2);
  });

  it("families & modifiers", () => {
    expect(letterFamily("B+")).toBe("B");
    expect(letterModifier("B+")).toBe(1);
    expect(letterModifier("A-")).toBe(-1);
    expect(letterFamily("Z")).toBeNull();
  });

  it("next boundary", () => {
    expect(nextBoundaryAbove(88, DEFAULT_SCALE)?.letter).toBe("A-");
    expect(nextBoundaryAbove(99, DEFAULT_SCALE)).toBeNull();
    expect(minForLetter("B+", DEFAULT_SCALE)).toBe(87);
  });

  it("validates scales", () => {
    expect(validateScale(DEFAULT_SCALE)).toEqual([]);
    expect(validateScale({ id: "x", name: "x", tiers: [{ letter: "A", min: 90 }, { letter: "A", min: 90 }] }).length).toBeGreaterThan(0);
  });
});
