import type { PrismaClient } from "@prisma/client";
import type { AppSettings, Workspace } from "@/types/domain";
import { hash } from "@/lib/utilities/id";

/** Persist the full local workspace into normalized tables (single local student). */
export async function saveWorkspace(db: PrismaClient, ws: Workspace, settings: AppSettings): Promise<void> {
  const sid = ws.student.id;
  const courseIds = new Set(ws.courses.map((c) => c.id));
  const assignmentIds = new Set(ws.assignments.map((a) => a.id));
  const periodIds = new Set(ws.gradingPeriods.map((p) => p.id));
  const scaleIds = new Set(ws.scales.map((s) => s.id));

  const seen = new Set<string>();
  const dedupe = (courseId: string, a: Workspace["assignments"][number]) => {
    let key = a.source.sourceId ? `src:${a.source.sourceId}` : `h:${hash(`${a.categoryId}|${a.name}|${a.dueDate ?? ""}|${a.possible}`)}`;
    if (seen.has(`${courseId}|${key}`)) key = `${key}:${a.id}`;
    seen.add(`${courseId}|${key}`);
    return key;
  };
  const date = (s?: string) => (s ? new Date(s) : null);

  await db.$transaction([
    db.student.deleteMany({ where: { id: { not: sid } } }),
    db.student.upsert({
      where: { id: sid },
      create: { id: sid },
      update: {},
    }),
    db.course.deleteMany({ where: { studentId: sid } }),
    db.gradingPeriod.deleteMany({ where: { studentId: sid } }),
    db.gradingScale.deleteMany({ where: { studentId: sid } }),
    db.scenario.deleteMany({ where: { studentId: sid } }),
    db.gradeSnapshot.deleteMany({ where: { studentId: sid } }),
    db.student.update({
      where: { id: sid },
      data: {
        displayName: ws.student.displayName ?? null,
        school: ws.student.school ?? null,
        grade: ws.student.grade ?? null,
        isDemo: ws.isDemo,
        lastSyncedAt: date(ws.sync.lastSyncedAt),
        syncStatus: ws.sync.status,
        syncMessage: ws.sync.message ?? null,
        lastOrigin: ws.sync.lastImportOrigin ?? null,
      },
    }),
    db.gradingPeriod.createMany({ data: ws.gradingPeriods.map((p) => ({ id: p.id, studentId: sid, name: p.name, startDate: p.startDate ?? null, endDate: p.endDate ?? null })) }),
    db.gradingScale.createMany({ data: ws.scales.map((s) => ({ id: s.id, studentId: sid, name: s.name, tiersJson: JSON.stringify(s.tiers) })) }),
    db.course.createMany({
      data: ws.courses.map((c) => ({
        id: c.id, studentId: sid, name: c.name, teacher: c.teacher ?? null, section: c.section ?? null, period: c.period ?? null, room: c.room ?? null,
        gradingPeriodId: c.gradingPeriodId && periodIds.has(c.gradingPeriodId) ? c.gradingPeriodId : null,
        scaleId: c.scaleId && scaleIds.has(c.scaleId) ? c.scaleId : null,
        model: c.model, weightPolicy: c.weightPolicy, missingPolicy: c.missingPolicy, dropMode: c.dropMode, letterRounding: c.letterRounding,
        reportedPercent: c.reported?.percent ?? null, reportedLetter: c.reported?.letter ?? null,
        credits: c.credits, gpaWeighted: c.gpaWeighted, includeInGpa: c.includeInGpa, sortOrder: c.sortOrder,
        targetPercent: ws.targets[c.id] ?? null,
        origin: c.source.origin, sourceId: c.source.sourceId ?? null, importedAt: date(c.source.importedAt),
      })),
    }),
    db.gradingCategory.createMany({
      data: ws.categories.filter((c) => courseIds.has(c.courseId)).map((c) => ({
        id: c.id, courseId: c.courseId, name: c.name, weight: c.weight, dropLowest: c.dropLowest, excluded: c.excluded, extraCredit: c.extraCredit, sortOrder: c.sortOrder,
      })),
    }),
    db.assignment.createMany({
      data: ws.assignments.filter((a) => courseIds.has(a.courseId)).map((a) => ({
        id: a.id, courseId: a.courseId, categoryId: a.categoryId,
        gradingPeriodId: a.gradingPeriodId && periodIds.has(a.gradingPeriodId) ? a.gradingPeriodId : null,
        name: a.name, dueDate: a.dueDate ?? null, assignedDate: a.assignedDate ?? null, earned: a.earned, possible: a.possible, multiplier: a.multiplier,
        excluded: a.excluded, missing: a.flags.missing, late: a.flags.late, incomplete: a.flags.incomplete, exempt: a.flags.exempt, dropped: a.flags.dropped, turnedIn: a.flags.turnedIn,
        scoreText: a.scoreText ?? null, comments: a.comments ?? null, origin: a.source.origin, sourceId: a.source.sourceId ?? null, importedAt: date(a.source.importedAt),
        dedupeKey: dedupe(a.courseId, a),
      })),
    }),
    db.scenario.createMany({
      data: ws.scenarios.map((s) => ({
        id: s.id, studentId: sid, name: s.name, description: s.description ?? null, targetsJson: JSON.stringify(s.targets),
        courseSettingsJson: JSON.stringify(s.courseSettings), isActive: ws.activeScenarioId === s.id,
        createdAt: new Date(s.createdAt || Date.now()), updatedAt: new Date(s.updatedAt || Date.now()),
      })),
    }),
    db.assignmentOverride.createMany({
      data: ws.scenarios.flatMap((s) =>
        Object.values(s.overrides).filter((o) => assignmentIds.has(o.assignmentId)).map((o) => ({
          scenarioId: s.id, assignmentId: o.assignmentId, earnedSet: o.earned !== undefined, earned: o.earned ?? null,
          possible: o.possible ?? null, excluded: o.excluded ?? null,
        })),
      ),
    }),
    db.scenarioAssignment.createMany({
      data: ws.scenarios.flatMap((s) => s.hypotheticals.map((h) => ({
        id: h.id, scenarioId: s.id, courseId: h.courseId, categoryId: h.categoryId, name: h.name, type: h.type, earned: h.earned, possible: h.possible,
        multiplier: h.multiplier, dueDate: h.dueDate ?? null, notes: h.notes ?? null, enabled: h.enabled, createdAt: new Date(h.createdAt || Date.now()),
      }))),
    }),
    db.gradeSnapshot.createMany({
      data: ws.snapshots.filter((s) => courseIds.has(s.courseId)).map((s) => ({
        id: s.id, studentId: sid, courseId: s.courseId, takenAt: new Date(s.takenAt), percent: s.percent, letter: s.letter,
        categoriesJson: JSON.stringify(s.categories), source: s.source,
      })),
    }),
    db.appSettings.upsert({
      where: { studentId: sid },
      create: { studentId: sid, json: JSON.stringify({ ...settings, __workspaceUpdatedAt: ws.updatedAt }) },
      update: { json: JSON.stringify({ ...settings, __workspaceUpdatedAt: ws.updatedAt }) },
    }),
  ]);
}

