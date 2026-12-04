/**
 * GradeOS domain model.
 *
 * Imported ("actual") data is never mutated by what-if features. All
 * hypothetical changes live in a Scenario layer (overrides + hypothetical
 * assignments) that the calculation engine merges at evaluation time.
 */

export type ID = string;

/** How a course turns assignments into an overall percentage. */
export type GradingModel = "weighted" | "points";

/**
 * What to do with category weights when some categories have no graded work,
 * or when weights do not sum to 100.
 * - normalize: divide by the sum of weights of categories that have graded work
 *   (Infinite Campus documents this behaviour for weighted grade books).
 * - raw: Σ(avg × weight/100) with no renormalization. Empty categories count as 0
 *   contribution, which reproduces "weights must sum to 100" strict policies.
 */
export type WeightPolicy = "normalize" | "raw";

/** How a missing-flagged assignment with no score is treated. */
export type MissingPolicy = "exclude" | "zero";

/** Drop strategy for categories with dropLowest > 0. */
export type DropMode = "lowest-percent" | "optimal";

export type DataOrigin = "import-html" | "import-csv" | "import-json" | "sync" | "manual" | "demo";

export interface ScaleTier {
  letter: string;
  /** Inclusive minimum percentage for this tier. */
  min: number;
}

export interface GradingScale {
  id: ID;
  name: string;
  /** Tiers, any order; the engine sorts descending by min. */
  tiers: ScaleTier[];
}

export interface GradingPeriod {
  id: ID;
  name: string;
  startDate?: string;
  endDate?: string;
}

export interface Category {
  id: ID;
  courseId: ID;
  name: string;
  /** Weight in percent (e.g. 40 = 40%). Ignored in points model. */
  weight: number;
  /** Drop this many lowest graded scores (0 = none). */
  dropLowest: number;
  /** Excluded categories show assignments but do not count toward the grade. */
  excluded: boolean;
  /**
   * Extra-credit category: earned points add to the course without its
   * possible points counting (points model), or its weighted contribution is
   * added on top without joining normalization (weighted model).
   */
  extraCredit: boolean;
  sortOrder: number;
}

export interface AssignmentFlags {
  missing: boolean;
  late: boolean;
  incomplete: boolean;
  /** Exempt/excused — removed from calculation. */
  exempt: boolean;
  /** Dropped by the teacher in the source system. */
  dropped: boolean;
  /** Turned in but not yet scored. */
  turnedIn: boolean;
}

export interface Assignment {
  id: ID;
  courseId: ID;
  categoryId: ID;
  name: string;
  dueDate?: string; // ISO yyyy-mm-dd
  assignedDate?: string;
  /** Earned points; null = no score entered. */
  earned: number | null;
  /** Possible points. 0 with earned > 0 = pure extra credit. */
  possible: number;
  /** IC-style assignment multiplier (weighted assignments). Default 1. */
  multiplier: number;
  /** Not counted toward the grade ("not for grading" / excluded). */
  excluded: boolean;
  flags: AssignmentFlags;
  /** Raw score text as displayed by the source (e.g. "M", "18/20"). */
  scoreText?: string;
  comments?: string;
  gradingPeriodId?: ID;
  source: { origin: DataOrigin; sourceId?: string; importedAt?: string };
}

export interface Course {
  id: ID;
  name: string;
  teacher?: string;
  section?: string;
  period?: string;
  room?: string;
  gradingPeriodId?: ID;
  model: GradingModel;
  weightPolicy: WeightPolicy;
  missingPolicy: MissingPolicy;
  dropMode: DropMode;
  /** Per-course scale; falls back to settings.defaultScaleId. */
  scaleId?: ID;
  /** Decimal places to round to before letter lookup; null = no rounding. */
  letterRounding: number | null;
  /** Grade the source system reports, for verification only. */
  reported?: { percent?: number; letter?: string };
  /** GPA settings */
  credits: number;
  gpaWeighted: boolean; // honors / AP
  includeInGpa: boolean;
  sortOrder: number;
  source: { origin: DataOrigin; sourceId?: string; importedAt?: string };
}

/** What-if override of an actual assignment. Never modifies the original. */
export interface AssignmentOverride {
  assignmentId: ID;
  earned?: number | null;
  possible?: number;
  /** Override whether the assignment counts. */
  excluded?: boolean;
}

export type HypotheticalType = "quiz" | "test" | "homework" | "project" | "lab" | "final" | "custom";

export interface HypotheticalAssignment {
  id: ID;
  courseId: ID;
  categoryId: ID;
  name: string;
  type: HypotheticalType;
  earned: number | null;
  possible: number;
  multiplier: number;
  dueDate?: string;
  notes?: string;
  enabled: boolean;
  createdAt: string;
}

export interface CourseSettingsOverride {
  model?: GradingModel;
  weightPolicy?: WeightPolicy;
  missingPolicy?: MissingPolicy;
}

export interface Scenario {
  id: ID;
  name: string;
  description?: string;
  overrides: Record<ID, AssignmentOverride>;
  hypotheticals: HypotheticalAssignment[];
  targets: Record<ID, number>;
  courseSettings: Record<ID, CourseSettingsOverride>;
  createdAt: string;
  updatedAt: string;
}

export interface CategorySnapshot {
  categoryId: ID;
  name: string;
  percent: number | null;
}

export interface GradeSnapshot {
  id: ID;
  courseId: ID;
  takenAt: string;
  percent: number | null;
  letter: string | null;
  categories: CategorySnapshot[];
  source: "import" | "sync" | "manual";
}

export interface GpaRule {
  letter: string;
  points: number;
}

export interface GpaSettings {
  scale: GpaRule[];
  weightedBonus: number;
  /** Max points cap for weighted GPA (e.g. 5.0). null = no cap. */
  weightedCap: number | null;
  /** Only letter grades at or above this many unweighted points receive the bonus. */
  bonusMinPoints: number;
}

export interface Student {
  id: ID;
  displayName?: string;
  school?: string;
  grade?: string;
}

export interface SyncState {
  lastSyncedAt?: string;
  lastImportOrigin?: DataOrigin;
  status: "never" | "ok" | "failed" | "expired";
  message?: string;
}

export interface Workspace {
  version: 1;
  student: Student;
  isDemo: boolean;
  gradingPeriods: GradingPeriod[];
  courses: Course[];
  categories: Category[];
  assignments: Assignment[];
  scales: GradingScale[];
  scenarios: Scenario[];
  snapshots: GradeSnapshot[];
  /** Baseline per-course target percent (scenarios may override). */
  targets: Record<ID, number>;
  activeScenarioId: ID | null;
  sync: SyncState;
  updatedAt: string;
}

export type Accent = "indigo" | "violet" | "cyan" | "emerald" | "rose" | "amber";
export type CourseOrder = "manual" | "name" | "grade-desc" | "grade-asc" | "period";

export interface AppSettings {
  accent: Accent;
  defaultScaleId: ID;
  gpa: GpaSettings;
  /** Decimal places shown for percentages. */
  precision: number;
  /** Default slider increment in percent. */
  sliderStep: number;
  /** Maximum slider percentage (extra credit ceiling). */
  sliderMax: number;
  defaultTarget: number;
  dashboardLayout: "grid" | "list";
  dashboardSections: { gpa: boolean; distribution: boolean; timeline: boolean; categories: boolean; insights: boolean };
  courseOrder: CourseOrder;
  motion: "system" | "reduce" | "full";
  studentName: string;
}
