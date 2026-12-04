/**
 * Demo workspace — clearly labelled sample data for exploring GradeOS.
 * Generated deterministically; none of it is real student data.
 */
import type { Workspace } from "@/types/domain";
import { mulberry32 } from "@/lib/calculations/monte-carlo";
import { DEFAULT_SCALE } from "@/lib/calculations/letter-grade";
import { emptyWorkspace } from "@/lib/defaults";
import { mergeImport, snapshotOf } from "@/lib/import/merge";
import { finalizeReport } from "@/lib/import/score";
import { EMPTY_FLAGS, type ParsedCourse } from "@/lib/import/types";
import { uid } from "@/lib/utilities/id";

interface CatSpec { name: string; weight: number | null; n: number; possible: number[]; mean: number; sd: number; drop?: number }
interface CourseSpec { name: string; teacher: string; period: string; model?: "weighted" | "points"; cats: CatSpec[] }

const SPECS: CourseSpec[] = [
  { name: "AP Calculus BC", teacher: "Mr. Okafor", period: "1", cats: [
    { name: "Tests", weight: 60, n: 4, possible: [100], mean: 88, sd: 7 },
    { name: "Quizzes", weight: 25, n: 6, possible: [20, 25], mean: 90, sd: 8, drop: 1 },
    { name: "Homework", weight: 15, n: 12, possible: [10], mean: 96, sd: 6 },
  ] },
  { name: "AP English Language", teacher: "Ms. Lindqvist", period: "2", cats: [
    { name: "Essays", weight: 50, n: 4, possible: [50, 100], mean: 86, sd: 6 },
    { name: "Timed Writes", weight: 30, n: 5, possible: [9], mean: 80, sd: 10 },
    { name: "Participation", weight: 20, n: 8, possible: [5], mean: 98, sd: 4 },
  ] },
  { name: "Honors Chemistry", teacher: "Dr. Huang", period: "3", cats: [
    { name: "Assessments", weight: 55, n: 4, possible: [80, 100], mean: 83, sd: 8 },
    { name: "Labs", weight: 30, n: 6, possible: [25], mean: 92, sd: 6 },
    { name: "Classwork", weight: 15, n: 9, possible: [10], mean: 94, sd: 9 },
  ] },
  { name: "US History", teacher: "Mrs. Patel", period: "4", model: "points", cats: [
    { name: "Unit Tests", weight: null, n: 3, possible: [100], mean: 85, sd: 6 },
    { name: "Projects", weight: null, n: 2, possible: [150], mean: 91, sd: 5 },
    { name: "Homework", weight: null, n: 10, possible: [10, 15], mean: 88, sd: 12 },
  ] },
  { name: "Spanish 3", teacher: "Sra. Morales", period: "5", cats: [
    { name: "Exams", weight: 40, n: 3, possible: [100], mean: 79, sd: 8 },
    { name: "Quizzes", weight: 30, n: 6, possible: [30], mean: 82, sd: 9 },
    { name: "Homework", weight: 20, n: 10, possible: [10], mean: 90, sd: 10 },
    { name: "Final Exam", weight: 10, n: 0, possible: [100], mean: 0, sd: 0 },
  ] },
  { name: "Physics Honors", teacher: "Mr. Castellanos", period: "6", cats: [
    { name: "Tests", weight: 50, n: 3, possible: [60], mean: 90, sd: 6 },
    { name: "Labs", weight: 35, n: 5, possible: [20], mean: 93, sd: 5 },
    { name: "Homework", weight: 15, n: 10, possible: [5], mean: 95, sd: 8 },
  ] },
];

const LABELS: Record<string, (i: number) => string> = {
  Tests: (i) => `Unit ${i + 1} Test`, Quizzes: (i) => `Quiz ${i + 1}`, Homework: (i) => `HW ${i + 1}`,
  Essays: (i) => ["Rhetorical Analysis", "Argument Essay", "Synthesis Essay", "Personal Narrative"][i] ?? `Essay ${i + 1}`,
  "Timed Writes": (i) => `Timed Write ${i + 1}`, Participation: (i) => `Seminar ${i + 1}`,
  Assessments: (i) => `Chapter ${i + 2} Assessment`, Labs: (i) => `Lab ${i + 1}`, Classwork: (i) => `Worksheet ${i + 1}`,
  "Unit Tests": (i) => `Unit ${i + 1} Exam`, Projects: (i) => ["Primary Source Project", "Civil War DBQ"][i] ?? `Project ${i + 1}`,
  Exams: (i) => `Capítulo ${i + 1} Examen`,
};

