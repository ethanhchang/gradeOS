"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { AlertCircle, FlaskConical } from "lucide-react";
import type { CourseView } from "@/hooks/use-gradebook";
import { AnimatedNumber, Delta, GradeBadge, Sparkline } from "@/components/shared/grade";
import { Badge, Progress, Tip } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { gradeClasses } from "@/lib/grade-colors";
import { pointsFor } from "@/lib/calculations/gpa";
import { useSettings } from "@/stores/settings-store";

export function CourseCard({ view, history, change, layout = "grid" }: { view: CourseView; history: number[]; change: number | null; layout?: "grid" | "list" }) {
  const { precision, gpa } = useSettings((s) => s.settings);
  const r = view.result;
  const g = gradeClasses(r.letter);
  const pts = pointsFor(r.letter, gpa);
  const progress = r.percent == null ? 0 : Math.min(100, (r.percent / view.target) * 100);
  const met = r.percent != null && r.percent >= view.target;
  const whatIfDelta = view.hasWhatIf && r.percent != null && view.actual.percent != null ? r.percent - view.actual.percent : null;

  if (layout === "list") {
    return (
      <Link href={`/courses/${view.course.id}`} className="group grid grid-cols-[1fr_auto] items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/40 sm:grid-cols-[minmax(0,2fr)_100px_80px_120px_90px]">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{view.course.name}</div>
          <div className="truncate text-xs text-muted-foreground">{[view.course.teacher, view.course.period && `Period ${view.course.period}`].filter(Boolean).join(" · ") || "—"}</div>
        </div>
        <div className="flex items-center justify-end gap-2">
          <AnimatedNumber value={r.percent} precision={precision} suffix="%" className={cn("text-sm font-semibold", g.text)} />
          <GradeBadge letter={r.letter} size="sm" />
        </div>
        <div className="hidden text-right text-xs sm:block"><Delta value={change} /></div>
        <div className="hidden sm:block"><Progress value={progress} label={`Progress to ${view.target}% target`} barClassName={met ? "bg-grade-a" : undefined} /></div>
        <div className="hidden justify-end sm:flex"><Sparkline points={history} width={80} height={22} letterColor={g.text} /></div>
      </Link>
    );
  }

  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <Link
        href={`/courses/${view.course.id}`}
        className="group flex h-full flex-col rounded-lg border border-border bg-card p-4 transition-[border-color,box-shadow] hover:border-input hover:shadow-[0_1px_0_0_hsl(var(--border)),0_8px_24px_-12px_rgb(0_0_0/0.25)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold tracking-tight">{view.course.name}</h3>
            <p className="truncate text-xs text-muted-foreground">{[view.course.teacher, view.course.period && `Period ${view.course.period}`].filter(Boolean).join(" · ") || "No teacher listed"}</p>
          </div>
          <GradeBadge letter={r.letter} />
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <AnimatedNumber value={r.percent} precision={precision} suffix="%" className={cn("text-3xl font-semibold tracking-tight", g.text)} />
            <div className="mt-1 flex items-center gap-2 text-xs">
              {whatIfDelta != null ? (
                <Tip content="Difference from actual grade in the active scenario">
                  <span className="inline-flex items-center gap-1 text-primary"><FlaskConical className="size-3" /> <Delta value={whatIfDelta} className="text-primary" /></span>
                </Tip>
              ) : (
                <Tip content={change == null ? "Changes appear after two or more recorded snapshots" : "Change since the previous snapshot"}>
                  <span><Delta value={change} /></span>
                </Tip>
              )}
            </div>
          </div>
          <Sparkline points={history} letterColor={g.text} />
        </div>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-2xs text-muted-foreground">
            <span>Target {view.target}%</span>
            <span className={met ? "text-grade-a" : undefined}>{met ? "On target" : r.percent == null ? "—" : `${(view.target - r.percent).toFixed(precision)} pts to go`}</span>
          </div>
          <Progress value={progress} label={`Progress to ${view.target}% target`} barClassName={met ? "bg-grade-a" : undefined} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3 text-2xs text-muted-foreground">
          <span className="tabular">{view.assignments.length} assignments</span>
          <span aria-hidden>·</span>
          <span className="tabular">{pts == null ? "— GPA pts" : `${pts.toFixed(1)} GPA pts${view.course.gpaWeighted ? " · weighted" : ""}`}</span>
          {view.actual.missingCount > 0 && (
            <Badge tone="danger" className="ml-auto"><AlertCircle className="size-3" /> {view.actual.missingCount} missing</Badge>
          )}
        </div>
      </Link>
    </motion.div>
  );
}
