import type { Scenario } from "@/types/domain";
import { uid, nowIso } from "@/lib/utilities/id";
import type { ScenarioSlice, Slice, WhatIfLayer } from "./types";

function newScenario(name: string): Scenario {
  const now = nowIso();
  return { id: uid("scn"), name, overrides: {}, hypotheticals: [], targets: {}, courseSettings: {}, createdAt: now, updatedAt: now };
}

/** Update the active scenario inside a layer (creating a scratch scenario if none). */
function withActive(layer: WhatIfLayer, fn: (s: Scenario) => void): WhatIfLayer {
  let scenarios = layer.scenarios;
  let activeId = layer.activeScenarioId;
  if (!activeId || !scenarios.some((s) => s.id === activeId)) {
    const s = newScenario(uniqueName(scenarios, "Scratchpad"));
    scenarios = [...scenarios, s];
    activeId = s.id;
  }
  return {
    activeScenarioId: activeId,
    scenarios: scenarios.map((s) => {
      if (s.id !== activeId) return s;
      const copy: Scenario = { ...s, overrides: { ...s.overrides }, hypotheticals: [...s.hypotheticals], targets: { ...s.targets }, courseSettings: { ...s.courseSettings }, updatedAt: nowIso() };
      fn(copy);
      return copy;
    }),
  };
}

function uniqueName(list: Scenario[], base: string) {
  if (!list.some((s) => s.name === base)) return base;
  let i = 2;
  while (list.some((s) => s.name === `${base} ${i}`)) i++;
  return `${base} ${i}`;
}

export const createScenarioSlice: Slice<ScenarioSlice> = (set, get) => ({
  activeScenario: () => {
    const ws = get().workspace;
    return ws.scenarios.find((s) => s.id === ws.activeScenarioId) ?? null;
  },
  ensureScenario: () => {
    const existing = get().activeScenario();
    if (existing) return existing.id;
    get().commitWhatIf((l) => withActive(l, () => undefined), "ensure");
    return get().workspace.activeScenarioId!;
  },
  setOverride: (assignmentId, patch, group) =>
    get().commitWhatIf((l) => withActive(l, (s) => {
      s.overrides[assignmentId] = { ...(s.overrides[assignmentId] ?? {}), ...patch, assignmentId };
    }), group ? `ovr:${assignmentId}:${group}` : undefined),
  clearOverride: (assignmentId) =>
    get().commitWhatIf((l) => withActive(l, (s) => {
      delete s.overrides[assignmentId];
    })),
  addHypothetical: (h) => {
    const id = h.id ?? uid("hyp");
    get().commitWhatIf((l) => withActive(l, (s) => {
      s.hypotheticals.push({ ...h, id, createdAt: nowIso() });
    }));
    return id;
  },
  updateHypothetical: (id, patch, group) =>
    get().commitWhatIf((l) => withActive(l, (s) => {
      s.hypotheticals = s.hypotheticals.map((h) => (h.id === id ? { ...h, ...patch, id } : h));
    }), group ? `hyp:${id}:${group}` : undefined),
  removeHypothetical: (id) =>
    get().commitWhatIf((l) => withActive(l, (s) => {
      s.hypotheticals = s.hypotheticals.filter((h) => h.id !== id);
    })),
  resetWhatIf: (courseId) => {
    if (!get().activeScenario()) return;
    const ws = get().workspace;
    const ids = courseId ? new Set(ws.assignments.filter((a) => a.courseId === courseId).map((a) => a.id)) : null;
    get().commitWhatIf((l) => withActive(l, (s) => {
      if (!courseId) {
        s.overrides = {};
        s.hypotheticals = [];
        s.courseSettings = {};
        return;
      }
      for (const k of Object.keys(s.overrides)) if (ids!.has(k)) delete s.overrides[k];
      s.hypotheticals = s.hypotheticals.filter((h) => h.courseId !== courseId);
      delete s.courseSettings[courseId];
    }));
  },
  setActiveScenario: (id) => get().commitWhatIf((l) => ({ ...l, activeScenarioId: id })),
  createScenario: (name, from) => {
    const base = from === "current" ? get().activeScenario() : null;
    const s: Scenario = base ? { ...structuredClone(base), id: uid("scn"), name, createdAt: nowIso(), updatedAt: nowIso() } : newScenario(name);
    s.name = uniqueName(get().workspace.scenarios, name.trim() || "Scenario");
    get().commitWhatIf((l) => ({ scenarios: [...l.scenarios, s], activeScenarioId: s.id }));
    return s.id;
  },
  duplicateScenario: (id) => {
    const src = get().workspace.scenarios.find((s) => s.id === id);
    if (!src) return null;
    const copy: Scenario = { ...structuredClone(src), id: uid("scn"), name: uniqueName(get().workspace.scenarios, `${src.name} copy`), createdAt: nowIso(), updatedAt: nowIso() };
    get().commitWhatIf((l) => ({ ...l, scenarios: [...l.scenarios, copy] }));
    return copy.id;
  },
  renameScenario: (id, name) =>
    get().commitWhatIf((l) => ({ ...l, scenarios: l.scenarios.map((s) => (s.id === id ? { ...s, name: name.trim().slice(0, 80) || s.name, updatedAt: nowIso() } : s)) })),
  deleteScenario: (id) =>
    get().commitWhatIf((l) => ({ scenarios: l.scenarios.filter((s) => s.id !== id), activeScenarioId: l.activeScenarioId === id ? null : l.activeScenarioId })),
  setScenarioTarget: (courseId, pct) =>
    get().commitWhatIf((l) => withActive(l, (s) => {
      if (pct == null) delete s.targets[courseId];
      else s.targets[courseId] = pct;
    })),
  setScenarioCourseSettings: (courseId, patch) =>
    get().commitWhatIf((l) => withActive(l, (s) => {
      if (!patch) delete s.courseSettings[courseId];
      else s.courseSettings[courseId] = { ...(s.courseSettings[courseId] ?? {}), ...patch };
    })),
  applyPercentScores: (scores) => {
    const ws = get().workspace;
    get().commitWhatIf((l) => withActive(l, (s) => {
      for (const [id, pct] of Object.entries(scores)) {
        const h = s.hypotheticals.find((x) => x.id === id);
        if (h) {
          s.hypotheticals = s.hypotheticals.map((x) => (x.id === id ? { ...x, earned: round4((pct / 100) * x.possible), enabled: true } : x));
          continue;
        }
        const a = ws.assignments.find((x) => x.id === id);
        if (!a) continue;
        const possible = s.overrides[id]?.possible ?? a.possible;
        s.overrides[id] = { ...(s.overrides[id] ?? {}), assignmentId: id, earned: round4((pct / 100) * possible) };
      }
    }));
  },
});

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;
