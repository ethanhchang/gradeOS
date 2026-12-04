// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import { computeGradebook } from "@/hooks/use-gradebook";
import { buildDemoWorkspace } from "@/lib/demo";

const st = () => useWorkspace.getState();

beforeEach(() => {
  st().setWorkspace(buildDemoWorkspace(new Date("2026-12-01T12:00:00Z")), { resetHistory: true });
  st().setActiveScenario(null);
  useWorkspace.setState({ past: [], future: [], lastGroup: null });
});

function firstGraded() {
  const a = st().workspace.assignments.find((x) => x.earned != null && x.possible > 0)!;
  return a;
}

describe("workspace store", () => {
  it("what-if edits never mutate actual assignments and auto-create a scratch scenario", () => {
    const a = firstGraded();
    const before = structuredClone(a);
    st().setOverride(a.id, { earned: 0 });
    const ws = st().workspace;
    expect(ws.activeScenarioId).not.toBeNull();
    expect(ws.assignments.find((x) => x.id === a.id)).toEqual(before);
    expect(ws.scenarios.find((s) => s.id === ws.activeScenarioId)!.overrides[a.id]!.earned).toBe(0);
  });

  it("groups rapid edits of the same field into one undo step", () => {
    vi.useFakeTimers();
    const a = firstGraded();
    st().ensureScenario();
    const pastBefore = st().past.length;
    st().setOverride(a.id, { earned: 1 }, "earned");
    vi.advanceTimersByTime(100);
    st().setOverride(a.id, { earned: 2 }, "earned");
    vi.advanceTimersByTime(100);
    st().setOverride(a.id, { earned: 3 }, "earned");
    expect(st().past.length).toBe(pastBefore + 1);
    st().undo();
    expect(st().activeScenario()!.overrides[a.id]).toBeUndefined();
    st().redo();
    expect(st().activeScenario()!.overrides[a.id]!.earned).toBe(3);
    vi.advanceTimersByTime(1000);
    st().setOverride(a.id, { earned: 4 }, "earned");
    expect(st().past.length).toBe(pastBefore + 2);
    vi.useRealTimers();
  });

  it("keeps scenarios isolated from each other and from actual grades", () => {
    const a = firstGraded();
    const s1 = st().createScenario("One", "empty");
    st().setActiveScenario(s1);
    st().setOverride(a.id, { earned: 0 });
    const s2 = st().createScenario("Two", "empty");
    st().setActiveScenario(s2);
    expect(st().activeScenario()!.overrides[a.id]).toBeUndefined();

    const settings = useSettings.getState().settings;
    const one = computeGradebook({ ...st().workspace, activeScenarioId: s1 }, settings);
    const two = computeGradebook({ ...st().workspace, activeScenarioId: s2 }, settings);
    const c = one.byId.get(a.courseId)!;
    expect(c.result.percent!).toBeLessThan(c.actual.percent!);
    expect(two.byId.get(a.courseId)!.result.percent).toBeCloseTo(c.actual.percent!, 10);
  });

  it("resetWhatIf removes overrides and hypotheticals for one course only", () => {
    const [c1, c2] = st().workspace.courses;
    const a1 = st().workspace.assignments.find((x) => x.courseId === c1!.id && x.earned != null)!;
    const a2 = st().workspace.assignments.find((x) => x.courseId === c2!.id && x.earned != null)!;
    st().setOverride(a1.id, { earned: 0 });
    st().setOverride(a2.id, { earned: 0 });
    st().resetWhatIf(c1!.id);
    const s = st().activeScenario()!;
    expect(s.overrides[a1.id]).toBeUndefined();
    expect(s.overrides[a2.id]).toBeDefined();
  });
});
