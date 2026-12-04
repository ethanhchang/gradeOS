import type { AssignmentFlags } from "@/types/domain";
import { EMPTY_FLAGS, type ImportIssue, type ImportReport, type ParsedCourse } from "./types";

export interface ParsedScore {
  earned: number | null;
  possible: number | null;
  percent: number | null;
  flags: AssignmentFlags;
  recognized: boolean;
}

const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`;
const FRACTION = new RegExp(String.raw`(?<![\w.])${NUM}\s*(?:\/|out\s+of|of)\s*${NUM}(?![\w.])`, "i");

/** Parse a displayed score like "18/20", "18 out of 20 (90%)", "M", "Exempt", "92%". */
export function parseScore(text: string | null | undefined): ParsedScore {
  const flags: AssignmentFlags = { ...EMPTY_FLAGS };
  const raw = (text ?? "").trim();
  const t = raw.toLowerCase();
  if (/\bmissing\b|^m$|^m\s|\(m\)/i.test(raw)) flags.missing = true;
  if (/\blate\b|^l$/i.test(raw)) flags.late = true;
  if (/\bincomplete\b|^inc\b/i.test(raw)) flags.incomplete = true;
  if (/\bexempt\b|\bexcused\b|^ex$|^x$/i.test(raw)) flags.exempt = true;
  if (/\bdropped\b/i.test(raw)) flags.dropped = true;
  if (/\bturned\s*in\b|^ti$/i.test(raw)) flags.turnedIn = true;

  const blankFrac = raw.match(new RegExp(String.raw`^\s*(?:[-–—*_]+|m|x|ex|inc|missing|exempt)?\s*\/\s*${NUM}\s*(?:\(.*\))?\s*$`, "i"));
  if (blankFrac) {
    return { earned: null, possible: Number(blankFrac[1]), percent: null, flags, recognized: true };
  }
  const f = raw.match(FRACTION);
  if (f) {
    const earned = Number(f[1]);
    const possible = Number(f[2]);
    return { earned, possible, percent: possible > 0 ? (earned / possible) * 100 : null, flags, recognized: true };
  }
  const pct = raw.match(new RegExp(String.raw`${NUM}\s*%`));
  const bare = raw.match(new RegExp(String.raw`^${NUM}$`));
  if (bare) return { earned: Number(bare[1]), possible: null, percent: null, flags, recognized: true };
  if (pct) return { earned: null, possible: null, percent: Number(pct[1]), flags, recognized: true };
  const flagged = Object.values(flags).some(Boolean);
  const blank = t === "" || /^[-–—*]+$/.test(t) || t === "n/a" || t === "not graded" || t === "ungraded";
  return { earned: null, possible: null, percent: null, flags, recognized: flagged || blank };
}

/** Extract a category weight from text like "Homework (20%)" or "Weight: 20.00". */
export function parseWeight(text: string): { name: string; weight: number | null } {
  const s = text.trim();
  let m = s.match(/^(.*?)[\s(:\-–—]*\(?\s*(?:weight(?:ed)?\s*(?:at|:)?\s*)?(\d+(?:\.\d+)?)\s*%\s*(?:of\s+(?:the\s+)?grade)?\s*\)?\s*$/i);
  if (m && m[1]!.trim()) return { name: cleanName(m[1]!), weight: Number(m[2]) };
  m = s.match(/^(.*?)[\s(\-–—,]*weight(?:ed)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%?\s*\)?$/i);
  if (m && m[1]!.trim()) return { name: cleanName(m[1]!), weight: Number(m[2]) };
  return { name: cleanName(s), weight: null };
}

function cleanName(s: string) {
  return s.replace(/[\s:(\-–—,]+$/g, "").replace(/^category\s*[:\-]\s*/i, "").trim();
}

/** Pull "A- (91.25%)" / "91.25% B+" style reported grades from text. */
export function parseReportedGrade(text: string): { percent?: number; letter?: string } | null {
  const m = text.match(/\b([A-DF][+-]?)\s*\(?\s*(\d{1,3}(?:\.\d+)?)\s*%\s*\)?/) ?? null;
  if (m) return { letter: m[1], percent: Number(m[2]) };
  const m2 = text.match(/(\d{1,3}(?:\.\d+)?)\s*%\s*\(?\s*([A-DF][+-]?)(?![A-Za-z])/);
  if (m2) return { percent: Number(m2[1]), letter: m2[2] };
  return null;
}

export const PERIOD_RE = /\b(?:Q[1-4]|S[12]|T[1-4]|Quarter\s*[1-4]|Semester\s*[12]|Term\s*[1-4]|Trimester\s*[1-3]|Progress(?:\s+Period)?\s*\d?|Final|Year)\b/i;

/** Compute stats, duplicates and validation issues for a set of parsed courses. */
export function finalizeReport(format: string, strategy: string, courses: ParsedCourse[], issues: ImportIssue[]): ImportReport {
  const duplicates: ImportReport["duplicates"] = [];
  let categories = 0, assignments = 0, missing = 0, ungraded = 0;
  const out: ParsedCourse[] = [];
  for (const c of courses) {
    const cats = c.categories.filter((k) => k.assignments.length || k.weight != null);
    if (!cats.length) {
      issues.push({ level: "warning", message: `Course "${c.name}" has no assignments or categories and was skipped.` });
      continue;
    }
    for (const k of cats) {
      categories++;
      const seen = new Set<string>();
      for (const a of k.assignments) {
        assignments++;
        if (a.flags.missing) missing++;
        if (a.earned == null && !a.flags.missing) ungraded++;
        if (a.possible == null) {
          if (a.earned != null) issues.push({ level: "warning", message: `"${a.name}" has a score but no possible points; it will be stored as ungraded.`, context: c.name });
        } else if (a.possible < 0 || (a.earned != null && a.earned < 0)) {
          issues.push({ level: "error", message: `"${a.name}" has negative points.`, context: c.name });
        }
        const key = a.sourceId ?? `${a.name.toLowerCase()}|${a.dueDate ?? ""}|${a.possible ?? ""}`;
        if (seen.has(key)) duplicates.push({ course: c.name, category: k.name, name: a.name });
        seen.add(key);
      }
    }
    const weights = cats.filter((k) => !k.excluded).map((k) => k.weight);
    if (weights.some((w) => w != null) && weights.some((w) => w == null)) {
      issues.push({ level: "warning", message: `Some categories in "${c.name}" have no weight; they will be set to 0% until you edit them.`, context: c.name });
    }
    const total = weights.reduce<number>((s, w) => s + (w ?? 0), 0);
    if (weights.every((w) => w != null) && weights.length && Math.abs(total - 100) > 0.01 && total > 0) {
      issues.push({ level: "info", message: `Category weights in "${c.name}" sum to ${Number(total.toFixed(2))}%; they will be normalized.`, context: c.name });
    }
    if (!c.model) {
      c.model = weights.some((w) => w != null && w > 0) ? "weighted" : "points";
      if (c.model === "points") issues.push({ level: "info", message: `No category weights found for "${c.name}" — total-points grading assumed. You can change this in course settings.`, context: c.name });
    }
    out.push({ ...c, categories: cats });
  }
  if (duplicates.length) issues.push({ level: "warning", message: `${duplicates.length} potential duplicate assignment(s) detected. Duplicates are merged on import.` });
  return {
    format, strategy, courses: out, issues, duplicates,
    stats: {
      courses: out.length, categories, assignments, missing, ungraded, duplicates: duplicates.length,
      errors: issues.filter((i) => i.level === "error").length, warnings: issues.filter((i) => i.level === "warning").length,
    },
  };
}