export async function loadWorkspace(db: PrismaClient): Promise<{ workspace: Workspace; settings: AppSettings } | null> {
  const student = await db.student.findFirst({
    include: {
      periods: true, scales: true, settings: true,
      courses: { orderBy: { sortOrder: "asc" }, include: { categories: { orderBy: { sortOrder: "asc" } }, assignments: true } },
      scenarios: { include: { overrides: true, assignments: true } },
      snapshots: { orderBy: { takenAt: "asc" } },
    },
  });
  if (!student || !student.settings) return null;
  const rawSettings = JSON.parse(student.settings.json) as AppSettings & { __workspaceUpdatedAt?: string };
  const { __workspaceUpdatedAt, ...settings } = rawSettings;
  const iso = (d: Date | null) => (d ? d.toISOString() : undefined);
  const u = <T,>(v: T | null): T | undefined => (v == null ? undefined : v);

  const targets: Record<string, number> = {};
  for (const c of student.courses) if (c.targetPercent != null) targets[c.id] = c.targetPercent;
  const active = student.scenarios.find((s) => s.isActive);

  const workspace: Workspace = {
    version: 1,
    student: { id: student.id, displayName: u(student.displayName), school: u(student.school), grade: u(student.grade) },
    isDemo: student.isDemo,
    gradingPeriods: student.periods.map((p) => ({ id: p.id, name: p.name, startDate: u(p.startDate), endDate: u(p.endDate) })),
    scales: student.scales.map((s) => ({ id: s.id, name: s.name, tiers: JSON.parse(s.tiersJson) })),
    courses: student.courses.map((c) => ({
      id: c.id, name: c.name, teacher: u(c.teacher), section: u(c.section), period: u(c.period), room: u(c.room), gradingPeriodId: u(c.gradingPeriodId),
      model: c.model as "weighted" | "points", weightPolicy: c.weightPolicy as "normalize" | "raw", missingPolicy: c.missingPolicy as "exclude" | "zero",
      dropMode: c.dropMode as "lowest-percent" | "optimal", scaleId: u(c.scaleId), letterRounding: c.letterRounding,
      reported: c.reportedPercent != null || c.reportedLetter ? { percent: u(c.reportedPercent), letter: u(c.reportedLetter) } : undefined,
      credits: c.credits, gpaWeighted: c.gpaWeighted, includeInGpa: c.includeInGpa, sortOrder: c.sortOrder,
      source: { origin: c.origin as Workspace["courses"][number]["source"]["origin"], sourceId: u(c.sourceId), importedAt: iso(c.importedAt) },
    })),
    categories: student.courses.flatMap((c) => c.categories.map((k) => ({
      id: k.id, courseId: k.courseId, name: k.name, weight: k.weight, dropLowest: k.dropLowest, excluded: k.excluded, extraCredit: k.extraCredit, sortOrder: k.sortOrder,
    }))),
    assignments: student.courses.flatMap((c) => c.assignments.map((a) => ({
      id: a.id, courseId: a.courseId, categoryId: a.categoryId, name: a.name, dueDate: u(a.dueDate), assignedDate: u(a.assignedDate),
      earned: a.earned, possible: a.possible, multiplier: a.multiplier, excluded: a.excluded,
      flags: { missing: a.missing, late: a.late, incomplete: a.incomplete, exempt: a.exempt, dropped: a.dropped, turnedIn: a.turnedIn },
      scoreText: u(a.scoreText), comments: u(a.comments), gradingPeriodId: u(a.gradingPeriodId),
      source: { origin: a.origin as Workspace["assignments"][number]["source"]["origin"], sourceId: u(a.sourceId), importedAt: iso(a.importedAt) },
    }))),
    scenarios: student.scenarios.map((s) => ({
      id: s.id, name: s.name, description: u(s.description), targets: JSON.parse(s.targetsJson), courseSettings: JSON.parse(s.courseSettingsJson),
      createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
      overrides: Object.fromEntries(s.overrides.map((o) => {
        const ov: Workspace["scenarios"][number]["overrides"][string] = { assignmentId: o.assignmentId };
        if (o.earnedSet) ov.earned = o.earned;
        if (o.possible != null) ov.possible = o.possible;
        if (o.excluded != null) ov.excluded = o.excluded;
        return [o.assignmentId, ov];
      })),
      hypotheticals: s.assignments.map((h) => ({
        id: h.id, courseId: h.courseId, categoryId: h.categoryId, name: h.name, type: h.type as "custom", earned: h.earned, possible: h.possible,
        multiplier: h.multiplier, dueDate: u(h.dueDate), notes: u(h.notes), enabled: h.enabled, createdAt: h.createdAt.toISOString(),
      })),
    })),
    snapshots: student.snapshots.map((s) => ({
      id: s.id, courseId: s.courseId, takenAt: s.takenAt.toISOString(), percent: s.percent, letter: s.letter,
      categories: JSON.parse(s.categoriesJson), source: s.source as "import" | "sync" | "manual",
    })),
    targets,
    activeScenarioId: active?.id ?? null,
    sync: {
      lastSyncedAt: iso(student.lastSyncedAt), status: student.syncStatus as Workspace["sync"]["status"],
      message: u(student.syncMessage), lastImportOrigin: u(student.lastOrigin) as Workspace["sync"]["lastImportOrigin"],
    },
    updatedAt: __workspaceUpdatedAt ?? student.updatedAt.toISOString(),
  };
  return { workspace, settings: settings as AppSettings };
}

export async function clearAll(db: PrismaClient) {
  await db.$transaction([db.rawImport.deleteMany(), db.syncSession.deleteMany(), db.student.deleteMany()]);
}

export async function storeRawImport(db: PrismaClient, studentId: string, kind: string, filename: string | undefined, content: string) {
  const exists = await db.student.findUnique({ where: { id: studentId } });
  if (!exists) return;
  await db.rawImport.create({ data: { studentId, kind, filename: filename ?? null, content: content.slice(0, 2_000_000) } });
}
