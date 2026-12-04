/**
 * JSON import. Supports:
 *  1. GradeOS backup files ({ format: "gradeos-backup" }) — handled by callers.
 *  2. GradeOS simple JSON template ({ courses: [...] }).
 *  3. Infinite Campus portal-style JSON (best-effort: any nesting of objects
 *     with course names, categories containing `assignments`, and assignment
 *     objects using IC field names such as assignmentName / scorePoints /
 *     totalPoints). This adapter has NOT been verified against SRVUSD's
 *     production responses; the import preview lets users check results.
 */
import { z } from "zod";
import { cleanText, parseDate, parseNumber } from "@/lib/utilities/sanitize";
import { parseScore, finalizeReport } from "./score";
import { combineIcPayloads, isIcBundle } from "./ic-payload";
import { EMPTY_FLAGS, type ImportIssue, type ImportReport, type ParsedAssignment, type ParsedCategory, type ParsedCourse } from "./types";

const flagFields = {
  missing: z.boolean().optional(), late: z.boolean().optional(), incomplete: z.boolean().optional(),
  exempt: z.boolean().optional(), dropped: z.boolean().optional(), turnedIn: z.boolean().optional(),
};
const templateAssignment = z.object({
  name: z.string().min(1),
  dueDate: z.string().optional(),
  earned: z.union([z.number(), z.string(), z.null()]).optional(),
  possible: z.union([z.number(), z.string(), z.null()]).optional(),
  score: z.string().optional(),
  multiplier: z.number().optional(),
  excluded: z.boolean().optional(),
  comments: z.string().optional(),
  id: z.union([z.string(), z.number()]).optional(),
  ...flagFields,
});
const templateSchema = z.object({
  courses: z.array(z.object({
    name: z.string().min(1),
    teacher: z.string().optional(),
    period: z.union([z.string(), z.number()]).optional(),
    gradingPeriod: z.string().optional(),
    model: z.enum(["weighted", "points"]).optional(),
    reportedPercent: z.number().optional(),
    reportedLetter: z.string().optional(),
    categories: z.array(z.object({
      name: z.string().min(1),
      weight: z.number().nullable().optional(),
      dropLowest: z.number().int().min(0).optional(),
      excluded: z.boolean().optional(),
      assignments: z.array(templateAssignment),
    })),
  })).min(1),
});

export function parseJsonText(text: string): ImportReport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return finalizeReport("json", "invalid", [], [{ level: "error", message: `Not valid JSON: ${(e as Error).message.slice(0, 120)}` }]);
  }
  return parseJsonValue(data);
}

export function parseJsonValue(data: unknown): ImportReport {
  // Saved by the GradeOS bookmark from an Infinite Campus tab.
  if (isIcBundle(data)) {
    const r = parseJsonValue(combineIcPayloads(data.list, data.details));
    return { ...r, format: "json", strategy: "infinite-campus (bookmark)" };
  }
  const t = templateSchema.safeParse(data);
  if (t.success) return fromTemplate(t.data);
  const ic = parseInfiniteCampusLike(data);
  if (ic.courses.length) return finalizeReport("json", "infinite-campus-json (best effort)", ic.courses, ic.issues);
  const issues: ImportIssue[] = [{ level: "error", message: "No courses or assignments recognised in this JSON. Use the GradeOS JSON template or an Infinite Campus grades response." }];
  if (!t.success) issues.push({ level: "info", message: `Template validation: ${t.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` });
  return finalizeReport("json", "unrecognised", [], issues);
}

