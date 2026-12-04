"use client";
import { useMemo, useState } from "react";
import { Check, Copy, FlaskConical, Layers, Pencil, Plus, Trash2, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import { computeGradebook } from "@/hooks/use-gradebook";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Badge, Card, CardHeader, EmptyState, Tip } from "@/components/ui/misc";
import { Delta, GradeBadge } from "@/components/shared/grade";
import { cn, fmtPct, relativeTime } from "@/lib/utils";

export function ScenarioManager() {
  const ws = useWorkspace((s) => s.workspace);
  const settings = useSettings((s) => s.settings);
  const { setActiveScenario, createScenario, duplicateScenario, renameScenario, deleteScenario, setScenarioCourseSettings } = useWorkspace.getState();
  const [editing, setEditing] = useState<string | null>(null);
  const [compare, setCompare] = useState<string[]>(() => ws.scenarios.slice(0, 2).map((s) => s.id));
  const [expanded, setExpanded] = useState<string | null>(null);
  const p = settings.precision;

  const books = useMemo(() => {
    const actual = computeGradebook({ ...ws, activeScenarioId: null }, settings);
    const cols = compare.map((id) => ws.scenarios.find((s) => s.id === id)).filter(Boolean).map((s) => ({ s: s!, gb: computeGradebook({ ...ws, activeScenarioId: s!.id }, settings) }));
    return { actual, cols };
  }, [ws, settings, compare]);

  const active = ws.scenarios.find((s) => s.id === ws.activeScenarioId);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Scenarios"
          description="Each scenario keeps its own overrides, hypothetical assignments, targets and calculation settings. Actual imported grades are never modified."
          actions={
            <>
              {active && <Button size="sm" variant="ghost" onClick={() => setActiveScenario(null)}><Layers /> Return to actual grades</Button>}
              <Button size="sm" onClick={() => { const id = createScenario(`Scenario ${ws.scenarios.length + 1}`, "empty"); setEditing(id); setCompare((c) => [...c, id].slice(-3)); }}><Plus /> New scenario</Button>
            </>
          }
        />
        {ws.scenarios.length === 0 ? (
          <div className="p-4"><EmptyState icon={<FlaskConical />} title="No scenarios yet" description="Edit any score or add a hypothetical assignment and a Scratchpad scenario is created automatically. Try making Conservative, Expected and Optimistic versions." /></div>
        ) : (
          <ul className="divide-y divide-border">
            {ws.scenarios.map((s) => {
              const isActive = s.id === ws.activeScenarioId;
              return (
                <li key={s.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", isActive && "bg-primary/[0.04]")}>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input type="checkbox" checked={compare.includes(s.id)} onChange={(e) => setCompare((c) => (e.target.checked ? [...c, s.id].slice(-3) : c.filter((x) => x !== s.id)))} aria-label={`Compare ${s.name}`} />
                  </label>
                  <div className="min-w-0 flex-1">
                    {editing === s.id ? (
                      <Input autoFocus defaultValue={s.name} className="h-7 max-w-xs" aria-label="Scenario name" onBlur={(e) => { renameScenario(s.id, e.target.value); setEditing(null); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditing(null); }} />
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{s.name}</span>
                        {isActive && <Badge tone="primary"><Check className="size-3" /> Active</Badge>}
                      </div>
                    )}
                    <div className="mt-0.5 text-2xs text-muted-foreground">
                      {Object.keys(s.overrides).length} overrides · {s.hypotheticals.length} hypothetical · {Object.keys(s.targets).length} targets · updated {relativeTime(s.updatedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {!isActive && <Button size="sm" variant="outline" onClick={() => setActiveScenario(s.id)}>Activate</Button>}
                    <Tip content="Rename"><Button size="icon-sm" variant="ghost" aria-label={`Rename ${s.name}`} onClick={() => setEditing(s.id)}><Pencil /></Button></Tip>
                    <Tip content="Duplicate"><Button size="icon-sm" variant="ghost" aria-label={`Duplicate ${s.name}`} onClick={() => { duplicateScenario(s.id); toast.success("Scenario duplicated"); }}><Copy /></Button></Tip>
                    <Tip content="Delete"><Button size="icon-sm" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => { deleteScenario(s.id); setCompare((c) => c.filter((x) => x !== s.id)); toast("Scenario deleted", { action: { label: "Undo", onClick: () => useWorkspace.getState().undo() } }); }}><Trash2 /></Button></Tip>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {books.cols.length > 0 && (
        <Card>
          <CardHeader title="Side-by-side comparison" description="Select up to three scenarios above. Expand a class for category and assignment differences." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Class</th>
                  <th className="px-3 py-2 text-right font-medium">Actual</th>
                  {books.cols.map((c) => <th key={c.s.id} className="px-3 py-2 text-right font-medium normal-case tracking-normal">{c.s.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {books.actual.courses.map((a) => {
                  const open = expanded === a.course.id;
                  return [
                    <tr key={a.course.id} className="border-b border-border/70">
                      <td className="px-4 py-2">
                        <button className="flex items-center gap-1.5 text-left font-medium" onClick={() => setExpanded(open ? null : a.course.id)} aria-expanded={open}>
                          <ChevronRight className={cn("size-3.5 text-subtle transition-transform", open && "rotate-90")} /> {a.course.name}
                        </button>
                      </td>
                      <td className="px-3 text-right"><span className="tabular">{fmtPct(a.actual.percent, p)}</span> <GradeBadge size="sm" letter={a.actual.letter} /></td>
                      {books.cols.map((c) => {
                        const v = c.gb.byId.get(a.course.id)!;
                        return (
                          <td key={c.s.id} className="px-3 py-2 text-right">
                            <div><span className="tabular">{fmtPct(v.result.percent, p)}</span> <GradeBadge size="sm" letter={v.result.letter} /></div>
                            <div className="text-2xs"><Delta value={v.result.percent != null && a.actual.percent != null ? v.result.percent - a.actual.percent : null} /></div>
                          </td>
                        );
                      })}
                    </tr>,
                    open && (
                      <tr key={`${a.course.id}-d`} className="border-b border-border/70 bg-muted/20">
                        <td className="px-4 py-2 align-top text-xs text-muted-foreground">Categories</td>
                        <td className="px-3 py-2 align-top text-right text-xs">{a.actual.categories.map((k) => <div key={k.categoryId} className="tabular">{k.name}: {fmtPct(k.percent, 1)}</div>)}</td>
                        {books.cols.map((c) => {
                          const v = c.gb.byId.get(a.course.id)!;
                          const hyps = c.s.hypotheticals.filter((h) => h.courseId === a.course.id);
                          const ovs = a.assignments.filter((x) => c.s.overrides[x.id]);
                          return (
                            <td key={c.s.id} className="px-3 py-2 align-top text-right text-xs">
                              {v.result.categories.map((k, i) => {
                                const base = a.actual.categories[i]?.percent;
                                return <div key={k.categoryId} className={cn("tabular", base !== k.percent && "text-primary")}>{fmtPct(k.percent, 1)}</div>;
                              })}
                              {(hyps.length > 0 || ovs.length > 0) && (
                                <div className="mt-2 space-y-0.5 border-t border-border pt-1.5 text-left text-2xs text-muted-foreground">
                                  {ovs.map((x) => <div key={x.id}>✎ {x.name}: {x.earned ?? "—"} → {c.s.overrides[x.id]!.earned ?? "—"}</div>)}
                                  {hyps.map((h) => <div key={h.id}>+ {h.name}: {h.earned ?? "—"}/{h.possible}{h.enabled ? "" : " (off)"}</div>)}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ),
                  ];
                })}
              </tbody>
              <tfoot>
                <tr className="bg-muted/30 text-xs">
                  <td className="px-4 py-2 font-medium">Estimated GPA (unw. / w.)</td>
                  <td className="px-3 text-right tabular">{books.actual.gpaActual.unweighted?.toFixed(2) ?? "—"} / {books.actual.gpaActual.weighted?.toFixed(2) ?? "—"}</td>
                  {books.cols.map((c) => <td key={c.s.id} className="px-3 text-right tabular">{c.gb.gpa.unweighted?.toFixed(2) ?? "—"} / {c.gb.gpa.weighted?.toFixed(2) ?? "—"}</td>)}
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {active && (
        <Card>
          <CardHeader title={`Calculation settings in “${active.name}”`} description="Try a different grading model or missing-score policy without changing the class's real settings." />
          <ul className="divide-y divide-border">
            {ws.courses.map((c) => {
              const o = active.courseSettings[c.id] ?? {};
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <NativeSelect aria-label={`Model for ${c.name}`} className="h-7 w-44 text-xs" value={o.model ?? ""} onChange={(e) => setScenarioCourseSettings(c.id, { model: (e.target.value || undefined) as never })}>
                    <option value="">Model: as course ({c.model})</option>
                    <option value="weighted">Weighted</option>
                    <option value="points">Total points</option>
                  </NativeSelect>
                  <NativeSelect aria-label={`Missing policy for ${c.name}`} className="h-7 w-48 text-xs" value={o.missingPolicy ?? ""} onChange={(e) => setScenarioCourseSettings(c.id, { missingPolicy: (e.target.value || undefined) as never })}>
                    <option value="">Missing: as course ({c.missingPolicy})</option>
                    <option value="exclude">Don&apos;t count</option>
                    <option value="zero">Count as zero</option>
                  </NativeSelect>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
