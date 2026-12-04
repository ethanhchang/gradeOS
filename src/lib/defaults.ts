import type { AppSettings, Workspace } from "@/types/domain";
import { DEFAULT_SCALE, WHOLE_LETTER_SCALE } from "@/lib/calculations/letter-grade";
import { DEFAULT_GPA } from "@/lib/calculations/gpa";
import { uid, nowIso } from "@/lib/utilities/id";

export const DEFAULT_SETTINGS: AppSettings = {
  accent: "indigo",
  defaultScaleId: DEFAULT_SCALE.id,
  gpa: DEFAULT_GPA,
  precision: 2,
  sliderStep: 1,
  sliderMax: 110,
  defaultTarget: 90,
  dashboardLayout: "grid",
  dashboardSections: { gpa: true, distribution: true, timeline: true, categories: true, insights: true },
  courseOrder: "manual",
  motion: "system",
  studentName: "",
};

export function emptyWorkspace(): Workspace {
  return {
    version: 1,
    student: { id: uid("stu") },
    isDemo: false,
    gradingPeriods: [],
    courses: [],
    categories: [],
    assignments: [],
    scales: [structuredClone(DEFAULT_SCALE), structuredClone(WHOLE_LETTER_SCALE)],
    scenarios: [],
    snapshots: [],
    targets: {},
    activeScenarioId: null,
    sync: { status: "never" },
    updatedAt: nowIso(),
  };
}