function fromTemplate(d: z.infer<typeof templateSchema>): ImportReport {
  const issues: ImportIssue[] = [];
  const courses: ParsedCourse[] = d.courses.map((c) => ({
    name: cleanText(c.name, 200),
    teacher: c.teacher ? cleanText(c.teacher, 120) : undefined,
    period: c.period != null ? cleanText(c.period, 30) : undefined,
    gradingPeriod: c.gradingPeriod ? cleanText(c.gradingPeriod, 60) : undefined,
    model: c.model,
    reportedPercent: c.reportedPercent,
    reportedLetter: c.reportedLetter,
    categories: c.categories.map((k) => ({
      name: cleanText(k.name, 120),
      weight: k.weight ?? null,
      dropLowest: k.dropLowest,
      excluded: k.excluded,
      assignments: k.assignments.map((a) => {
        const s = a.score ? parseScore(a.score) : null;
        const earned = a.earned !== undefined ? (a.earned === null ? null : parseNumber(a.earned)) : (s?.earned ?? null);
        const possible = a.possible !== undefined ? (a.possible === null ? null : parseNumber(a.possible)) : (s?.possible ?? null);
        return {
          name: cleanText(a.name, 300),
          dueDate: parseDate(a.dueDate),
          earned, possible,
          multiplier: a.multiplier,
          excluded: a.excluded,
          comments: a.comments ? cleanText(a.comments, 2000) : undefined,
          sourceId: a.id != null ? String(a.id) : undefined,
          scoreText: a.score,
          flags: {
            missing: a.missing ?? s?.flags.missing ?? false, late: a.late ?? false, incomplete: a.incomplete ?? false,
            exempt: a.exempt ?? s?.flags.exempt ?? false, dropped: a.dropped ?? false, turnedIn: a.turnedIn ?? false,
          },
        } satisfies ParsedAssignment;
      }),
    })),
  }));
  return finalizeReport("json", "gradeos-template", courses, issues);
}

// ── Infinite Campus–style adapter ────────────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const pick = (o: Obj, keys: string[]): unknown => {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  return undefined;
};
const bool = (v: unknown) => v === true || v === 1 || v === "true" || v === "Y";

const ASSIGNMENT_NAME = ["assignmentName", "objectiveName", "name", "title"];
const EARNED = ["scorePoints", "pointsEarned", "earnedPoints", "earned"];
const POSSIBLE = ["totalPoints", "pointsPossible", "possiblePoints", "possible", "maxPoints"];

function looksLikeAssignment(o: Obj): boolean {
  return pick(o, ["assignmentName", "objectiveName"]) !== undefined || (pick(o, ASSIGNMENT_NAME) !== undefined && pick(o, POSSIBLE) !== undefined);
}

function toAssignment(o: Obj): ParsedAssignment {
  const scoreText = pick(o, ["score", "scoreText"]);
  const s = typeof scoreText === "string" ? parseScore(scoreText) : null;
  let earned = parseNumber(pick(o, EARNED));
  const possible = parseNumber(pick(o, POSSIBLE));
  if (earned == null && s?.earned != null && s.possible != null) earned = s.earned;
  if (earned == null && typeof scoreText === "number") earned = scoreText;
  const multiplier = parseNumber(pick(o, ["multiplier", "weight"]));
  return {
    name: cleanText(pick(o, ASSIGNMENT_NAME), 300) || "Untitled assignment",
    dueDate: parseDate(pick(o, ["dueDate", "due", "date"])),
    assignedDate: parseDate(pick(o, ["assignedDate"])),
    earned,
    possible,
    multiplier: multiplier != null && multiplier > 0 ? multiplier : undefined,
    excluded: bool(o.notGraded) || bool(o.excluded) || bool(o.isNotForGrading) ? true : undefined,
    scoreText: typeof scoreText === "string" ? cleanText(scoreText, 40) : undefined,
    sourceId: o.objectSectionID != null ? String(o.objectSectionID) : o.assignmentID != null ? String(o.assignmentID) : o.id != null ? String(o.id) : undefined,
    comments: typeof o.comments === "string" ? cleanText(o.comments, 2000) : undefined,
    flags: {
      ...EMPTY_FLAGS,
      missing: bool(o.missing) || (s?.flags.missing ?? false),
      late: bool(o.late),
      incomplete: bool(o.incomplete),
      exempt: bool(o.exempt) || (s?.flags.exempt ?? false),
      dropped: bool(o.dropped),
      turnedIn: bool(o.turnedIn),
    },
  };
}

