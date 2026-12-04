"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, FlaskConical, XCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useGradebook } from "@/hooks/use-gradebook";
import { useWorkspace } from "@/stores/workspace-store";
import { PageHeader } from "@/components/shared/page-header";
import { RequireData } from "@/components/shared/require-data";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Badge, Card, CardHeader, Label, Switch } from "@/components/ui/misc";
import { GradeBadge } from "@/components/shared/grade";
import { planFuture } from "@/lib/calculations/target-planner";
import { letterFor, sortedTiers } from "@/lib/calculations/letter-grade";
import { gradeClasses } from "@/lib/grade-colors";
import { cn, fmtNum, fmtPct } from "@/lib/utils";
import { categoryGroup } from "@/lib/insights";

export default function PlannerPage() {
  return (
    <div>
      <PageHeader title="Target Planner" description="Work backwards from the grade you want: GradeOS finds the minimum score needed on future assignments, using each class's real grading rules." />
      <RequireData><Planner /></RequireData>
    </div>
  );
}

function Planner() {
  const gb = useGradebook();
  const params = useSearchParams();
  const router = useRouter();
  const addHyp = useWorkspace((s) => s.addHypothetical);
  const courseId = params.get("course") && gb.byId.has(params.get("course")!) ? params.get("course")! : gb.courses[0]!.course.id;
  const view = gb.byId.get(courseId)!;
  const cats = view.categories.filter((c) => !c.excluded);
  const p = gb.settings.precision;

  const [target, setTarget] = useState<number>(view.target);
  const [categoryId, setCategoryId] = useState(cats[0]?.id ?? "");
  const [count, setCount] = useState(1);
  const [possible, setPossible] = useState(100);
  const [allowExtra, setAllowExtra] = useState(false);

  useEffect(() => {
    setTarget(view.target);
    const test = cats.find((c) => categoryGroup(c.name) === "Assessments") ?? cats[0];
    setCategoryId(test?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const maxPct = allowExtra ? gb.settings.sliderMax : 100;
  const valid = !!categoryId && count >= 1 && count <= 50 && possible > 0 && target > 0;
  const plan = useMemo(() => (valid ? planFuture({ course: view.course, categories: view.categories, assignments: view.assignments, scenario: gb.scenario, scale: view.scale }, { categoryId, count, possibleEach: possible, target, maxPct }) : null), [valid, view, gb.scenario, categoryId, count, possible, target, maxPct]);
  const tiers = sortedTiers(view.scale).filter((t) => t.min > 0);
  const targetLetter = letterFor(target, view.scale);
  const catName = view.categories.find((c) => c.id === categoryId)?.name ?? "";

  const quick = (label: string, apply: () => void) => (
    <button onClick={apply} className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-input hover:text-foreground">{label}</button>
  );
  const assess = cats.find((c) => categoryGroup(c.name) === "Assessments");
  const hw = cats.find((c) => categoryGroup(c.name) === "Homework");
  const aMin = view.scale.tiers.find((t) => t.letter === "A")?.min;
  const bpMin = view.scale.tiers.find((t) => t.letter === "B+")?.min;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {assess && aMin != null && quick(`What do I need on my next ${assess.name.toLowerCase().replace(/s$/, "")} to get an A?`, () => { setCategoryId(assess.id); setCount(1); setPossible(100); setTarget(aMin); setAllowExtra(false); })}
        {hw && bpMin != null && quick(`What average across 5 ${hw.name.toLowerCase()} keeps a B+?`, () => { setCategoryId(hw.id); setCount(5); setPossible(10); setTarget(bpMin); setAllowExtra(false); })}
        {quick("Can I still achieve 95%?", () => { setTarget(95); setAllowExtra(false); })}
      </div>
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Card className="space-y-4 p-4">
          <div>
            <Label htmlFor="pl-course">Course</Label>
            <NativeSelect id="pl-course" className="mt-1" value={courseId} onChange={(e) => router.replace(`/planner?course=${e.target.value}`)}>
              {gb.courses.map((c) => <option key={c.course.id} value={c.course.id}>{c.course.name}</option>)}
            </NativeSelect>
            <p className="mt-1 text-xs text-muted-foreground">Currently {fmtPct(view.result.percent, p)} {view.result.letter ?? ""}{gb.scenario ? ` in “${gb.scenario.name}”` : ""}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="pl-letter">Target letter</Label>
              <NativeSelect id="pl-letter" className="mt-1" value={tiers.find((t) => t.min === target)?.letter ?? ""} onChange={(e) => { const t = tiers.find((x) => x.letter === e.target.value); if (t) setTarget(t.min); }}>
                <option value="">Custom</option>
                {tiers.map((t) => <option key={t.letter} value={t.letter}>{t.letter} (≥{t.min}%)</option>)}
              </NativeSelect>
            </div>
            <div>
              <Label htmlFor="pl-pct">Target %</Label>
              <Input id="pl-pct" className="mt-1" inputMode="decimal" value={target} onChange={(e) => setTarget(Number(e.target.value) || 0)} aria-invalid={!(target > 0)} />
            </div>
          </div>
          <div>
            <Label htmlFor="pl-cat">Category of future work</Label>
            <NativeSelect id="pl-cat" className="mt-1" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}{view.result.model === "weighted" ? ` (${fmtNum(c.weight)}%)` : ""}</option>)}
            </NativeSelect>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="pl-count">Future assignments</Label>
              <Input id="pl-count" className="mt-1" inputMode="numeric" value={count} onChange={(e) => setCount(Math.max(0, Math.min(50, Math.floor(Number(e.target.value) || 0))))} aria-invalid={count < 1} />
            </div>
            <div>
              <Label htmlFor="pl-pos">Points each</Label>
              <Input id="pl-pos" className="mt-1" inputMode="decimal" value={possible} onChange={(e) => setPossible(Number(e.target.value) || 0)} aria-invalid={!(possible > 0)} />
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Allow extra credit (up to {gb.settings.sliderMax}%)</span>
            <Switch checked={allowExtra} onCheckedChange={setAllowExtra} />
          </label>
        </Card>

        {!plan ? (
          <Card className="p-6 text-sm text-muted-foreground">Enter a target, a category and at least one future assignment with positive points.</Card>
        ) : (
          <div className="space-y-4">
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {plan.achievable ? <CheckCircle2 className="size-4 text-grade-a" /> : <XCircle className="size-4 text-grade-f" />}
                    {plan.alreadyMet ? "Already secured" : plan.achievable ? "Achievable" : "Not achievable under these assumptions"}
                    <Badge tone="outline">Target {target}% {targetLetter ? `· ${targetLetter}` : ""}</Badge>
                  </div>
                  <p className="mt-2 max-w-xl text-sm text-muted-foreground">{plan.explanation}</p>
                </div>
                {plan.achievable && !plan.alreadyMet && (
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">Required on {count === 1 ? "it" : "each"}</div>
                    <div className={cn("text-4xl font-semibold tracking-tight tabular", gradeClasses(letterFor(plan.requiredPct, view.scale)).text)}>{fmtPct(plan.requiredPct, p)}</div>
                    <div className="text-xs text-muted-foreground tabular">{fmtNum(plan.requiredPointsEach, 2)} / {possible} pts</div>
                  </div>
                )}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 text-sm sm:grid-cols-4">
                <div><dt className="text-xs text-muted-foreground">Max achievable</dt><dd className="mt-0.5 flex items-center gap-1.5 font-semibold tabular">{fmtPct(plan.maxAchievable, p)} <GradeBadge size="sm" letter={letterFor(plan.maxAchievable, view.scale)} /></dd></div>
                <div><dt className="text-xs text-muted-foreground">If all score 0%</dt><dd className="mt-0.5 flex items-center gap-1.5 font-semibold tabular">{fmtPct(plan.minAchievable, p)} <GradeBadge size="sm" letter={letterFor(plan.minAchievable, view.scale)} /></dd></div>
                <div><dt className="text-xs text-muted-foreground">Category</dt><dd className="mt-0.5 font-semibold">{catName}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Score ceiling</dt><dd className="mt-0.5 font-semibold tabular">{maxPct}%</dd></div>
              </dl>
              {plan.achievable && !plan.alreadyMet && (
                <Button
                  className="mt-4"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const pct = Math.ceil(plan.requiredPct! * 100) / 100;
                    for (let i = 0; i < count; i++) addHyp({ courseId, categoryId, name: count === 1 ? `Planned ${catName.toLowerCase()}` : `Planned ${catName.toLowerCase()} ${i + 1}`, type: "custom", earned: Number(((pct / 100) * possible).toFixed(4)), possible, multiplier: 1, enabled: true });
                    toast.success(`Added ${count} hypothetical assignment${count > 1 ? "s" : ""} at ${pct}%`, { action: { label: "Open course", onClick: () => router.push(`/courses/${courseId}`) } });
                  }}
                >
                  <FlaskConical /> Add as hypothetical{count > 1 ? "s" : ""}
                </Button>
              )}
            </Card>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader title="Grade by uniform score" description={`Same score on all ${count} future assignment${count > 1 ? "s" : ""}`} />
                <ul className="divide-y divide-border">
                  {plan.table.map((row) => {
                    const l = letterFor(row.grade, view.scale);
                    const ok = row.grade != null && row.grade >= target - 1e-9;
                    return (
                      <li key={row.pct} className="flex items-center gap-3 px-4 py-1.5 text-sm">
                        <span className="w-12 tabular text-muted-foreground">{row.pct}%</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden><div className={cn("h-full rounded-full", gradeClasses(l).bg)} style={{ width: `${Math.max(0, Math.min(100, row.grade ?? 0))}%` }} /></div>
                        <span className="w-20 text-right tabular">{fmtPct(row.grade, p)}</span>
                        <GradeBadge size="sm" letter={l} />
                        <span className="w-4">{ok ? <CheckCircle2 className="size-3.5 text-grade-a" aria-label="meets target" /> : null}</span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
              {plan.alternatives.length > 0 ? (
                <Card>
                  <CardHeader title="Alternative combinations" description={`Score on the first assignment → minimum needed on each of the other ${count - 1}`} />
                  <ul className="max-h-[420px] divide-y divide-border overflow-y-auto">
                    {plan.alternatives.map((a) => (
                      <li key={a.first} className="flex items-center justify-between px-4 py-1.5 text-sm">
                        <span className="tabular">First: {a.first}%</span>
                        <span className={cn("tabular", a.rest == null ? "text-grade-f" : "text-foreground")}>{a.rest == null ? "Not reachable" : a.rest === 0 ? "Any score" : `Rest: ≥ ${a.rest.toFixed(p)}%`}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : (
                <Card className="p-5 text-sm text-muted-foreground">
                  <Sparkles className="mb-2 size-4 text-primary" />
                  Increase “Future assignments” to 2 or more to see alternative score combinations — e.g. how a strong first test lowers what you need later.
                </Card>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
