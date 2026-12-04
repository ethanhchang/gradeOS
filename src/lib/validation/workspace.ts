import { z } from "zod";

const id = z.string().min(1).max(128);
const finite = z.number().finite();
const text = (max = 300) => z.string().max(max);
const origin = z.enum(["import-html", "import-csv", "import-json", "sync", "manual", "demo"]);
const source = z.object({ origin, sourceId: text(200).optional(), importedAt: text(40).optional() });

export const flagsSchema = z.object({
  missing: z.boolean(), late: z.boolean(), incomplete: z.boolean(), exempt: z.boolean(), dropped: z.boolean(), turnedIn: z.boolean(),
});

export const scaleSchema = z.object({
  id, name: text(120), tiers: z.array(z.object({ letter: text(4).min(1), min: finite })).min(1).max(30),
});

export const courseSchema = z.object({
  id, name: text(200).min(1), teacher: text(120).optional(), section: text(60).optional(), period: text(30).optional(), room: text(60).optional(),
  gradingPeriodId: id.optional(),
  model: z.enum(["weighted", "points"]), weightPolicy: z.enum(["normalize", "raw"]), missingPolicy: z.enum(["exclude", "zero"]),
  dropMode: z.enum(["lowest-percent", "optimal"]), scaleId: id.optional(), letterRounding: z.number().int().min(0).max(4).nullable(),
  reported: z.object({ percent: finite.optional(), letter: text(4).optional() }).optional(),
  credits: finite.min(0).max(100), gpaWeighted: z.boolean(), includeInGpa: z.boolean(), sortOrder: z.number().int(), source,
});

export const categorySchema = z.object({
  id, courseId: id, name: text(120).min(1), weight: finite.min(0).max(1000), dropLowest: z.number().int().min(0).max(50),
  excluded: z.boolean(), extraCredit: z.boolean(), sortOrder: z.number().int(),
});

export const assignmentSchema = z.object({
  id, courseId: id, categoryId: id, name: text(300).min(1), dueDate: text(10).optional(), assignedDate: text(10).optional(),
  earned: finite.nullable(), possible: finite.min(0), multiplier: finite.min(0).max(100), excluded: z.boolean(), flags: flagsSchema,
  scoreText: text(40).optional(), comments: text(2000).optional(), gradingPeriodId: id.optional(), source,
});

export const hypotheticalSchema = z.object({
  id, courseId: id, categoryId: id, name: text(200).min(1),
  type: z.enum(["quiz", "test", "homework", "project", "lab", "final", "custom"]),
  earned: finite.min(0).nullable(), possible: finite.min(0), multiplier: finite.min(0).max(100), dueDate: text(10).optional(), notes: text(2000).optional(),
  enabled: z.boolean(), createdAt: text(40),
});

export const overrideSchema = z.object({
  assignmentId: id, earned: finite.min(0).nullable().optional(), possible: finite.min(0).optional(), excluded: z.boolean().optional(),
});

export const scenarioSchema = z.object({
  id, name: text(80).min(1), description: text(500).optional(),
  overrides: z.record(id, overrideSchema), hypotheticals: z.array(hypotheticalSchema).max(2000),
  targets: z.record(id, finite), courseSettings: z.record(id, z.object({
    model: z.enum(["weighted", "points"]).optional(), weightPolicy: z.enum(["normalize", "raw"]).optional(), missingPolicy: z.enum(["exclude", "zero"]).optional(),
  })),
  createdAt: text(40), updatedAt: text(40),
});

export const snapshotSchema = z.object({
  id, courseId: id, takenAt: text(40), percent: finite.nullable(), letter: text(4).nullable(),
  categories: z.array(z.object({ categoryId: id, name: text(120), percent: finite.nullable() })),
  source: z.enum(["import", "sync", "manual"]),
});

export const workspaceSchema = z.object({
  version: z.literal(1),
  student: z.object({ id, displayName: text(120).optional(), school: text(120).optional(), grade: text(20).optional() }),
  isDemo: z.boolean(),
  gradingPeriods: z.array(z.object({ id, name: text(120), startDate: text(10).optional(), endDate: text(10).optional() })).max(50),
  courses: z.array(courseSchema).max(100),
  categories: z.array(categorySchema).max(2000),
  assignments: z.array(assignmentSchema).max(20000),
  scales: z.array(scaleSchema).max(50),
  scenarios: z.array(scenarioSchema).max(200),
  snapshots: z.array(snapshotSchema).max(20000),
  targets: z.record(id, finite),
  activeScenarioId: id.nullable(),
  sync: z.object({
    lastSyncedAt: text(40).optional(), lastImportOrigin: origin.optional(),
    status: z.enum(["never", "ok", "failed", "expired"]), message: text(500).optional(),
  }),
  updatedAt: text(40),
});

export const settingsSchema = z.object({
  accent: z.enum(["indigo", "violet", "cyan", "emerald", "rose", "amber"]),
  defaultScaleId: id,
  gpa: z.object({
    scale: z.array(z.object({ letter: text(4), points: finite })).max(30),
    weightedBonus: finite, weightedCap: finite.nullable(), bonusMinPoints: finite,
  }),
  precision: z.number().int().min(0).max(4),
  sliderStep: finite.positive().max(25),
  sliderMax: finite.min(100).max(200),
  defaultTarget: finite.min(0).max(200),
  dashboardLayout: z.enum(["grid", "list"]),
  dashboardSections: z.object({ gpa: z.boolean(), distribution: z.boolean(), timeline: z.boolean(), categories: z.boolean(), insights: z.boolean() }),
  courseOrder: z.enum(["manual", "name", "grade-desc", "grade-asc", "period"]),
  motion: z.enum(["system", "reduce", "full"]),
  studentName: text(80),
});

export const persistedSchema = z.object({ workspace: workspaceSchema, settings: settingsSchema });
export type PersistedPayload = z.infer<typeof persistedSchema>;

/** Referential integrity checks beyond the shape. */
export function integrityErrors(ws: z.infer<typeof workspaceSchema>): string[] {
  const errs: string[] = [];
  const courseIds = new Set(ws.courses.map((c) => c.id));
  const catIds = new Map(ws.categories.map((c) => [c.id, c.courseId]));
  for (const c of ws.categories) if (!courseIds.has(c.courseId)) errs.push(`Category ${c.name} references a missing course.`);
  for (const a of ws.assignments) {
    if (!courseIds.has(a.courseId)) errs.push(`Assignment ${a.name} references a missing course.`);
    else if (catIds.get(a.categoryId) !== a.courseId) errs.push(`Assignment ${a.name} references a category outside its course.`);
  }
  const ids = new Set<string>();
  for (const a of ws.assignments) {
    if (ids.has(a.id)) errs.push(`Duplicate assignment id ${a.id}.`);
    ids.add(a.id);
  }
  return errs.slice(0, 50);
}
