"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { emptyWorkspace } from "@/lib/defaults";
import { nowIso } from "@/lib/utilities/id";
import { createCourseSlice } from "./course-store";
import { createScenarioSlice } from "./scenario-store";
import type { WhatIfLayer, WorkspaceState } from "./types";

const HISTORY_LIMIT = 100;
const GROUP_WINDOW_MS = 700;

export const useWorkspace = create<WorkspaceState>()(
  persist(
    (set, get, api) => ({
      workspace: emptyWorkspace(),
      hydrated: false,
      serverChecked: false,
      saveStatus: "idle",
      past: [],
      future: [],
      lastGroup: null,
      setWorkspace: (workspace, opts) => set(opts?.resetHistory ? { workspace, past: [], future: [], lastGroup: null } : { workspace }),
      setSaveStatus: (saveStatus, extra) => set({ saveStatus, saveError: extra?.error, ...(extra?.at ? { lastSavedAt: extra.at } : {}) }),
      setHydrated: (hydrated) => set({ hydrated }),
      setServerChecked: (serverChecked) => set({ serverChecked }),
      commitWhatIf: (mutate, group) => {
        const s = get();
        const current: WhatIfLayer = { scenarios: s.workspace.scenarios, activeScenarioId: s.workspace.activeScenarioId };
        const next = mutate(current);
        const now = Date.now();
        const grouped = !!group && s.lastGroup?.key === group && now - s.lastGroup.at < GROUP_WINDOW_MS;
        const past = grouped ? s.past : [...s.past, current].slice(-HISTORY_LIMIT);
        set({
          workspace: { ...s.workspace, scenarios: next.scenarios, activeScenarioId: next.activeScenarioId, updatedAt: nowIso() },
          past,
          future: [],
          lastGroup: group ? { key: group, at: now } : null,
        });
      },
      undo: () => {
        const s = get();
        const prev = s.past[s.past.length - 1];
        if (!prev) return;
        const current: WhatIfLayer = { scenarios: s.workspace.scenarios, activeScenarioId: s.workspace.activeScenarioId };
        set({
          workspace: { ...s.workspace, ...prev, updatedAt: nowIso() },
          past: s.past.slice(0, -1),
          future: [current, ...s.future].slice(0, HISTORY_LIMIT),
          lastGroup: null,
        });
      },
      redo: () => {
        const s = get();
        const next = s.future[0];
        if (!next) return;
        const current: WhatIfLayer = { scenarios: s.workspace.scenarios, activeScenarioId: s.workspace.activeScenarioId };
        set({
          workspace: { ...s.workspace, ...next, updatedAt: nowIso() },
          past: [...s.past, current].slice(-HISTORY_LIMIT),
          future: s.future.slice(1),
          lastGroup: null,
        });
      },
      ...createCourseSlice(set, get, api),
      ...createScenarioSlice(set, get, api),
    }),
    {
      name: "gradeos-workspace",
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ workspace: s.workspace }),
    },
  ),
);

export type { WorkspaceState } from "./types";
