"use client";
import Link from "next/link";
import { HOSTED } from "@/lib/hosted";
import { useMemo } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, LayoutGrid, List, RefreshCw, Sparkles, Camera } from "lucide-react";
import { toast } from "sonner";
import { useGradebook } from "@/hooks/use-gradebook";
import { useSettings } from "@/stores/settings-store";
import { useWorkspace } from "@/stores/workspace-store";
import { PageHeader } from "@/components/shared/page-header";
import { RequireData } from "@/components/shared/require-data";
import { CourseCard } from "@/components/dashboard/course-card";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Tip, Badge } from "@/components/ui/misc";
import { AnimatedNumber, Delta } from "@/components/shared/grade";
import { DistributionChart } from "@/components/charts/distribution-chart";
import { TimelineChart, type Series } from "@/components/charts/timeline-chart";
import { CategoryChart } from "@/components/charts/category-chart";
import { categoryPerformance, generateInsights } from "@/lib/insights";
import { courseSnapshots, recentChange } from "@/lib/history-utils";
import { reconstructTimeline } from "@/lib/calculations/history";
import { cn, relativeTime } from "@/lib/utils";
import type { CourseView } from "@/hooks/use-gradebook";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function sortCourses(list: CourseView[], order: string): CourseView[] {
  const l = [...list];
  if (order === "name") l.sort((a, b) => a.course.name.localeCompare(b.course.name));
  if (order === "grade-desc") l.sort((a, b) => (b.result.percent ?? -1) - (a.result.percent ?? -1));
  if (order === "grade-asc") l.sort((a, b) => (a.result.percent ?? 999) - (b.result.percent ?? 999));
  if (order === "period") l.sort((a, b) => (a.course.period ?? "zz").localeCompare(b.course.period ?? "zz", undefined, { numeric: true }));
  return l;
}

export default function DashboardPage() {
  return (
    <RequireData>
      <Dashboard />
    </RequireData>
  );
}

