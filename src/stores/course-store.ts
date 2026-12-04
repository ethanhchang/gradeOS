import type { Assignment, Category, Course } from "@/types/domain";
import { uid, nowIso } from "@/lib/utilities/id";
import { mergeImport, snapshotOf } from "@/lib/import/merge";
import { buildDemoWorkspace } from "@/lib/demo";
import { emptyWorkspace } from "@/lib/defaults";
import { DEFAULT_SCALE } from "@/lib/calculations/letter-grade";
import type { CourseSlice, Slice } from "./types";

const EMPTY_FLAGS = { missing: false, late: false, incomplete: false, exempt: false, dropped: false, turnedIn: false };

export const createCourseSlice: Slice<CourseSlice> = (set, get) => {
  const mutate = (fn: (ws: ReturnType<typeof get>["workspace"]) => void) =>
    set((s) => {
      const ws = structuredClone(s.workspace);
      fn(ws);
      ws.updatedAt = nowIso();
      return { workspace: ws };
    });

  return {
    updateCourse: (id, patch) => mutate((ws) => {
      const c = ws.courses.find((x) => x.id === id);
      if (c) Object.assign(c, patch, { id });
    }),
    addCourse: (c) => {
      const id = uid("crs");
      mutate((ws) => {
        const course: Course = {
          id, model: "weighted", weightPolicy: "normalize", missingPolicy: "exclude", dropMode: "lowest-percent", letterRounding: null,
          credits: 5, gpaWeighted: false, includeInGpa: true, sortOrder: ws.courses.length, source: { origin: "manual" }, ...c,
        };
        ws.courses.push(course);
        if (ws.isDemo) ws.isDemo = false;
      });
      return id;
    },
    deleteCourse: (id) => mutate((ws) => {
      ws.courses = ws.courses.filter((c) => c.id !== id);
      ws.categories = ws.categories.filter((c) => c.courseId !== id);
      const removed = new Set(ws.assignments.filter((a) => a.courseId === id).map((a) => a.id));
      ws.assignments = ws.assignments.filter((a) => a.courseId !== id);
      ws.snapshots = ws.snapshots.filter((s) => s.courseId !== id);
      delete ws.targets[id];
      for (const s of ws.scenarios) {
        s.hypotheticals = s.hypotheticals.filter((h) => h.courseId !== id);
        for (const k of Object.keys(s.overrides)) if (removed.has(k)) delete s.overrides[k];
        delete s.targets[id];
        delete s.courseSettings[id];
      }
    }),
    deleteAllCourses: () => mutate((ws) => {
      ws.courses = [];
      ws.categories = [];
      ws.assignments = [];
      ws.snapshots = [];
      ws.targets = {};
      for (const s of ws.scenarios) {
        s.hypotheticals = [];
        s.overrides = {};
      }
      ws.isDemo = false;
    }),
    reorderCourses: (ids) => mutate((ws) => {
      ids.forEach((id, i) => {
        const c = ws.courses.find((x) => x.id === id);
        if (c) c.sortOrder = i;
      });
      ws.courses.sort((a, b) => a.sortOrder - b.sortOrder);
    }),
    addCategory: (courseId, c) => {
      const id = uid("cat");
      mutate((ws) => {
        const cat: Category = { id, courseId, weight: 0, dropLowest: 0, excluded: false, extraCredit: false, sortOrder: ws.categories.filter((k) => k.courseId === courseId).length, ...c };
        ws.categories.push(cat);
      });
      return id;
    },
    updateCategory: (id, patch) => mutate((ws) => {
      const c = ws.categories.find((x) => x.id === id);
      if (c) Object.assign(c, patch, { id, courseId: c.courseId });
    }),
    deleteCategory: (id) => mutate((ws) => {
      const removed = new Set(ws.assignments.filter((a) => a.categoryId === id).map((a) => a.id));
      ws.categories = ws.categories.filter((c) => c.id !== id);
      ws.assignments = ws.assignments.filter((a) => a.categoryId !== id);
      for (const s of ws.scenarios) {
        s.hypotheticals = s.hypotheticals.filter((h) => h.categoryId !== id);
        for (const k of Object.keys(s.overrides)) if (removed.has(k)) delete s.overrides[k];
      }
    }),
    addAssignment: (a) => {
      const id = uid("asg");
      mutate((ws) => {
        const asg: Assignment = { multiplier: 1, excluded: false, flags: { ...EMPTY_FLAGS }, source: { origin: "manual" }, ...a, id };
        ws.assignments.push(asg);
      });
      return id;
    },
    updateAssignment: (id, patch) => mutate((ws) => {
      const a = ws.assignments.find((x) => x.id === id);
      if (a) Object.assign(a, patch, { id });
    }),
    deleteAssignment: (id) => mutate((ws) => {
      ws.assignments = ws.assignments.filter((a) => a.id !== id);
      for (const s of ws.scenarios) delete s.overrides[id];
    }),
    setTarget: (courseId, pct) => mutate((ws) => {
      if (pct == null) delete ws.targets[courseId];
      else ws.targets[courseId] = pct;
    }),
    takeSnapshot: (courseIds) => {
      let n = 0;
      mutate((ws) => {
        const now = nowIso();
        for (const c of ws.courses) {
          if (courseIds && !courseIds.includes(c.id)) continue;
          const scale = ws.scales.find((s) => s.id === c.scaleId) ?? DEFAULT_SCALE;
          ws.snapshots.push(snapshotOf(ws, c, scale, now, "manual"));
          n++;
        }
      });
      return n;
    },
    applyImport: (report, origin, mode) => {
      const { workspace, summary } = mergeImport(get().workspace, report, origin, { mode });
      set({ workspace, past: [], future: [], lastGroup: null });
      return summary;
    },
    loadDemo: () => set({ workspace: buildDemoWorkspace(new Date()), past: [], future: [], lastGroup: null }),
    saveScale: (scale) => mutate((ws) => {
      const i = ws.scales.findIndex((x) => x.id === scale.id);
      if (i >= 0) ws.scales[i] = structuredClone(scale);
      else ws.scales.push(structuredClone(scale));
    }),
    deleteScale: (id) => mutate((ws) => {
      ws.scales = ws.scales.filter((x) => x.id !== id);
      for (const c of ws.courses) if (c.scaleId === id) delete c.scaleId;
    }),
    clearAll: () => set({ workspace: emptyWorkspace(), past: [], future: [], lastGroup: null }),
  };
};
