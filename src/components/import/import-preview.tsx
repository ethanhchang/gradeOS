"use client";
import { useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronRight, Info } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/misc";
import type { ImportReport } from "@/lib/import/types";
import { cn, fmtDate, fmtNum } from "@/lib/utils";

export function ImportPreview({ report, onConfirm, onCancel, busy, hasExisting }: { report: ImportReport; onConfirm: (mode: "merge" | "replace") => void; onCancel: () => void; busy?: boolean; hasExisting: boolean }) {
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [openCourse, setOpenCourse] = useState<number | null>(0);
  const s = report.stats;
  const blocking = s.assignments === 0;
  const stats = [
    { label: "Courses", value: s.courses },
    { label: "Categories", value: s.categories },
    { label: "Assignments", value: s.assignments },
    { label: "Missing", value: s.missing, tone: s.missing ? "text-grade-c" : "" },
    { label: "Parsing errors", value: s.errors, tone: s.errors ? "text-grade-f" : "" },
  ];
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-4" aria-live="polite">
      <Card>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Import preview</h2>
            <p className="text-xs text-muted-foreground">Format: {report.format.toUpperCase()} · Strategy: {report.strategy}. Nothing is saved until you confirm.</p>
          </div>
          {s.duplicates > 0 && <Badge tone="warning">{s.duplicates} possible duplicates</Badge>}
        </div>
        <dl className="grid grid-cols-2 divide-border sm:grid-cols-5 sm:divide-x">
          {stats.map((x) => (
            <div key={x.label} className="px-4 py-3">
              <dt className="text-xs text-muted-foreground">{x.label}</dt>
              <dd className={cn("mt-0.5 text-xl font-semibold tabular", x.tone)}>{x.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {report.issues.length > 0 && (
        <Card className="divide-y divide-border">
          {report.issues.slice(0, 30).map((i, k) => (
            <div key={k} className="flex items-start gap-2.5 px-4 py-2 text-sm">
              {i.level === "error" ? <AlertCircle className="mt-0.5 size-4 shrink-0 text-grade-f" /> : i.level === "warning" ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-grade-c" /> : <Info className="mt-0.5 size-4 shrink-0 text-subtle" />}
              <span className="text-muted-foreground">
                {i.context && <span className="font-medium text-foreground">{i.context}: </span>}
                {i.message}
              </span>
            </div>
          ))}
        </Card>
      )}

      {report.courses.length > 0 && (
        <Card className="divide-y divide-border">
          {report.courses.map((c, ci) => {
            const n = c.categories.reduce((t, k) => t + k.assignments.length, 0);
            const open = openCourse === ci;
            return (
              <div key={ci}>
                <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/40" onClick={() => setOpenCourse(open ? null : ci)} aria-expanded={open}>
                  <ChevronRight className={cn("size-4 text-subtle transition-transform", open && "rotate-90")} />
                  <span className="flex-1 truncate text-sm font-medium">{c.name}</span>
                  {c.teacher && <span className="hidden text-xs text-muted-foreground sm:inline">{c.teacher}</span>}
                  <Badge tone="outline">{c.model === "points" ? "Total points" : "Weighted"}</Badge>
                  <span className="text-xs tabular text-muted-foreground">{n} assignments</span>
                </button>
                {open && (
                  <div className="overflow-x-auto px-4 pb-3">
                    {c.categories.map((k, ki) => (
                      <div key={ki} className="mt-2">
                        <div className="mb-1 text-xs font-medium">
                          {k.name} <span className="text-muted-foreground">· {k.weight == null ? "no weight" : `${fmtNum(k.weight)}%`}{k.dropLowest ? ` · drop ${k.dropLowest}` : ""}</span>
                        </div>
                        <table className="w-full text-xs">
                          <tbody>
                            {k.assignments.slice(0, 50).map((a, ai) => (
                              <tr key={ai} className="border-t border-border/60">
                                <td className="py-1 pr-2">{a.name}</td>
                                <td className="w-20 py-1 text-muted-foreground">{fmtDate(a.dueDate)}</td>
                                <td className="w-24 py-1 text-right tabular">{a.earned == null ? "—" : fmtNum(a.earned)} / {a.possible == null ? "?" : fmtNum(a.possible)}</td>
                                <td className="w-24 py-1 text-right">
                                  {a.flags.missing && <Badge tone="warning">Missing</Badge>}
                                  {a.flags.exempt && <Badge>Exempt</Badge>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {k.assignments.length > 50 && <p className="mt-1 text-2xs text-subtle">+ {k.assignments.length - 50} more</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        {hasExisting ? (
          <fieldset className="flex flex-wrap gap-4 text-sm">
            <legend className="sr-only">Import mode</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="mode" checked={mode === "merge"} onChange={() => setMode("merge")} className="accent-[hsl(var(--primary))]" />
              Merge with existing <span className="text-xs text-muted-foreground">(update matching, keep others)</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="mode" checked={mode === "replace"} onChange={() => setMode("replace")} className="accent-[hsl(var(--primary))]" />
              Replace all courses
            </label>
          </fieldset>
        ) : (
          <p className="text-sm text-muted-foreground">Scenarios and what-if changes are never overwritten by imports.</p>
        )}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button onClick={() => onConfirm(mode)} disabled={blocking || busy}>
            <CheckCircle2 /> Import {s.assignments} assignments
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
