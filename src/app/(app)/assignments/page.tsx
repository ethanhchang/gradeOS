"use client";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useGradebook } from "@/hooks/use-gradebook";
import { PageHeader } from "@/components/shared/page-header";
import { RequireData } from "@/components/shared/require-data";
import { VirtualList } from "@/components/shared/virtual-list";
import { Input, NativeSelect } from "@/components/ui/input";
import { Badge, Card } from "@/components/ui/misc";
import { GradeBadge } from "@/components/shared/grade";
import { letterFor } from "@/lib/calculations/letter-grade";
import { cn, fmtDate, fmtNum, fmtPct } from "@/lib/utils";

interface Row {
  id: string;
  courseId: string;
  course: string;
  category: string;
  name: string;
  due?: string;
  earned: number | null;
  possible: number;
  pct: number | null;
  letter: string | null;
  missing: boolean;
  kind: "actual" | "override" | "hypothetical";
  counts: boolean;
}

export default function AssignmentsPage() {
  return (
    <div>
      <PageHeader title="Assignments" description="Every assignment across your classes. Select one to edit it in its class workspace." />
      <RequireData><All /></RequireData>
    </div>
  );
}

function All() {
  const gb = useGradebook();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [course, setCourse] = useState("all");
  const [status, setStatus] = useState("all");
  const [source, setSource] = useState("all");
  const [sort, setSort] = useState("date-desc");

  const rows: Row[] = useMemo(() => gb.courses.flatMap((c) => {
    const cats = new Map(c.categories.map((k) => [k.id, k.name]));
    const actual = new Map(c.assignments.map((a) => [a.id, a]));
    return c.effective.map((e) => {
      const pct = e.earned != null && e.possible > 0 ? (e.earned / e.possible) * 100 : null;
      return {
        id: e.id, courseId: c.course.id, course: c.course.name, category: cats.get(e.categoryId) ?? "—", name: e.name, due: e.dueDate,
        earned: e.earned, possible: e.possible, pct, letter: e.counts ? letterFor(pct, c.scale) : null,
        missing: !!actual.get(e.id)?.flags.missing && !e.isOverridden, kind: e.isHypothetical ? "hypothetical" : e.isOverridden ? "override" : "actual", counts: e.counts,
      } satisfies Row;
    });
  }), [gb.courses]);

  const filtered = useMemo(() => {
    const term = dq.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (course !== "all" && r.courseId !== course) return false;
      if (status === "missing" && !r.missing) return false;
      if (status === "graded" && r.earned == null) return false;
      if (status === "ungraded" && r.earned != null) return false;
      if (source === "actual" && r.kind !== "actual") return false;
      if (source === "whatif" && r.kind === "actual") return false;
      if (term && !`${r.name} ${r.course} ${r.category}`.toLowerCase().includes(term)) return false;
      return true;
    });
    const s = [...list];
    if (sort === "date-desc") s.sort((a, b) => (b.due ?? "").localeCompare(a.due ?? ""));
    if (sort === "date-asc") s.sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
    if (sort === "score-asc") s.sort((a, b) => (a.pct ?? 999) - (b.pct ?? 999));
    if (sort === "score-desc") s.sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
    if (sort === "name") s.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (sort === "course") s.sort((a, b) => a.course.localeCompare(b.course) || a.category.localeCompare(b.category));
    return s;
  }, [rows, dq, course, status, source, sort]);

  return (
    <Card className="overflow-hidden">
      <div className="grid gap-2 border-b border-border p-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_150px_150px_150px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Search assignments" placeholder="Search assignments…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
        </div>
        <NativeSelect aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="all">All classes</option>
          {gb.courses.map((c) => <option key={c.course.id} value={c.course.id}>{c.course.name}</option>)}
        </NativeSelect>
        <NativeSelect aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Any status</option>
          <option value="graded">Graded</option>
          <option value="ungraded">Ungraded</option>
          <option value="missing">Missing</option>
        </NativeSelect>
        <NativeSelect aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="all">Actual & what-if</option>
          <option value="actual">Actual only</option>
          <option value="whatif">What-if only</option>
        </NativeSelect>
        <NativeSelect aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="score-desc">Highest score</option>
          <option value="score-asc">Lowest score</option>
          <option value="name">Name</option>
          <option value="course">Class & category</option>
        </NativeSelect>
      </div>
      <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_90px_110px_80px_48px] gap-3 border-b border-border px-4 py-2 text-2xs font-medium uppercase tracking-wide text-muted-foreground md:grid">
        <span>Assignment</span><span>Class · category</span><span>Due</span><span className="text-right">Score</span><span className="text-right">%</span><span />
      </div>
      {filtered.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-muted-foreground">No assignments match.</p>
      ) : (
        <VirtualList
          ariaLabel="Assignments"
          items={filtered}
          rowHeight={52}
          height={Math.min(640, filtered.length * 52)}
          render={(r) => (
            <Link href={`/courses/${r.courseId}?a=${r.id}`} className={cn("grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border/60 px-4 hover:bg-muted/40 md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_90px_110px_80px_48px]", !r.counts && "opacity-70")}>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium">{r.name}</span>
                  {r.kind === "hypothetical" && <Badge tone="primary">What-if</Badge>}
                  {r.kind === "override" && <Badge tone="primary">Override</Badge>}
                  {r.missing && <Badge tone="danger">Missing</Badge>}
                </div>
                <div className="truncate text-2xs text-muted-foreground md:hidden">{r.course} · {r.category} · {fmtDate(r.due)}</div>
              </div>
              <div className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">{r.course} · {r.category}</div>
              <div className="hidden text-xs text-muted-foreground md:block">{fmtDate(r.due)}</div>
              <div className="hidden text-right text-sm tabular md:block">{r.earned == null ? "—" : fmtNum(r.earned)} / {fmtNum(r.possible)}</div>
              <div className="hidden text-right text-sm tabular md:block">{fmtPct(r.pct, 1)}</div>
              <div className="flex justify-end"><GradeBadge size="sm" letter={r.letter} /></div>
            </Link>
          )}
        />
      )}
      <div className="border-t border-border px-4 py-2 text-xs text-muted-foreground tabular">{filtered.length} of {rows.length} assignments</div>
    </Card>
  );
}