function Dashboard() {
  const gb = useGradebook();
  const { settings, update } = useSettings();
  const takeSnapshot = useWorkspace((s) => s.takeSnapshot);
  const p = settings.precision;
  const name = settings.studentName || gb.ws.student.displayName;
  const courses = sortCourses(gb.courses, settings.courseOrder);

  const periodName = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of gb.ws.courses) if (c.gradingPeriodId) counts.set(c.gradingPeriodId, (counts.get(c.gradingPeriodId) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    return gb.ws.gradingPeriods.find((g) => g.id === top)?.name ?? null;
  }, [gb.ws]);

  const histories = useMemo(() => {
    const m = new Map<string, { points: { date: string; value: number }[]; source: "snapshots" | "reconstructed" }>();
    for (const c of gb.courses) {
      const snaps = courseSnapshots(gb.ws.snapshots, c.course.id);
      if (new Set(snaps.map((s) => s.date.slice(0, 10))).size >= 2) m.set(c.course.id, { points: snaps, source: "snapshots" });
      else m.set(c.course.id, { points: reconstructTimeline({ course: c.course, categories: c.categories, assignments: c.assignments, scale: c.scale }).map((t) => ({ date: t.date, value: t.percent! })), source: "reconstructed" });
    }
    return m;
  }, [gb.courses, gb.ws.snapshots]);
  const anyReconstructed = [...histories.values()].some((h) => h.source === "reconstructed" && h.points.length > 1);

  const insights = useMemo(() => generateInsights(gb.courses, gb.scenario), [gb.courses, gb.scenario]);
  const catPerf = useMemo(() => categoryPerformance(gb.courses, gb.scenario ? "result" : "actual"), [gb.courses, gb.scenario]);
  const aCount = gb.courses.filter((c) => c.result.letter?.startsWith("A")).length;
  const below = gb.courses.filter((c) => c.result.percent != null && c.result.percent < c.target).length;
  const series: Series[] = courses.map((c) => ({ id: c.course.id, name: c.course.name, points: histories.get(c.course.id)?.points ?? [] })).filter((s) => s.points.length > 0);

  const gpaStat = (label: string, v: number | null, actual: number | null, hint: string) => (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{label}</span>
        <Tip content={hint}><Badge tone="outline">Estimated</Badge></Tip>
      </div>
      <AnimatedNumber value={v} precision={2} className="mt-2 block text-2xl font-semibold tracking-tight" />
      <div className="mt-0.5 text-xs">
        {gb.scenario && v != null && actual != null ? <span className="text-primary">What-if <Delta value={v - actual} suffix="" className="text-primary" /></span> : <span className="text-muted-foreground">{gb.gpa.counted} classes · {gb.gpa.credits} credits</span>}
      </div>
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={[periodName, gb.scenario ? `Scenario: ${gb.scenario.name}` : "Actual grades"].filter(Boolean).join(" · ")}
        title={`${greeting()}${name ? `, ${name.split(" ")[0]}` : ""}`}
        description={<>Last synchronized {relativeTime(gb.ws.sync.lastSyncedAt)}{gb.ws.isDemo && " · Demo data — not real grades"}.</>}
        actions={
          <>
            <Tip content="Record today's actual grades as a history snapshot">
              <Button variant="outline" size="sm" onClick={() => toast.success(`Saved snapshot for ${takeSnapshot()} course(s)`)}><Camera /> Snapshot</Button>
            </Tip>
            <Button size="sm" asChild>{HOSTED ? <Link href="/import"><RefreshCw /> Import</Link> : <Link href="/import?method=connect"><RefreshCw /> Sync</Link>}</Button>
          </>
        }
      />

      {gb.ws.isDemo && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-grade-c/30 bg-grade-c/5 px-4 py-2.5 text-sm">
          <Sparkles className="size-4 text-grade-c" />
          <span className="flex-1">You&apos;re exploring <strong>demo data</strong>. Nothing here is a real grade.</span>
          <Button size="sm" variant="outline" asChild><Link href="/import">Import my grades</Link></Button>
        </div>
      )}

      {settings.dashboardSections.gpa && (
        <section aria-label="Academic summary" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {gpaStat("Unweighted GPA", gb.gpa.unweighted, gb.gpaActual.unweighted, "Estimated from current letter grades using your GPA scale in Settings. Not your official SRVUSD GPA.")}
          {gpaStat("Weighted GPA", gb.gpa.weighted, gb.gpaActual.weighted, "Adds the honors/AP bonus you configured in Settings. SRVUSD's official weighting rules are not assumed.")}
          <Card className="p-4"><div className="text-xs text-muted-foreground">Classes</div><div className="mt-2 text-2xl font-semibold tabular">{gb.courses.length}</div><div className="mt-0.5 text-xs text-muted-foreground">{gb.ws.assignments.length} assignments</div></Card>
          <Card className="p-4"><div className="text-xs text-muted-foreground">A grades</div><div className="mt-2 text-2xl font-semibold tabular text-grade-a">{aCount}</div><div className="mt-0.5 text-xs text-muted-foreground">of {gb.courses.length} classes</div></Card>
          <Card className="col-span-2 p-4 lg:col-span-1"><div className="text-xs text-muted-foreground">Below target</div><div className={cn("mt-2 text-2xl font-semibold tabular", below ? "text-grade-c" : "text-grade-a")}>{below}</div><div className="mt-0.5 text-xs text-muted-foreground">default target {settings.defaultTarget}%</div></Card>
        </section>
      )}

      <section aria-label="Courses">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Classes</h2>
          <div className="flex rounded-md border border-border p-0.5" role="radiogroup" aria-label="Layout">
            {(["grid", "list"] as const).map((l) => (
              <button key={l} role="radio" aria-checked={settings.dashboardLayout === l} aria-label={`${l} layout`} onClick={() => update({ dashboardLayout: l })} className={cn("grid h-6 w-7 place-items-center rounded-[5px] text-muted-foreground", settings.dashboardLayout === l && "bg-muted text-foreground")}>
                {l === "grid" ? <LayoutGrid className="size-3.5" /> : <List className="size-3.5" />}
              </button>
            ))}
          </div>
        </div>
        {settings.dashboardLayout === "grid" ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {courses.map((c) => <CourseCard key={c.course.id} view={c} history={(histories.get(c.course.id)?.points ?? []).map((x) => x.value)} change={recentChange(gb.ws.snapshots, c.course.id)} />)}
          </div>
        ) : (
          <Card className="divide-y divide-border overflow-hidden">
            {courses.map((c) => <CourseCard key={c.course.id} layout="list" view={c} history={(histories.get(c.course.id)?.points ?? []).map((x) => x.value)} change={recentChange(gb.ws.snapshots, c.course.id)} />)}
          </Card>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        {settings.dashboardSections.timeline && (
          <Card className="lg:col-span-2">
            <CardHeader title="Performance timeline" description={anyReconstructed ? "Includes timelines reconstructed from assignment due dates (assumes scores were entered by each due date)." : "From recorded grade snapshots."} />
            <div className="p-4">{series.length ? <TimelineChart series={series} precision={p} /> : <p className="py-10 text-center text-sm text-muted-foreground">Tracking begins with your first saved snapshot.</p>}</div>
          </Card>
        )}
        {settings.dashboardSections.distribution && (
          <Card>
            <CardHeader title="Grade distribution" description={gb.scenario ? `Scenario “${gb.scenario.name}”` : "Current letter grades"} />
            <div className="p-4"><DistributionChart letters={gb.courses.map((c) => c.result.letter)} /></div>
          </Card>
        )}
        {settings.dashboardSections.categories && (
          <Card className="lg:col-span-2">
            <CardHeader title="Category performance" description="Pooled earned ÷ possible across classes, grouped by category type" />
            <div className="p-4">{catPerf.length ? <CategoryChart data={catPerf} /> : <p className="text-sm text-muted-foreground">No graded categories yet.</p>}</div>
          </Card>
        )}
        {settings.dashboardSections.insights && (
          <Card>
            <CardHeader title="Insights" description="Descriptive, from your data only" />
            <ul className="divide-y divide-border">
              {insights.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">Nothing notable right now.</li>}
              {insights.map((i) => {
                const Icon = i.tone === "critical" ? AlertCircle : i.tone === "warning" ? AlertTriangle : i.tone === "positive" ? CheckCircle2 : Info;
                const color = i.tone === "critical" ? "text-grade-f" : i.tone === "warning" ? "text-grade-c" : i.tone === "positive" ? "text-grade-a" : "text-primary";
                const body = <span className="text-sm text-muted-foreground">{i.text}</span>;
                return (
                  <li key={i.id} className="flex gap-2.5 px-4 py-2.5">
                    <Icon className={cn("mt-0.5 size-4 shrink-0", color)} aria-label={i.tone} />
                    {i.courseId ? <Link href={`/courses/${i.courseId}`} className="hover:underline">{body}</Link> : body}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
