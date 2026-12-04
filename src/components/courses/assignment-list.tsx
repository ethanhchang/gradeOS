"use client";
import { useMemo, useState } from "react";
import { ArrowDownUp, Filter } from "lucide-react";
import type { CourseView } from "@/hooks/use-gradebook";
import type { Scenario } from "@/types/domain";
import { AssignmentRow } from "./assignment-row";
import { Card } from "@/components/ui/misc";
import { Input, NativeSelect } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type SortKey = "category" | "date-desc" | "date-asc" | "name" | "score-desc" | "score-asc";

export function AssignmentList({ view, scenario, highlightId }: { view: CourseView; scenario: Scenario | null; highlightId?: string | null }) {
  const [sort, setSort] = useState<SortKey>("category");
  const [cat, setCat] = useState("all");
  const [graded, setGraded] = useState<"all" | "graded" | "ungraded">("all");
  const [source, setSource] = useState<"all" | "actual" | "whatif">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const actualById = useMemo(() => new Map(view.assignments.map((a) => [a.id, a])), [view.assignments]);
  const hypById = useMemo(() => new Map((scenario?.hypotheticals ?? []).map((h) => [h.id, h])), [scenario]);
  const catName = useMemo(() => new Map(view.categories.map((c) => [c.id, c.name])), [view.categories]);
  const dropped = useMemo(() => new Set(view.result.categories.flatMap((c) => c.droppedIds)), [view.result]);

  const rows = useMemo(() => {
    let list = view.effective.filter((e) => {
      if (cat !== "all" && e.categoryId !== cat) return false;
      if (graded === "graded" && e.earned == null) return false;
      if (graded === "ungraded" && e.earned != null) return false;
      if (source === "actual" && (e.isHypothetical || e.isOverridden)) return false;
      if (source === "whatif" && !(e.isHypothetical || e.isOverridden)) return false;
      if (from && (!e.dueDate || e.dueDate < from)) return false;
      if (to && (!e.dueDate || e.dueDate > to)) return false;
      return true;
    });
    const pct = (e: (typeof list)[number]) => (e.earned != null && e.possible > 0 ? e.earned / e.possible : -1);
    const catOrder = new Map(view.categories.map((c, i) => [c.id, i]));
    list = [...list].sort((a, b) => {
      switch (sort) {
        case "date-asc": return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
        case "date-desc": return (b.dueDate ?? "").localeCompare(a.dueDate ?? "");
        case "name": return a.name.localeCompare(b.name, undefined, { numeric: true });
        case "score-desc": return pct(b) - pct(a);
        case "score-asc": return (pct(a) === -1 ? 9 : pct(a)) - (pct(b) === -1 ? 9 : pct(b));
        default: return (catOrder.get(a.categoryId)! - catOrder.get(b.categoryId)!) || Number(a.isHypothetical) - Number(b.isHypothetical) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
      }
    });
    return list;
  }, [view, cat, graded, source, from, to, sort]);

  const groups = useMemo(() => {
    if (sort !== "category") return [{ id: "all", name: null as string | null, rows }];
    return view.categories.map((c) => ({ id: c.id, name: c.name as string | null, rows: rows.filter((r) => r.categoryId === c.id) })).filter((g) => g.rows.length);
  }, [rows, sort, view.categories]);

  const active = cat !== "all" || graded !== "all" || source !== "all" || from || to;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <h2 className="mr-auto text-sm font-semibold">Assignments <span className="ml-1 text-xs font-normal text-muted-foreground tabular">{rows.length} shown</span></h2>
        <div className="flex items-center gap-1.5">
          <ArrowDownUp className="size-3.5 text-subtle" aria-hidden />
          <NativeSelect aria-label="Sort assignments" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-7 w-auto text-xs">
            <option value="category">Group by category</option>
            <option value="date-desc">Newest first</option>
            <option value="date-asc">Oldest first</option>
            <option value="name">Name</option>
            <option value="score-desc">Highest score</option>
            <option value="score-asc">Lowest score</option>
          </NativeSelect>
        </div>
        <Button variant={active ? "secondary" : "ghost"} size="sm" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
          <Filter /> Filters{active ? " •" : ""}
        </Button>
      </div>
      {showFilters && (
        <div className="grid gap-2 border-b border-border bg-muted/20 px-4 py-3 sm:grid-cols-5">
          <NativeSelect aria-label="Category filter" value={cat} onChange={(e) => setCat(e.target.value)} className="h-7 text-xs">
            <option value="all">All categories</option>
            {view.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Graded filter" value={graded} onChange={(e) => setGraded(e.target.value as typeof graded)} className="h-7 text-xs">
            <option value="all">Graded & ungraded</option>
            <option value="graded">Graded only</option>
            <option value="ungraded">Ungraded only</option>
          </NativeSelect>
          <NativeSelect aria-label="Source filter" value={source} onChange={(e) => setSource(e.target.value as typeof source)} className="h-7 text-xs">
            <option value="all">Actual & what-if</option>
            <option value="actual">Actual only</option>
            <option value="whatif">What-if only</option>
          </NativeSelect>
          <Input type="date" aria-label="Due on or after" value={from} onChange={(e) => setFrom(e.target.value)} className="h-7 text-xs" />
          <Input type="date" aria-label="Due on or before" value={to} onChange={(e) => setTo(e.target.value)} className="h-7 text-xs" />
        </div>
      )}
      {rows.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">No assignments match.</p>
      ) : (
        groups.map((g) => (
          <section key={g.id} aria-label={g.name ?? "Assignments"}>
            {g.name && (
              <h3 className="sticky top-14 z-10 border-b border-border bg-card/95 px-4 py-1.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur">
                {g.name} <span className="font-normal tabular">· {g.rows.length}</span>
              </h3>
            )}
            {g.rows.map((e) => (
              <AssignmentRow
                key={e.id}
                eff={e}
                actual={actualById.get(e.id)}
                hyp={hypById.get(e.id)}
                categoryName={catName.get(e.categoryId) ?? "—"}
                scale={view.scale}
                dropped={dropped.has(e.id)}
                highlight={highlightId === e.id}
              />
            ))}
          </section>
        ))
      )}
    </Card>
  );
}
