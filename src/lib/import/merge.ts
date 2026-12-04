import type { Assignment, Category, Course, DataOrigin, GradeSnapshot, GradingScale, Workspace } from "@/types/domain";
import { calculateCourse } from "@/lib/calculations/engine";
import { uid } from "@/lib/utilities/id";
import { DEFAULT_SCALE } from "@/lib/calculations/letter-grade";
import type { ImportReport } from "./types";

export interface MergeSummary {
  coursesAdded: number;
  coursesUpdated: number;
  assignmentsAdded: number;
  assignmentsUpdated: number;
  assignmentsUnchanged: number;
  duplicatesMerged: number;
  skippedNoPossible: number;
}

export interface MergeOptions {
  mode: "merge" | "replace";
  now?: string;
  scaleFor?: (course: Course) => GradingScale;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function mergeImport(prev: Workspace, report: ImportReport, origin: DataOrigin, opts: MergeOptions): { workspace: Workspace; summary: MergeSummary } {
  const now = opts.now ?? new Date().toISOString();
  const ws: Workspace = structuredClone(prev);
  const summary: MergeSummary = { coursesAdded: 0, coursesUpdated: 0, assignmentsAdded: 0, assignmentsUpdated: 0, assignmentsUnchanged: 0, duplicatesMerged: 0, skippedNoPossible: 0 };

  if (ws.isDemo || opts.mode === "replace") {
    ws.courses = [];
    ws.categories = [];
    ws.assignments = [];
    ws.snapshots = [];
    ws.targets = {};
    if (ws.isDemo) {
      ws.scenarios = [];
      ws.activeScenarioId = null;
      ws.gradingPeriods = [];
      ws.student = { id: ws.student.id };
    }
    ws.isDemo = false;
  }

  const touched = new Set<string>();
  for (const pc of report.courses) {
    let period = pc.gradingPeriod ? ws.gradingPeriods.find((p) => norm(p.name) === norm(pc.gradingPeriod!)) : undefined;
    if (pc.gradingPeriod && !period) {
      period = { id: uid("gp"), name: pc.gradingPeriod };
      ws.gradingPeriods.push(period);
    }
    let course = ws.courses.find((c) => (pc.sourceId && c.source.sourceId === pc.sourceId) || (norm(c.name) === norm(pc.name) && (!pc.period || !c.period || c.period === pc.period)));
    if (!course) {
      course = {
        id: uid("crs"), name: pc.name, teacher: pc.teacher, period: pc.period, room: pc.room, section: pc.section,
        gradingPeriodId: period?.id, model: pc.model ?? "weighted", weightPolicy: "normalize", missingPolicy: "exclude",
        dropMode: "lowest-percent", letterRounding: null, credits: 5, gpaWeighted: /\b(AP|honors|hon\.?|IB)\b/i.test(pc.name), includeInGpa: true,
        sortOrder: ws.courses.length, source: { origin, sourceId: pc.sourceId, importedAt: now },
      };
      ws.courses.push(course);
      summary.coursesAdded++;
    } else {
      course.teacher = pc.teacher ?? course.teacher;
      course.period = pc.period ?? course.period;
      course.room = pc.room ?? course.room;
      course.gradingPeriodId = period?.id ?? course.gradingPeriodId;
      course.source = { ...course.source, origin, importedAt: now, sourceId: pc.sourceId ?? course.source.sourceId };
      summary.coursesUpdated++;
    }
    if (pc.reportedPercent != null || pc.reportedLetter) course.reported = { percent: pc.reportedPercent, letter: pc.reportedLetter };
    touched.add(course.id);

    pc.categories.forEach((pk, i) => {
      let cat = ws.categories.find((k) => k.courseId === course!.id && norm(k.name) === norm(pk.name));
      if (!cat) {
        cat = { id: uid("cat"), courseId: course!.id, name: pk.name, weight: pk.weight ?? 0, dropLowest: pk.dropLowest ?? 0, excluded: pk.excluded ?? false, extraCredit: /extra\s*credit/i.test(pk.name), sortOrder: i } satisfies Category;
        ws.categories.push(cat);
      } else {
        if (pk.weight != null) cat.weight = pk.weight;
        if (pk.dropLowest != null) cat.dropLowest = pk.dropLowest;
        if (pk.excluded != null) cat.excluded = pk.excluded;
      }
      const seenKeys = new Set<string>();
      for (const pa of pk.assignments) {
        const key = pa.sourceId ? `id:${pa.sourceId}` : `${norm(pa.name)}|${pa.dueDate ?? ""}|${pa.possible ?? ""}`;
        if (seenKeys.has(key)) {
          summary.duplicatesMerged++;
          continue;
        }
        seenKeys.add(key);
        const possible = pa.possible ?? 0;
        if (pa.possible == null && pa.earned != null) summary.skippedNoPossible++;
        const existing = ws.assignments.find((a) =>
          a.courseId === course!.id &&
          ((pa.sourceId && a.source.sourceId === pa.sourceId) ||
            (!pa.sourceId && norm(a.name) === norm(pa.name) && (a.dueDate ?? "") === (pa.dueDate ?? "") && a.categoryId === cat!.id)),
        );
        const values = {
          earned: pa.possible == null && pa.earned != null ? null : pa.earned,
          possible,
          multiplier: pa.multiplier ?? 1,
          excluded: pa.excluded ?? false,
          flags: pa.flags,
          scoreText: pa.scoreText,
          comments: pa.comments,
          dueDate: pa.dueDate,
          assignedDate: pa.assignedDate,
        };
        if (existing) {
          const changed = existing.earned !== values.earned || existing.possible !== values.possible || JSON.stringify(existing.flags) !== JSON.stringify(values.flags) || existing.categoryId !== cat.id;
          Object.assign(existing, values, { categoryId: cat.id, gradingPeriodId: period?.id ?? existing.gradingPeriodId, source: { ...existing.source, origin, importedAt: now } });
          if (changed) summary.assignmentsUpdated++;
          else summary.assignmentsUnchanged++;
        } else {
          ws.assignments.push({
            id: uid("asg"), courseId: course.id, categoryId: cat.id, name: pa.name, gradingPeriodId: period?.id, ...values,
            source: { origin, sourceId: pa.sourceId, importedAt: now },
          } satisfies Assignment);
          summary.assignmentsAdded++;
        }
      }
    });
  }

  // Drop dangling what-if references.
  const assignmentIds = new Set(ws.assignments.map((a) => a.id));
  const courseIds = new Set(ws.courses.map((c) => c.id));
  for (const s of ws.scenarios) {
    for (const k of Object.keys(s.overrides)) if (!assignmentIds.has(k)) delete s.overrides[k];
    s.hypotheticals = s.hypotheticals.filter((h) => courseIds.has(h.courseId));
  }

  // Record snapshots of actual grades for history tracking.
  const scaleFor = opts.scaleFor ?? ((c: Course) => ws.scales.find((s) => s.id === c.scaleId) ?? DEFAULT_SCALE);
  for (const c of ws.courses) {
    if (!touched.has(c.id)) continue;
    ws.snapshots.push(snapshotOf(ws, c, scaleFor(c), now, origin === "sync" ? "sync" : "import"));
  }

  ws.sync = { status: "ok", lastSyncedAt: now, lastImportOrigin: origin, message: `Imported ${report.stats.assignments} assignments from ${report.stats.courses} course(s).` };
  ws.updatedAt = now;
  return { workspace: ws, summary };
}

export function snapshotOf(ws: Workspace, c: Course, scale: GradingScale, takenAt: string, source: GradeSnapshot["source"]): GradeSnapshot {
  const r = calculateCourse({ course: c, categories: ws.categories, assignments: ws.assignments, scenario: null, scale });
  return {
    id: uid("snap"), courseId: c.id, takenAt, percent: r.percent, letter: r.letter, source,
    categories: r.categories.map((k) => ({ categoryId: k.categoryId, name: k.name, percent: k.percent })),
  };
}
