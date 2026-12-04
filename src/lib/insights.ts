/**
 * Descriptive insights derived only from imported data and the user's own
 * scenarios. No predictions, no fabricated changes.
 */
import type { CourseView } from "@/hooks/use-gradebook";
import { nextBoundaryAbove, boundaryBelow, letterFor } from "@/lib/calculations/letter-grade";
import { prepareCourse } from "@/lib/calculations/engine";
import type { Scenario } from "@/types/domain";

export type CategoryGroup = "Assessments" | "Homework" | "Classwork" | "Projects" | "Labs" | "Final exams" | "Participation" | "Other";

export function categoryGroup(name: string): CategoryGroup {
  const n = name.toLowerCase();
  if (/final/.test(n)) return "Final exams";
  if (/test|exam|assess|quiz|summative|timed/.test(n)) return "Assessments";
  if (/home\s*work|\bhw\b|practice|reading/.test(n)) return "Homework";
  if (/class\s*work|worksheet|formative|daily/.test(n)) return "Classwork";
  if (/project|essay|paper|presentation|writing/.test(n)) return "Projects";
  if (/lab/.test(n)) return "Labs";
  if (/particip|seminar|engagement/.test(n)) return "Participation";
  return "Other";
}

export function categoryPerformance(courses: CourseView[], which: "actual" | "result" = "actual") {
  const acc = new Map<CategoryGroup, { earned: number; possible: number; courses: Set<string> }>();
  for (const c of courses) {
    for (const k of c[which].categories) {
      if (k.excluded || k.possible <= 0) continue;
      const g = categoryGroup(k.name);
      const e = acc.get(g) ?? { earned: 0, possible: 0, courses: new Set<string>() };
      e.earned += k.earned;
      e.possible += k.possible;
      e.courses.add(c.course.name);
      acc.set(g, e);
    }
  }
  return [...acc.entries()]
    .map(([group, v]) => ({ group, percent: (v.earned / v.possible) * 100, courses: v.courses.size }))
    .sort((a, b) => b.percent - a.percent);
}

export interface Insight {
  id: string;
  tone: "info" | "positive" | "warning" | "critical";
  text: string;
  courseId?: string;
}

export function generateInsights(courses: CourseView[], scenario: Scenario | null): Insight[] {
  const out: Insight[] = [];
  const perf = categoryPerformance(courses);
  const a = perf.find((p) => p.group === "Assessments");
  const h = perf.find((p) => p.group === "Homework");
  if (a && h && Math.abs(a.percent - h.percent) >= 3) {
    const d = h.percent - a.percent;
    out.push({
      id: "assess-vs-hw", tone: d > 0 ? "warning" : "positive",
      text: `Your assessment average (${a.percent.toFixed(1)}%) is ${Math.abs(d).toFixed(1)} percentage points ${d > 0 ? "below" : "above"} your homework average (${h.percent.toFixed(1)}%).`,
    });
  }
  const missing = courses.reduce((s, c) => s + c.actual.missingCount, 0);
  if (missing > 0) {
    const where = courses.filter((c) => c.actual.missingCount > 0).map((c) => c.course.name);
    out.push({ id: "missing", tone: "critical", text: `${missing === 1 ? "One assignment currently has" : `${missing} assignments currently have`} missing scores (${where.slice(0, 3).join(", ")}${where.length > 3 ? "…" : ""}).` });
  }
  for (const c of courses) {
    const p = c.actual.percent;
    if (p == null) continue;
    const up = nextBoundaryAbove(p, c.scale);
    if (up && up.min - p <= 1) out.push({ id: `near-up-${c.course.id}`, tone: "positive", courseId: c.course.id, text: `${c.course.name} is ${(up.min - p).toFixed(2)} points from ${up.letter} (${up.min}%).` });
    const down = boundaryBelow(p, c.scale);
    if (down && p - down.min < 0.75) {
      out.push({ id: `near-down-${c.course.id}`, tone: "warning", courseId: c.course.id, text: `${c.course.name} is only ${(p - down.min).toFixed(2)} points above the ${down.letter} cutoff (${down.min}%).` });
    }
    const rep = c.course.reported?.percent;
    if (rep != null && Math.abs(rep - p) > 0.05) {
      out.push({ id: `mismatch-${c.course.id}`, tone: "warning", courseId: c.course.id, text: `GradeOS calculates ${p.toFixed(2)}% for ${c.course.name}, but Infinite Campus reported ${rep.toFixed(2)}%. Check the course's grading model, weights or missing-score policy.` });
    }
    if (c.actual.percent != null && c.actual.percent < c.target) {
      out.push({ id: `below-${c.course.id}`, tone: "info", courseId: c.course.id, text: `${c.course.name} is ${(c.target - c.actual.percent).toFixed(2)} points below your ${c.target}% target.` });
    }
  }
  if (scenario) {
    for (const c of courses) {
      if (!c.hasWhatIf) continue;
      if (c.result.letter !== c.actual.letter && c.result.letter && c.actual.letter) {
        out.push({ id: `scn-${c.course.id}`, tone: "info", courseId: c.course.id, text: `In “${scenario.name}”, ${c.course.name} moves from ${c.actual.letter} to ${c.result.letter} (${(c.result.percent ?? 0).toFixed(2)}%).` });
      }
      const next = scenario.hypotheticals.find((x) => x.courseId === c.course.id && x.enabled && x.possible > 0);
      if (next) {
        const prepared = prepareCourse({ course: c.course, categories: c.categories, assignments: c.assignments, scenario, scale: c.scale });
        const lo = letterFor(prepared.evaluateWith({ [next.id]: 0 }), c.scale, prepared.config.letterRounding);
        const hi = letterFor(prepared.evaluateWith({ [next.id]: 100 }), c.scale, prepared.config.letterRounding);
        if (lo && hi && lo !== hi) {
          out.push({ id: `cross-${next.id}`, tone: "info", courseId: c.course.id, text: `Your hypothetical “${next.name}” could move ${c.course.name} anywhere from ${lo} (0%) to ${hi} (100%) — it can cross a letter-grade boundary.` });
        }
      }
    }
  }
  const order = { critical: 0, warning: 1, info: 2, positive: 3 };
  return out.sort((x, y) => order[x.tone] - order[y.tone]).slice(0, 8);
}
