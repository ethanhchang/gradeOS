"use client";
import { useMemo, useState } from "react";
import { Camera, History as HistoryIcon, Info } from "lucide-react";
import { toast } from "sonner";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useGradebook, computeGradebook } from "@/hooks/use-gradebook";
import { useWorkspace } from "@/stores/workspace-store";
import { PageHeader } from "@/components/shared/page-header";
import { RequireData } from "@/components/shared/require-data";
import { TimelineChart, type Series } from "@/components/charts/timeline-chart";
import { ChartTooltip, axisProps } from "@/components/charts/chart-tooltip";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Card, CardHeader, EmptyState } from "@/components/ui/misc";
import { Delta, GradeBadge } from "@/components/shared/grade";
import { reconstructTimeline } from "@/lib/calculations/history";
import { courseSnapshots } from "@/lib/history-utils";
import { fmtDate, fmtPct } from "@/lib/utils";

export default function HistoryPage() {
  const takeSnapshot = useWorkspace((s) => s.takeSnapshot);
  return (
    <div>
      <PageHeader
        title="Grade History"
        description="Recorded snapshots of your actual grades. A snapshot is saved on every import and whenever you take one manually."
        actions={<Button size="sm" variant="outline" onClick={() => toast.success(`Saved snapshot for ${takeSnapshot()} course(s)`)}><Camera /> Take snapshot</Button>}
      />
      <RequireData><History /></RequireData>
    </div>
  );
}

