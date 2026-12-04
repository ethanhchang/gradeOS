"use client";
import { useMemo } from "react";
import type { Assignment, Category, Course, GradingScale, Scenario, Workspace } from "@/types/domain";
import { calculateCourse, buildEffective, resolveConfig, type CourseResult, type EffectiveAssignment } from "@/lib/calculations";
import { DEFAULT_SCALE } from "@/lib/calculations/letter-grade";
import { computeGpa, type GpaResult } from "@/lib/calculations/gpa";
import { reconstructTimeline, type TimelinePoint } from "@/lib/calculations/history";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import type { AppSettings } from "@/types/domain";

export interface CourseView {
  course: Course;
  scale: GradingScale;
  categories: Category[];
  assignments: Assignment[];
  effective: EffectiveAssignment[];
  result: CourseResult;
  actual: CourseResult;
  target: number;
  hasWhatIf: boolean;
}

export interface Gradebook {
  ws: Workspace;
  settings: AppSettings;
  scenario: Scenario | null;
  courses: CourseView[];
  byId: Map<string, CourseView>;
  gpa: GpaResult;
  gpaActual: GpaResult;
}

export function scaleFor(ws: Workspace, settings: AppSettings, course: Course): GradingScale {
  return ws.scales.find((s) => s.id === course.scaleId) ?? ws.scales.find((s) => s.id === settings.defaultScaleId) ?? DEFAULT_SCALE;
}

export function computeGradebook(ws: Workspace, settings: AppSettings): Omit<Gradebook, "ws" | "settings"> {
  const scenario = ws.scenarios.find((s) => s.id === ws.activeScenarioId) ?? null;
  const catsByCourse = new Map<string, Category[]>();
  for (const c of ws.categories) {
    const l = catsByCourse.get(c.courseId) ?? [];
    l.push(c);
    catsByCourse.set(c.courseId, l);
  }
  const asgByCourse = new Map<string, Assignment[]>();
  for (const a of ws.assignments) {
    const l = asgByCourse.get(a.courseId) ?? [];
    l.push(a);
    asgByCourse.set(a.courseId, l);
  }
  const courses: CourseView[] = [...ws.courses].sort((a, b) => a.sortOrder - b.sortOrder).map((course) => {
    const scale = scaleFor(ws, settings, course);
    const categories = (catsByCourse.get(course.id) ?? []).sort((a, b) => a.sortOrder - b.sortOrder);
    const assignments = asgByCourse.get(course.id) ?? [];
    const input = { course, categories, assignments, scale };
    const actual = calculateCourse({ ...input, scenario: null });
    const result = scenario ? calculateCourse({ ...input, scenario }) : actual;
    const effective = buildEffective({ ...input, scenario }, resolveConfig(course, scenario));
    const hasWhatIf = !!scenario && (scenario.hypotheticals.some((h) => h.courseId === course.id) || assignments.some((a) => scenario.overrides[a.id]) || !!scenario.courseSettings[course.id]);
    const target = scenario?.targets[course.id] ?? ws.targets[course.id] ?? settings.defaultTarget;
    return { course, scale, categories, assignments, effective, result, actual, target, hasWhatIf };
  });
  const gpaOf = (pick: (c: CourseView) => CourseResult) =>
    computeGpa(courses.map((c) => ({ letter: pick(c).letter, credits: c.course.credits, weighted: c.course.gpaWeighted, include: c.course.includeInGpa })), settings.gpa);
  return { scenario, courses, byId: new Map(courses.map((c) => [c.course.id, c])), gpa: gpaOf((c) => c.result), gpaActual: gpaOf((c) => c.actual) };
}

export function useGradebook(): Gradebook {
  const ws = useWorkspace((s) => s.workspace);
  const settings = useSettings((s) => s.settings);
  const computed = useMemo(() => computeGradebook(ws, settings), [ws, settings]);
  return { ws, settings, ...computed };
}

export function useTimeline(view: CourseView | undefined): TimelinePoint[] {
  return useMemo(
    () => (view ? reconstructTimeline({ course: view.course, categories: view.categories, assignments: view.assignments, scale: view.scale }) : []),
    [view?.course, view?.categories, view?.assignments, view?.scale], // eslint-disable-line react-hooks/exhaustive-deps
  );
}
