import type { AssignmentFlags, GradingModel } from "@/types/domain";

export interface ParsedAssignment {
  name: string;
  dueDate?: string;
  assignedDate?: string;
  earned: number | null;
  possible: number | null;
  multiplier?: number;
  flags: AssignmentFlags;
  scoreText?: string;
  sourceId?: string;
  comments?: string;
  excluded?: boolean;
}

export interface ParsedCategory {
  name: string;
  /** null when the source did not show a weight. */
  weight: number | null;
  dropLowest?: number;
  excluded?: boolean;
  assignments: ParsedAssignment[];
}

export interface ParsedCourse {
  name: string;
  teacher?: string;
  section?: string;
  period?: string;
  room?: string;
  sourceId?: string;
  gradingPeriod?: string;
  model?: GradingModel;
  reportedPercent?: number;
  reportedLetter?: string;
  categories: ParsedCategory[];
}

export interface ImportIssue {
  level: "error" | "warning" | "info";
  message: string;
  context?: string;
}

export interface ImportStats {
  courses: number;
  categories: number;
  assignments: number;
  missing: number;
  ungraded: number;
  duplicates: number;
  errors: number;
  warnings: number;
}

export interface ImportReport {
  format: string;
  strategy: string;
  courses: ParsedCourse[];
  issues: ImportIssue[];
  stats: ImportStats;
  duplicates: { course: string; category: string; name: string }[];
}

export const EMPTY_FLAGS: AssignmentFlags = { missing: false, late: false, incomplete: false, exempt: false, dropped: false, turnedIn: false };