export function buildDemoWorkspace(today = new Date("2026-12-04T12:00:00Z")): Workspace {
  const rand = mulberry32(2026);
  const gauss = () => {
    let u = 0, v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const start = new Date("2026-08-17T12:00:00Z").getTime();
  const span = today.getTime() - start;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

  const courses: ParsedCourse[] = SPECS.map((cs) => ({
    name: cs.name, teacher: cs.teacher, period: cs.period, gradingPeriod: "Semester 1", model: cs.model,
    categories: cs.cats.map((k) => ({
      name: k.name, weight: k.weight, dropLowest: k.drop,
      assignments: Array.from({ length: k.n }, (_, i) => {
        const possible = k.possible[i % k.possible.length]!;
        const pct = Math.max(35, Math.min(102, k.mean + k.sd * gauss()));
        const due = start + ((i + 0.5 + rand() * 0.4) / (k.n + 0.6)) * span;
        const roll = rand();
        const missing = k.name.match(/Homework|Classwork/) && roll < 0.06;
        const ungraded = i === k.n - 1 && roll > 0.7;
        return {
          name: (LABELS[k.name] ?? ((j: number) => `${k.name} ${j + 1}`))(i),
          dueDate: iso(due),
          earned: missing || ungraded ? null : Math.round((pct / 100) * possible * 2) / 2,
          possible,
          flags: { ...EMPTY_FLAGS, missing: !!missing, turnedIn: ungraded },
          scoreText: missing ? "M" : undefined,
        };
      }),
    })),
  }));

  const report = finalizeReport("demo", "demo", courses, []);
  const base = emptyWorkspace();
  const { workspace: ws } = mergeImport(base, report, "demo", { mode: "replace", now: today.toISOString() });
  ws.isDemo = true;
  ws.student = { id: ws.student.id, displayName: "Demo Student", school: "Sample High School", grade: "11" };

  // History: snapshots every two weeks computed from assignments due by that date.
  ws.snapshots = [];
  for (let t = start + 14 * 864e5; t <= today.getTime(); t += 14 * 864e5) {
    const cutoff = iso(t);
    const sub = { ...ws, assignments: ws.assignments.filter((a) => (a.dueDate ?? "") <= cutoff) };
    for (const c of ws.courses) {
      const snap = snapshotOf(sub, c, DEFAULT_SCALE, new Date(t).toISOString(), "import");
      if (snap.percent != null) ws.snapshots.push(snap);
    }
  }
  for (const c of ws.courses) ws.snapshots.push(snapshotOf(ws, c, DEFAULT_SCALE, today.toISOString(), "import"));

  // Targets and an example scenario.
  for (const c of ws.courses) ws.targets[c.id] = 90;
  const calc = ws.courses[0]!;
  const tests = ws.categories.find((k) => k.courseId === calc.id && k.name === "Tests")!;
  const spanish = ws.courses.find((c) => c.name === "Spanish 3")!;
  const final = ws.categories.find((k) => k.courseId === spanish.id && k.name === "Final Exam")!;
  const now = today.toISOString();
  ws.scenarios = [
    {
      id: uid("scn"), name: "Expected finals", description: "Example scenario included with demo data", overrides: {}, targets: {}, courseSettings: {},
      createdAt: now, updatedAt: now,
      hypotheticals: [
        { id: uid("hyp"), courseId: calc.id, categoryId: tests.id, name: "Unit 5 Test", type: "test", earned: 88, possible: 100, multiplier: 1, enabled: true, createdAt: now },
        { id: uid("hyp"), courseId: calc.id, categoryId: tests.id, name: "Semester Final", type: "final", earned: 90, possible: 100, multiplier: 1, enabled: true, createdAt: now },
        { id: uid("hyp"), courseId: spanish.id, categoryId: final.id, name: "Final Exam", type: "final", earned: 85, possible: 100, multiplier: 1, enabled: true, createdAt: now },
      ],
    },
  ];
  ws.activeScenarioId = null;
  ws.sync = { status: "ok", lastSyncedAt: now, lastImportOrigin: "demo", message: "Demo data loaded" };
  return ws;
}
