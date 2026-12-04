/**
 * Timeline reconstructed from assignment due dates. This is derived from
 * imported data (grade as if only assignments due on/before each date were
 * entered) — it is labelled as reconstructed, never as a recorded snapshot.
 */
import { calculateCourse, type CourseInput } from "./engine";

export interface TimelinePoint {
  date: string;
  percent: number | null;
}

export function reconstructTimeline(input: CourseInput): TimelinePoint[] {
  const dated = input.assignments.filter((a) => a.courseId === input.course.id && a.dueDate);
  const dates = [...new Set(dated.map((a) => a.dueDate!.slice(0, 10)))].sort();
  const out: TimelinePoint[] = [];
  for (const d of dates) {
    const subset = input.assignments.filter((a) => a.courseId === input.course.id && a.dueDate && a.dueDate.slice(0, 10) <= d);
    const r = calculateCourse({ ...input, assignments: subset, scenario: null });
    if (r.percent != null) out.push({ date: d, percent: r.percent });
  }
  return out;
}
