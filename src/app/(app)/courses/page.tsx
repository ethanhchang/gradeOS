"use client";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useGradebook } from "@/hooks/use-gradebook";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import { PageHeader } from "@/components/shared/page-header";
import { RequireData } from "@/components/shared/require-data";
import { CourseCard } from "@/components/dashboard/course-card";
import { courseSnapshots, recentChange } from "@/lib/history-utils";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import type { CourseOrder } from "@/types/domain";

export default function CoursesPage() {
  const gb = useGradebook();
  const reorder = useWorkspace((s) => s.reorderCourses);
  const { settings, update } = useSettings();
  const ids = gb.courses.map((c) => c.course.id);
  const move = (i: number, d: -1 | 1) => {
    const next = [...ids];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    reorder(next);
    if (settings.courseOrder !== "manual") update({ courseOrder: "manual" });
  };
  return (
    <div>
      <PageHeader
        title="My Classes"
        description={`${gb.courses.length} classes${gb.scenario ? ` · showing scenario “${gb.scenario.name}”` : ""}`}
        actions={
          <>
            <NativeSelect aria-label="Course ordering on dashboard" value={settings.courseOrder} onChange={(e) => update({ courseOrder: e.target.value as CourseOrder })} className="h-8 w-44 text-xs">
              <option value="manual">Dashboard order: manual</option>
              <option value="name">Dashboard order: name</option>
              <option value="grade-desc">Dashboard order: highest grade</option>
              <option value="grade-asc">Dashboard order: lowest grade</option>
              <option value="period">Dashboard order: period</option>
            </NativeSelect>
            <Button size="sm" variant="outline" asChild><Link href="/import?method=manual"><Plus /> Add course</Link></Button>
          </>
        }
      />
      <RequireData>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {gb.courses.map((c, i) => (
            <div key={c.course.id} className="group relative">
              <CourseCard view={c} history={courseSnapshots(gb.ws.snapshots, c.course.id).map((x) => x.value)} change={recentChange(gb.ws.snapshots, c.course.id)} />
              <div className="absolute bottom-2.5 right-3 hidden gap-0.5 group-focus-within:flex group-hover:flex">
                <button className="rounded p-1 text-subtle hover:bg-muted hover:text-foreground disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${c.course.name} earlier`}><ArrowUp className="size-3.5" /></button>
                <button className="rounded p-1 text-subtle hover:bg-muted hover:text-foreground disabled:opacity-30" disabled={i === gb.courses.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${c.course.name} later`}><ArrowDown className="size-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </RequireData>
    </div>
  );
}