function parseInfiniteCampusLike(root: unknown): { courses: ParsedCourse[]; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  const courses = new Map<string, ParsedCourse>();
  let depthGuard = 0;

  const courseFrom = (o: Obj, inherited?: ParsedCourse): ParsedCourse | undefined => {
    const name = pick(o, ["courseName", "sectionName"]);
    if (typeof name !== "string") return inherited;
    const key = String(pick(o, ["sectionID", "courseID"]) ?? name);
    let c = courses.get(key);
    if (!c) {
      c = {
        name: cleanText(name, 200),
        teacher: cleanText(pick(o, ["teacherDisplay", "teacherName", "teacher"]), 120) || undefined,
        period: cleanText(pick(o, ["periodName", "period"]), 30) || undefined,
        room: cleanText(pick(o, ["roomName", "room"]), 60) || undefined,
        sourceId: pick(o, ["sectionID", "courseID"]) != null ? String(pick(o, ["sectionID", "courseID"])) : undefined,
        categories: [],
      };
      courses.set(key, c);
    }
    const pct = parseNumber(pick(o, ["progressPercent", "percent"]));
    const letter = pick(o, ["progressScore", "score"]);
    if (pct != null && c.reportedPercent == null) c.reportedPercent = pct;
    if (typeof letter === "string" && /^[A-F][+-]?$/.test(letter.trim()) && !c.reportedLetter) c.reportedLetter = letter.trim();
    const term = pick(o, ["termName", "taskName"]);
    if (typeof term === "string" && !c.gradingPeriod) c.gradingPeriod = cleanText(term, 60);
    return c;
  };

  const walk = (node: unknown, course: ParsedCourse | undefined): void => {
    if (++depthGuard > 200000) return;
    if (Array.isArray(node)) {
      for (const n of node) walk(n, course);
      return;
    }
    if (!isObj(node)) return;
    const c = courseFrom(node, course);
    // Category: object with an assignments array.
    const list = node.assignments ?? node.assignmentList ?? node.scores;
    if (Array.isArray(list) && list.some((x) => isObj(x) && looksLikeAssignment(x))) {
      const target = c ?? ensureUnknownCourse();
      const catName = cleanText(pick(node, ["name", "categoryName", "groupName"]), 120) || "Uncategorized";
      const weight = parseNumber(pick(node, ["weight", "categoryWeight", "groupWeight", "weightPercent"]));
      const isWeighted = node.isWeighted;
      let cat = target.categories.find((k) => k.name === catName);
      if (!cat) {
        cat = { name: catName, weight: isWeighted === false ? null : weight, excluded: bool(node.exclude) || bool(node.isExcluded) || undefined, assignments: [] };
        target.categories.push(cat);
      }
      if (cat.weight == null && weight != null && isWeighted !== false) cat.weight = weight;
      // The same category often appears once per grading task; keep one copy of each assignment.
      const keyOf = (x: ParsedAssignment) => x.sourceId ?? `${x.name.toLowerCase()}|${x.dueDate ?? ""}|${x.possible ?? ""}`;
      const seen = new Set(cat.assignments.map(keyOf));
      for (const a of list) {
        if (!isObj(a) || !looksLikeAssignment(a)) continue;
        const parsed = toAssignment(a);
        if (seen.has(keyOf(parsed))) continue;
        seen.add(keyOf(parsed));
        cat.assignments.push(parsed);
      }
      if (isWeighted === false && target.model == null) target.model = "points";
      return;
    }
    for (const v of Object.values(node)) if (typeof v === "object" && v !== null) walk(v, c);
  };

  let unknown: ParsedCourse | undefined;
  const ensureUnknownCourse = () => {
    if (!unknown) {
      unknown = { name: "Imported course", categories: [] };
      courses.set("__unknown", unknown);
      issues.push({ level: "warning", message: "Assignments were found without a course name; they were grouped into “Imported course”." });
    }
    return unknown;
  };

  walk(root, undefined);
  // Flat assignment arrays (no categories)
  if (!courses.size && Array.isArray(root) && root.some((x) => isObj(x) && looksLikeAssignment(x))) {
    const cat: ParsedCategory = { name: "Uncategorized", weight: null, assignments: [] };
    for (const a of root) if (isObj(a) && looksLikeAssignment(a)) cat.assignments.push(toAssignment(a));
    courses.set("flat", { name: "Imported course", categories: [cat] });
  }
  return { courses: [...courses.values()], issues };
}
