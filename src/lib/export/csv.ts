import type { CourseView } from "@/hooks/use-gradebook";

function esc(v: unknown): string {
  if (v == null) return "";
  let s = String(v);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(esc).join(",")).join("\n") + "\n";
}

export function assignmentsCsv(courses: CourseView[], scenarioName: string | null): string {
  const rows: unknown[][] = [["course", "category", "assignment", "due_date", "earned", "possible", "percent", "missing", "exempt", "excluded", "source", "what_if_earned", "what_if_possible", "scenario"]];
  for (const c of courses) {
    const cats = new Map(c.categories.map((k) => [k.id, k.name]));
    const eff = new Map(c.effective.map((e) => [e.id, e]));
    for (const a of c.assignments) {
      const e = eff.get(a.id);
      rows.push([
        c.course.name, cats.get(a.categoryId), a.name, a.dueDate, a.earned, a.possible,
        a.earned != null && a.possible > 0 ? ((a.earned / a.possible) * 100).toFixed(2) : "",
        a.flags.missing, a.flags.exempt, a.excluded, a.source.origin,
        e?.isOverridden ? e.earned : "", e?.isOverridden ? e.possible : "", e?.isOverridden ? scenarioName : "",
      ]);
    }
    for (const e of c.effective.filter((x) => x.isHypothetical)) {
      rows.push([c.course.name, cats.get(e.categoryId), e.name, e.dueDate, "", "", "", false, false, e.reason === "disabled", "hypothetical", e.earned, e.possible, scenarioName]);
    }
  }
  return toCsv(rows);
}

export function coursesCsv(courses: CourseView[], precision: number): string {
  const rows: unknown[][] = [["course", "teacher", "period", "model", "actual_percent", "actual_letter", "what_if_percent", "what_if_letter", "target", "credits", "weighted_gpa", "assignments", "missing", "reported_percent", "reported_letter"]];
  for (const c of courses) {
    rows.push([
      c.course.name, c.course.teacher, c.course.period, c.course.model,
      c.actual.percent?.toFixed(precision), c.actual.letter, c.result.percent?.toFixed(precision), c.result.letter, c.target,
      c.course.credits, c.course.gpaWeighted, c.assignments.length, c.actual.missingCount, c.course.reported?.percent, c.course.reported?.letter,
    ]);
  }
  return toCsv(rows);
}
