import type { Category, Course, GradingModel, ID, MissingPolicy, WeightPolicy, DropMode } from "@/types/domain";

export type ExclusionReason =
  | "excluded"
  | "exempt"
  | "dropped-by-teacher"
  | "ungraded"
  | "missing-not-counted"
  | "disabled"
  | "category-excluded"
  | "invalid";

/** An assignment after merging actual data, overrides and hypotheticals. */
export interface EffectiveAssignment {
  id: ID;
  categoryId: ID;
  name: string;
  dueDate?: string;
  /** Earned points after multiplier. null when not scored. */
  earned: number | null;
  /** Possible points after multiplier. */
  possible: number;
  counts: boolean;
  reason?: ExclusionReason;
  isHypothetical: boolean;
  isOverridden: boolean;
  /** Missing score being counted as zero per policy. */
  missingAsZero: boolean;
}

export interface CategoryResult {
  categoryId: ID;
  name: string;
  weight: number;
  /** Weight actually applied after normalization (percent of overall). */
  effectiveWeight: number;
  earned: number;
  possible: number;
  percent: number | null;
  /** Percentage points this category contributes to the overall grade. */
  contribution: number;
  assignmentCount: number;
  gradedCount: number;
  droppedIds: ID[];
  excluded: boolean;
  extraCredit: boolean;
}

export interface CourseResult {
  courseId: ID;
  model: GradingModel;
  percent: number | null;
  letter: string | null;
  totalEarned: number;
  totalPossible: number;
  categories: CategoryResult[];
  warnings: string[];
  gradedCount: number;
  missingCount: number;
}

export interface EngineCourseConfig {
  id: ID;
  model: GradingModel;
  weightPolicy: WeightPolicy;
  missingPolicy: MissingPolicy;
  dropMode: DropMode;
  letterRounding: number | null;
}

export function configFromCourse(course: Course): EngineCourseConfig {
  return {
    id: course.id,
    model: course.model,
    weightPolicy: course.weightPolicy,
    missingPolicy: course.missingPolicy,
    dropMode: course.dropMode,
    letterRounding: course.letterRounding,
  };
}

export type EngineCategory = Pick<Category, "id" | "name" | "weight" | "dropLowest" | "excluded" | "extraCredit">;
