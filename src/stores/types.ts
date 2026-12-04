import type { StateCreator } from "zustand";
import type { Assignment, Category, Course, DataOrigin, HypotheticalAssignment, ID, Scenario, Workspace, AssignmentOverride, CourseSettingsOverride, GradingScale } from "@/types/domain";
import type { ImportReport } from "@/lib/import/types";
import type { MergeSummary } from "@/lib/import/merge";

export interface WhatIfLayer {
  scenarios: Scenario[];
  activeScenarioId: ID | null;
}

export type SaveStatus = "idle" | "saving" | "saved" | "offline" | "error";

export interface CoreSlice {
  workspace: Workspace;
  hydrated: boolean;
  serverChecked: boolean;
  saveStatus: SaveStatus;
  saveError?: string;
  lastSavedAt?: string;
  past: WhatIfLayer[];
  future: WhatIfLayer[];
  lastGroup: { key: string; at: number } | null;
  setWorkspace: (ws: Workspace, opts?: { resetHistory?: boolean }) => void;
  setSaveStatus: (s: SaveStatus, extra?: { error?: string; at?: string }) => void;
  setHydrated: (v: boolean) => void;
  setServerChecked: (v: boolean) => void;
  /** Apply a what-if mutation with grouped undo history. */
  commitWhatIf: (mutate: (layer: WhatIfLayer) => WhatIfLayer, group?: string) => void;
  undo: () => void;
  redo: () => void;
}

export interface CourseSlice {
  updateCourse: (id: ID, patch: Partial<Course>) => void;
  addCourse: (c: Pick<Course, "name"> & Partial<Course>) => ID;
  deleteCourse: (id: ID) => void;
  deleteAllCourses: () => void;
  reorderCourses: (ids: ID[]) => void;
  addCategory: (courseId: ID, c: Partial<Category> & { name: string }) => ID;
  updateCategory: (id: ID, patch: Partial<Category>) => void;
  deleteCategory: (id: ID) => void;
  addAssignment: (a: Omit<Assignment, "id" | "source" | "flags" | "multiplier" | "excluded"> & Partial<Assignment>) => ID;
  updateAssignment: (id: ID, patch: Partial<Assignment>) => void;
  deleteAssignment: (id: ID) => void;
  setTarget: (courseId: ID, pct: number | null) => void;
  takeSnapshot: (courseIds?: ID[]) => number;
  applyImport: (report: ImportReport, origin: DataOrigin, mode: "merge" | "replace") => MergeSummary;
  loadDemo: () => void;
  clearAll: () => void;
  saveScale: (scale: GradingScale) => void;
  deleteScale: (id: ID) => void;
}

export interface ScenarioSlice {
  activeScenario: () => Scenario | null;
  ensureScenario: () => ID;
  setOverride: (assignmentId: ID, patch: Omit<AssignmentOverride, "assignmentId">, group?: string) => void;
  clearOverride: (assignmentId: ID) => void;
  addHypothetical: (h: Omit<HypotheticalAssignment, "id" | "createdAt"> & Partial<Pick<HypotheticalAssignment, "id">>) => ID;
  updateHypothetical: (id: ID, patch: Partial<HypotheticalAssignment>, group?: string) => void;
  removeHypothetical: (id: ID) => void;
  resetWhatIf: (courseId?: ID) => void;
  setActiveScenario: (id: ID | null) => void;
  createScenario: (name: string, from: "current" | "empty") => ID;
  duplicateScenario: (id: ID) => ID | null;
  renameScenario: (id: ID, name: string) => void;
  deleteScenario: (id: ID) => void;
  setScenarioTarget: (courseId: ID, pct: number | null) => void;
  setScenarioCourseSettings: (courseId: ID, patch: CourseSettingsOverride | null) => void;
  /** Set percent scores on actual or hypothetical assignments (heatmap click). */
  applyPercentScores: (scores: Record<ID, number>) => void;
}

export type WorkspaceState = CoreSlice & CourseSlice & ScenarioSlice;
export type Slice<T> = StateCreator<WorkspaceState, [["zustand/persist", unknown]], [], T>;
