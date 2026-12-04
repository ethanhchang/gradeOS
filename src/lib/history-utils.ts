import type { GradeSnapshot } from "@/types/domain";

export function courseSnapshots(snapshots: GradeSnapshot[], courseId: string): { date: string; value: number }[] {
  return snapshots
    .filter((s) => s.courseId === courseId && s.percent != null)
    .sort((a, b) => a.takenAt.localeCompare(b.takenAt))
    .map((s) => ({ date: s.takenAt, value: s.percent! }));
}

/** Change between the two most recent recorded snapshots on different days. */
export function recentChange(snapshots: GradeSnapshot[], courseId: string): number | null {
  const pts = courseSnapshots(snapshots, courseId);
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1]!;
  const prev = [...pts].reverse().find((p) => p.date.slice(0, 10) < last.date.slice(0, 10)) ?? pts[pts.length - 2]!;
  return last.value - prev.value;
}
