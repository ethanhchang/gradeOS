"use client";
import type { CourseView } from "@/hooks/use-gradebook";
import { letterFor } from "@/lib/calculations/letter-grade";
import { GradeBadge } from "@/components/shared/grade";
import { Badge, Card, CardHeader, Tip } from "@/components/ui/misc";
import { gradeClasses } from "@/lib/grade-colors";
import { cn, fmtNum, fmtPct } from "@/lib/utils";
import { useSettings } from "@/stores/settings-store";

export function CategoryBreakdown({ view }: { view: CourseView }) {
  const p = useSettings((s) => s.settings.precision);
  const r = view.result;
  const actualById = new Map(view.actual.categories.map((c) => [c.categoryId, c]));
  return (
    <Card>
      <CardHeader
        title="Category breakdown"
        description={r.model === "weighted" ? `Weighted categories · ${view.course.weightPolicy === "normalize" ? "weights normalized to graded categories" : "raw weights"}` : "Total points — category weights are not used"}
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Category averages and contributions for {view.course.name}</caption>
          <thead>
            <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="px-4 py-2 font-medium">Category</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Weight</th>
              <th scope="col" className="px-2 py-2 font-medium">Average</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Points</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Graded</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Contribution</th>
            </tr>
          </thead>
          <tbody>
            {r.categories.map((c) => {
              const letter = letterFor(c.percent, view.scale);
              const g = gradeClasses(letter);
              const a = actualById.get(c.categoryId);
              const changed = view.hasWhatIf && a && a.percent !== c.percent;
              return (
                <tr key={c.categoryId} id={`cat-${c.categoryId}`} className="border-b border-border/70 last:border-0">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{c.name}</span>
                      {c.excluded && <Badge>Excluded</Badge>}
                      {c.extraCredit && <Badge tone="success">Extra credit</Badge>}
                      {c.droppedIds.length > 0 && <Badge tone="outline">−{c.droppedIds.length} dropped</Badge>}
                    </div>
                  </td>
                  <td className="px-2 text-right tabular text-muted-foreground">
                    {r.model === "weighted" ? (
                      <Tip content={`Applied weight after normalization: ${fmtNum(c.effectiveWeight, 2)}%`}>
                        <span>{fmtNum(c.weight)}%</span>
                      </Tip>
                    ) : (
                      <span title="Share of total possible points">{fmtNum(c.effectiveWeight, 1)}%</span>
                    )}
                  </td>
                  <td className="w-[28%] px-2">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <div className={cn("h-full rounded-full transition-[width] duration-300", g.bg)} style={{ width: `${Math.min(100, c.percent ?? 0)}%` }} />
                      </div>
                      <span className={cn("w-16 text-right tabular", g.text)}>{fmtPct(c.percent, p)}</span>
                      <GradeBadge letter={letter} size="sm" />
                    </div>
                    {changed && <div className="mt-0.5 text-right text-2xs text-muted-foreground">actual {fmtPct(a!.percent, p)}</div>}
                  </td>
                  <td className="px-2 text-right tabular text-muted-foreground">{fmtNum(c.earned)} / {fmtNum(c.possible)}</td>
                  <td className="px-2 text-right tabular text-muted-foreground">{c.gradedCount}/{c.assignmentCount}</td>
                  <td className="px-4 text-right tabular font-medium">{c.percent == null && !c.extraCredit ? <span className="text-subtle">—</span> : `${c.contribution.toFixed(p)} pts`}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-border bg-muted/30">
              <td className="px-4 py-2 font-medium">Overall</td>
              <td />
              <td className="px-2 text-right font-semibold tabular" colSpan={2}>{fmtPct(r.percent, p)}</td>
              <td />
              <td className="px-4 text-right font-semibold tabular">{r.percent == null ? "—" : `${r.percent.toFixed(p)} pts`}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {r.warnings.length > 0 && (
        <ul className="border-t border-border px-4 py-2.5 text-xs text-grade-c">
          {r.warnings.map((w) => <li key={w}>• {w}</li>)}
        </ul>
      )}
    </Card>
  );
}
