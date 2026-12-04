import type { Assignment, Category, Course, Scenario } from "@/types/domain";
import { DEFAULT_SCALE } from "@/lib/calculations/letter-grade";

export const scale = DEFAULT_SCALE;

export function course(p: Partial<Course> = {}): Course {
  return {
    id: "c1", name: "Test", model: "weighted", weightPolicy: "normalize", missingPolicy: "exclude",
    dropMode: "lowest-percent", letterRounding: null, credits: 5, gpaWeighted: false, includeInGpa: true,
    sortOrder: 0, source: { origin: "manual" }, ...p,
  };
}

export function cat(id: string, weight: number, p: Partial<Category> = {}): Category {
  return { id, courseId: "c1", name: id, weight, dropLowest: 0, excluded: false, extraCredit: false, sortOrder: 0, ...p };
}

let n = 0;
export function asg(categoryId: string, earned: number | null, possible: number, p: Partial<Assignment> = {}): Assignment {
  return {
    id: p.id ?? `a${n++}`, courseId: "c1", categoryId, name: p.name ?? "A", earned, possible, multiplier: 1, excluded: false,
    flags: { missing: false, late: false, incomplete: false, exempt: false, dropped: false, turnedIn: false },
    source: { origin: "manual" }, ...p,
  };
}

export function scenario(p: Partial<Scenario> = {}): Scenario {
  return { id: "s1", name: "S", overrides: {}, hypotheticals: [], targets: {}, courseSettings: {}, createdAt: "", updatedAt: "", ...p };
}
