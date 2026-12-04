"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, FlaskConical, Grid3x3, MoreHorizontal, Plus, RotateCcw, Settings2, Target, FilePlus2 } from "lucide-react";
import { toast } from "sonner";
import { useGradebook } from "@/hooks/use-gradebook";
import { useWorkspace } from "@/stores/workspace-store";
import { useUi } from "@/stores/ui-store";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Tip, Badge } from "@/components/ui/misc";
import { Input } from "@/components/ui/input";
import { AnimatedNumber, Delta, GradeBadge } from "@/components/shared/grade";
import { CategoryBreakdown } from "@/components/courses/category-breakdown";
import { AssignmentList } from "@/components/courses/assignment-list";
import { CourseSettingsDialog } from "@/components/courses/course-settings-dialog";
import { AddActualDialog } from "@/components/courses/add-actual-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { gradeClasses } from "@/lib/grade-colors";
import { recentChange } from "@/lib/history-utils";
import { cn, modKey, relativeTime } from "@/lib/utils";

export default function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const gb = useGradebook();
  const view = gb.byId.get(id);
  const search = useSearchParams();
  const highlight = search.get("a");
  const openAdd = useUi((s) => s.openAdd);
  const resetWhatIf = useWorkspace((s) => s.resetWhatIf);
  const setTarget = useWorkspace((s) => s.setTarget);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [actualOpen, setActualOpen] = useState(false);
  const mod = modKey();

  useEffect(() => {
    if (!highlight) return;
    const t = setTimeout(() => document.getElementById(`asg-${highlight}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    return () => clearTimeout(t);
  }, [highlight]);

  if (!view) {
    return <EmptyState title="Course not found" description="It may have been deleted or replaced by a new import." action={<Button asChild variant="outline"><Link href="/courses">Back to classes</Link></Button>} />;
  }
  const r = view.result;
  const g = gradeClasses(r.letter);
  const p = gb.settings.precision;
  const change = recentChange(gb.ws.snapshots, id);
  const delta = view.hasWhatIf && r.percent != null && view.actual.percent != null ? r.percent - view.actual.percent : null;
  const reported = view.course.reported;

  return (
    <div className="space-y-5">
      <Link href="/courses" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> All classes</Link>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{view.course.name}</h1>
              <Badge tone="outline">{r.model === "weighted" ? "Weighted" : "Total points"}</Badge>
              {view.course.gpaWeighted && <Badge tone="outline">Honors/AP</Badge>}
              {gb.scenario && <Badge tone="primary"><FlaskConical className="size-3" /> {gb.scenario.name}</Badge>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {[view.course.teacher, view.course.period && `Period ${view.course.period}`, `Synced ${relativeTime(view.course.source.importedAt ?? gb.ws.sync.lastSyncedAt)}`].filter(Boolean).join(" · ")}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Tip content="Add hypothetical assignment" shortcut={`${mod} ⇧ A`}>
                <Button size="sm" onClick={() => openAdd(id)}><Plus /> Hypothetical</Button>
              </Tip>
              <Tip content="Reset what-if changes for this class" shortcut={`${mod} ⇧ R (all)`}>
                <Button size="sm" variant="outline" disabled={!view.hasWhatIf} onClick={() => { resetWhatIf(id); toast("What-if changes reset", { action: { label: "Undo", onClick: () => useWorkspace.getState().undo() } }); }}><RotateCcw /> Reset</Button>
              </Tip>
              <Button size="sm" variant="outline" asChild><Link href={`/heatmap?course=${id}`}><Grid3x3 /> Heatmap</Link></Button>
              <Button size="sm" variant="outline" asChild><Link href={`/planner?course=${id}`}><Target /> Planner</Link></Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onSelect={() => setSettingsOpen(true)}><Settings2 /> Course settings & categories</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setActualOpen(true)}><FilePlus2 /> Add actual assignment</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <div className="flex items-stretch gap-6">
            <div className="text-right">
              <div className="text-xs text-muted-foreground">{gb.scenario && view.hasWhatIf ? "What-if grade" : "Current grade"}</div>
              <div className="mt-1 flex items-center justify-end gap-2">
                <AnimatedNumber value={r.percent} precision={p} suffix="%" className={cn("text-4xl font-semibold tracking-tight", g.text)} />
                <GradeBadge letter={r.letter} size="lg" />
              </div>
              <div className="mt-1 text-xs">
                {delta != null ? <span className="text-primary">vs actual {view.actual.percent?.toFixed(p)}% · <Delta value={delta} className="text-primary" /></span> : <Tip content={change == null ? "Trend appears after two snapshots" : "Change since previous snapshot"}><span>Trend <Delta value={change} /></span></Tip>}
              </div>
              {reported?.percent != null && (
                <div className={cn("mt-1 text-2xs", Math.abs(reported.percent - (view.actual.percent ?? 0)) > 0.05 ? "text-grade-c" : "text-muted-foreground")}>
                  Infinite Campus reported {reported.percent.toFixed(2)}%{reported.letter ? ` ${reported.letter}` : ""}
                </div>
              )}
            </div>
            <div className="w-px bg-border" aria-hidden />
            <div>
              <label htmlFor="target" className="text-xs text-muted-foreground">Target</label>
              <div className="mt-1 flex items-center gap-1">
                <Input id="target" key={view.target} defaultValue={view.target} inputMode="decimal" className="h-9 w-20 text-lg font-semibold" onBlur={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n > 0 && n <= 200) setTarget(id, n); else e.target.value = String(view.target); }} />
                <span className="text-muted-foreground">%</span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">{r.percent == null ? "—" : r.percent >= view.target ? <span className="text-grade-a">Target met</span> : `${(view.target - r.percent).toFixed(p)} pts to go`}</div>
            </div>
          </div>
        </div>
      </Card>

      <CategoryBreakdown view={view} />
      <AssignmentList view={view} scenario={gb.scenario} highlightId={highlight} />

      <CourseSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} course={view.course} categories={view.categories} />
      <AddActualDialog open={actualOpen} onOpenChange={setActualOpen} courseId={id} categories={view.categories} />
    </div>
  );
}