function History() {
  const gb = useGradebook();
  const p = gb.settings.precision;
  const [courseId, setCourseId] = useState<string>("all");
  const view = courseId === "all" ? null : gb.byId.get(courseId) ?? null;
  const snapDates = useMemo(() => [...new Set(gb.ws.snapshots.map((s) => s.takenAt.slice(0, 10)))].sort(), [gb.ws.snapshots]);
  const hasHistory = snapDates.length >= 2;

  const overall: Series[] = useMemo(
    () => gb.courses.filter((c) => courseId === "all" || c.course.id === courseId).map((c) => ({ id: c.course.id, name: c.course.name, points: courseSnapshots(gb.ws.snapshots, c.course.id) })).filter((s) => s.points.length),
    [gb.courses, gb.ws.snapshots, courseId],
  );
  const categorySeries: Series[] = useMemo(() => {
    if (!view) return [];
    const snaps = gb.ws.snapshots.filter((s) => s.courseId === view.course.id).sort((a, b) => a.takenAt.localeCompare(b.takenAt));
    return view.categories.map((k) => ({ id: k.id, name: k.name, points: snaps.flatMap((s) => { const c = s.categories.find((x) => x.categoryId === k.id); return c?.percent != null ? [{ date: s.takenAt, value: c.percent }] : []; }) })).filter((s) => s.points.length);
  }, [view, gb.ws.snapshots]);
  const reconstructed: Series[] = useMemo(() => {
    if (hasHistory) return [];
    return gb.courses.filter((c) => courseId === "all" || c.course.id === courseId).map((c) => ({ id: c.course.id, name: c.course.name, points: reconstructTimeline({ course: c.course, categories: c.categories, assignments: c.assignments, scale: c.scale }).map((t) => ({ date: t.date, value: t.percent! })) })).filter((s) => s.points.length > 1);
  }, [hasHistory, gb.courses, courseId]);
  const assignmentTrend = useMemo(() => {
    if (!view) return [];
    return view.assignments.filter((a) => a.dueDate && a.earned != null && a.possible > 0 && !a.excluded && !a.flags.exempt).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)).map((a) => ({ date: a.dueDate!, name: a.name, pct: (a.earned! / a.possible) * 100 }));
  }, [view]);

  // Comparison sources: current actual, each snapshot date, each scenario
  const sources = useMemo(() => [
    { id: "current", label: "Current actual grades" },
    ...snapDates.slice().reverse().map((d) => ({ id: `snap:${d}`, label: `Snapshot ${fmtDate(d, { month: "short", day: "numeric", year: "numeric" })}` })),
    ...gb.ws.scenarios.map((s) => ({ id: `scn:${s.id}`, label: `Scenario: ${s.name}` })),
  ], [snapDates, gb.ws.scenarios]);
  const [a, setA] = useState(sources[2]?.id.startsWith("snap:") ? sources[2].id : sources[1]?.id ?? "current");
  const [b, setB] = useState("current");
  const valuesFor = (src: string) => {
    const m = new Map<string, { pct: number | null; letter: string | null }>();
    if (src === "current" || src.startsWith("scn:")) {
      const book = src === "current" ? computeGradebook({ ...gb.ws, activeScenarioId: null }, gb.settings) : computeGradebook({ ...gb.ws, activeScenarioId: src.slice(4) }, gb.settings);
      for (const c of book.courses) m.set(c.course.id, { pct: src === "current" ? c.actual.percent : c.result.percent, letter: src === "current" ? c.actual.letter : c.result.letter });
    } else {
      const d = src.slice(5);
      for (const c of gb.ws.courses) {
        const s = gb.ws.snapshots.filter((x) => x.courseId === c.id && x.takenAt.slice(0, 10) <= d).sort((x, y) => x.takenAt.localeCompare(y.takenAt)).pop();
        m.set(c.id, { pct: s?.percent ?? null, letter: s?.letter ?? null });
      }
    }
    return m;
  };
  const va = useMemo(() => valuesFor(a), [a, gb]); // eslint-disable-line react-hooks/exhaustive-deps
  const vb = useMemo(() => valuesFor(b), [b, gb]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect aria-label="Course" className="w-64" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="all">All classes</option>
          {gb.courses.map((c) => <option key={c.course.id} value={c.course.id}>{c.course.name}</option>)}
        </NativeSelect>
        <span className="text-xs text-muted-foreground">{gb.ws.snapshots.length} snapshots on {snapDates.length} day{snapDates.length === 1 ? "" : "s"}</span>
      </div>

      {!hasHistory && (
        <div role="note" className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>History tracking begins with your first saved snapshot{snapDates.length === 1 ? ` (${fmtDate(snapDates[0], { month: "short", day: "numeric" })})` : ""}. Snapshots accumulate as you re-import. Until then, the chart below is <strong className="font-medium text-foreground">reconstructed from assignment due dates</strong> — it assumes each score was entered by its due date, so it is an approximation, not a record.</span>
        </div>
      )}

      <Card>
        <CardHeader title="Overall course grade" description={hasHistory ? "Recorded snapshots" : "Reconstructed from due dates"} />
        <div className="p-4">
          {(hasHistory ? overall : reconstructed).length ? <TimelineChart series={hasHistory ? overall : reconstructed} precision={p} target={view?.target} height={300} /> : <EmptyState icon={<HistoryIcon />} title="No history yet" description="Import grades or take a snapshot to begin tracking." />}
        </div>
      </Card>

      {view && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader title="Category averages" description="From recorded snapshots" />
            <div className="p-4">{categorySeries.some((s) => s.points.length > 1) ? <TimelineChart series={categorySeries} precision={1} /> : <p className="py-8 text-center text-sm text-muted-foreground">Needs at least two snapshots.</p>}</div>
          </Card>
          <Card>
            <CardHeader title="Assignment performance" description="Each graded assignment's score by due date" />
            <div className="h-64 p-4">
              {assignmentTrend.length ? (
                <ResponsiveContainer>
                  <LineChart data={assignmentTrend} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" {...axisProps} tickFormatter={(d) => fmtDate(String(d))} minTickGap={24} />
                    <YAxis {...axisProps} domain={[(min: number) => Math.max(0, Math.floor(min / 10) * 10), (max: number) => Math.max(100, Math.ceil(max))]} tickFormatter={(v) => `${v}%`} />
                    <Tooltip content={({ active, payload }) => active && payload?.[0] ? <ChartTooltip active payload={[{ name: String(payload[0].payload.name), value: Number(payload[0].value), color: "hsl(var(--primary))" }]} label={fmtDate(String(payload[0].payload.date))} format={(v) => `${v.toFixed(1)}%`} /> : null} />
                    <Line dataKey="pct" name="Score" stroke="hsl(var(--primary))" strokeWidth={1.5} strokeOpacity={0.5} dot={{ r: 3, strokeWidth: 0, fill: "hsl(var(--primary))" }} activeDot={{ r: 5 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className="py-8 text-center text-sm text-muted-foreground">No dated, graded assignments.</p>}
            </div>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader
          title="Compare"
          description="Snapshots, current grades and saved scenarios"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect aria-label="Compare from" className="h-7 w-52 text-xs" value={a} onChange={(e) => setA(e.target.value)}>{sources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</NativeSelect>
              <span className="text-xs text-muted-foreground">→</span>
              <NativeSelect aria-label="Compare to" className="h-7 w-52 text-xs" value={b} onChange={(e) => setB(e.target.value)}>{sources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</NativeSelect>
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-muted-foreground"><th className="px-4 py-2 font-medium">Class</th><th className="px-3 text-right font-medium">From</th><th className="px-3 text-right font-medium">To</th><th className="px-4 text-right font-medium">Change</th></tr></thead>
            <tbody>
              {gb.courses.map((c) => {
                const x = va.get(c.course.id);
                const y = vb.get(c.course.id);
                return (
                  <tr key={c.course.id} className="border-b border-border/70 last:border-0">
                    <td className="px-4 py-2 font-medium">{c.course.name}</td>
                    <td className="px-3 text-right"><span className="tabular">{fmtPct(x?.pct, p)}</span> <GradeBadge size="sm" letter={x?.letter} /></td>
                    <td className="px-3 text-right"><span className="tabular">{fmtPct(y?.pct, p)}</span> <GradeBadge size="sm" letter={y?.letter} /></td>
                    <td className="px-4 text-right text-xs"><Delta value={x?.pct != null && y?.pct != null ? y.pct - x.pct : null} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
