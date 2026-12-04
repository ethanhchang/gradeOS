"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { Plus, Trash2, Dices, Info } from "lucide-react";
import { useGradebook } from "@/hooks/use-gradebook";
import { runForecast, type ForecastGroup } from "@/lib/calculations/monte-carlo";
import { letterFor } from "@/lib/calculations/letter-grade";
import { gradeColor } from "@/lib/grade-colors";
import { useIsDark } from "@/hooks/use-is-dark";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Card, CardHeader, Label } from "@/components/ui/misc";
import { GradeBadge } from "@/components/shared/grade";
import { ChartTooltip, axisProps } from "@/components/charts/chart-tooltip";
import { fmtPct } from "@/lib/utils";

export function Forecast() {
  const gb = useGradebook();
  const dark = useIsDark();
  const [courseId, setCourseId] = useState(gb.courses[0]!.course.id);
  const view = gb.byId.get(courseId) ?? gb.courses[0]!;
  const [groups, setGroups] = useState<ForecastGroup[]>(() => [{ categoryId: view.categories[0]?.id ?? "", count: 3, possible: 100, mean: 85, sd: 8 }]);
  const [runs, setRuns] = useState(5000);
  const [seed, setSeed] = useState(42);
  const [target, setTarget] = useState(view.target);
  const p = gb.settings.precision;

  const changeCourse = (id: string) => {
    setCourseId(id);
    const v = gb.byId.get(id)!;
    setGroups([{ categoryId: v.categories[0]?.id ?? "", count: 3, possible: 100, mean: 85, sd: 8 }]);
    setTarget(v.target);
  };
  const deferred = useDeferredValue({ groups, runs, seed, target, view });
  const result = useMemo(() => {
    const valid = deferred.groups.filter((g) => g.categoryId && g.count > 0 && g.possible > 0);
    return runForecast({ course: deferred.view.course, categories: deferred.view.categories, assignments: deferred.view.assignments, scenario: gb.scenario, scale: deferred.view.scale }, valid, { runs: deferred.runs, seed: deferred.seed, target: deferred.target, maxPct: gb.settings.sliderMax });
  }, [deferred, gb.scenario, gb.settings.sliderMax]);

  const upd = (i: number, patch: Partial<ForecastGroup>) => setGroups((g) => g.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);

  return (
    <div className="space-y-4">
      <div role="note" className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-4 py-2.5 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        Grade Forecast runs a Monte Carlo <strong className="font-medium text-foreground">simulation</strong> of the assumptions you enter. Results describe those assumptions — they are not predictions or guarantees of your actual grade.
      </div>
      <Card>
        <CardHeader title="Future assignments" description="Scores are drawn from a normal distribution (mean ± variability), clipped to 0–max." />
        <div className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <Label htmlFor="fc-course">Course</Label>
              <NativeSelect id="fc-course" className="mt-1" value={courseId} onChange={(e) => changeCourse(e.target.value)}>
                {gb.courses.map((c) => <option key={c.course.id} value={c.course.id}>{c.course.name}</option>)}
              </NativeSelect>
            </div>
            <div><Label htmlFor="fc-target">Target %</Label><Input id="fc-target" className="mt-1" inputMode="decimal" value={target} onChange={(e) => setTarget(num(e.target.value))} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label htmlFor="fc-runs">Runs</Label><NativeSelect id="fc-runs" className="mt-1" value={runs} onChange={(e) => setRuns(Number(e.target.value))}>{[1000, 5000, 10000, 20000].map((r) => <option key={r} value={r}>{r.toLocaleString()}</option>)}</NativeSelect></div>
              <div><Label htmlFor="fc-seed">Seed</Label><Input id="fc-seed" className="mt-1" inputMode="numeric" value={seed} onChange={(e) => setSeed(Math.floor(num(e.target.value)))} /></div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="text-left text-2xs uppercase tracking-wide text-muted-foreground"><th className="py-1 font-medium">Category</th><th className="w-20 font-medium">Count</th><th className="w-24 font-medium">Points each</th><th className="w-24 font-medium">Expected %</th><th className="w-28 font-medium">Variability ±</th><th className="w-8" /></tr></thead>
              <tbody>
                {groups.map((g, i) => (
                  <tr key={i}>
                    <td className="py-1 pr-2"><NativeSelect aria-label="Category" value={g.categoryId} onChange={(e) => upd(i, { categoryId: e.target.value })}>{view.categories.filter((c) => !c.excluded).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect></td>
                    <td className="pr-2"><Input aria-label="Count" inputMode="numeric" value={g.count} onChange={(e) => upd(i, { count: Math.max(0, Math.min(100, Math.floor(num(e.target.value)))) })} /></td>
                    <td className="pr-2"><Input aria-label="Possible points" inputMode="decimal" value={g.possible} onChange={(e) => upd(i, { possible: Math.max(0, num(e.target.value)) })} /></td>
                    <td className="pr-2"><Input aria-label="Expected score percent" inputMode="decimal" value={g.mean} onChange={(e) => upd(i, { mean: Math.max(0, num(e.target.value)) })} /></td>
                    <td className="pr-2"><Input aria-label="Score standard deviation" inputMode="decimal" value={g.sd} onChange={(e) => upd(i, { sd: Math.max(0, num(e.target.value)) })} /></td>
                    <td><Button size="icon-sm" variant="ghost" aria-label="Remove group" disabled={groups.length <= 1} onClick={() => setGroups((x) => x.filter((_, j) => j !== i))}><Trash2 /></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setGroups((g) => [...g, { categoryId: view.categories[0]?.id ?? "", count: 2, possible: 20, mean: 90, sd: 6 }])}><Plus /> Add group</Button>
            <Button size="sm" variant="ghost" onClick={() => setSeed(Math.floor(Math.random() * 1e6))}><Dices /> New seed</Button>
          </div>
        </div>
      </Card>

      {!result ? (
        <Card className="p-6 text-sm text-muted-foreground">Add at least one future assignment with positive points.</Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card className="space-y-3 p-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">Median simulated grade</div>
              <div className="mt-1 flex items-center gap-2 text-3xl font-semibold tabular">{fmtPct(result.median, p)} <GradeBadge letter={letterFor(result.median, view.scale)} /></div>
            </div>
            <dl className="space-y-1.5 border-t border-border pt-3 text-xs">
              <div className="flex justify-between"><dt className="text-muted-foreground">Middle 50% range</dt><dd className="tabular">{fmtPct(result.p25, 1)} – {fmtPct(result.p75, 1)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">90% range (P5–P95)</dt><dd className="tabular">{fmtPct(result.p5, 1)} – {fmtPct(result.p95, 1)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Best case (+2σ)</dt><dd className="tabular">{fmtPct(result.best, p)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Worst case (−2σ)</dt><dd className="tabular">{fmtPct(result.worst, p)}</dd></div>
              <div className="flex justify-between border-t border-border pt-1.5"><dt className="text-muted-foreground">Simulated runs ≥ {target}%</dt><dd className="font-semibold tabular">{result.probTarget == null ? "—" : `${(result.probTarget * 100).toFixed(1)}%`}</dd></div>
            </dl>
            <p className="text-2xs text-subtle">{result.runs.toLocaleString()} runs · seed {result.seed} · {result.elapsedMs.toFixed(0)} ms</p>
          </Card>
          <Card>
            <CardHeader title="Distribution of simulated final grades" description="Bars coloured by letter grade; dashed line marks your target" />
            <div className="h-72 p-4">
              <ResponsiveContainer>
                <BarChart data={result.histogram.map((h) => ({ ...h, mid: (h.from + h.to) / 2, label: `${h.from.toFixed(1)}–${h.to.toFixed(1)}%` }))} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap={1}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="mid" type="number" domain={["dataMin - 1", "dataMax + 1"]} {...axisProps} tickFormatter={(v) => `${Number(v).toFixed(0)}%`} />
                  <YAxis {...axisProps} allowDecimals={false} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltip format={(v) => `${v} runs`} labelFormat={(l) => `≈ ${Number(l).toFixed(1)}%`} />} />
                  <ReferenceLine x={target} stroke="hsl(var(--foreground))" strokeDasharray="4 3" label={{ value: `Target ${target}%`, position: "top", fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />
                  <Bar dataKey="count" name="Runs" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                    {result.histogram.map((h, i) => <Cell key={i} fill={gradeColor(letterFor((h.from + h.to) / 2, view.scale), dark)} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
