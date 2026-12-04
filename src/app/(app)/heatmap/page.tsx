"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Lock, Minus, Plus, Timer } from "lucide-react";
import { toast } from "sonner";
import { useGradebook } from "@/hooks/use-gradebook";
import { useWorkspace } from "@/stores/workspace-store";
import { useUi } from "@/stores/ui-store";
import { PageHeader } from "@/components/shared/page-header";
import { RequireData } from "@/components/shared/require-data";
import { HeatmapCanvas, type HeatmapHandle } from "@/components/heatmap/heatmap-canvas";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Card, EmptyState, Label, Tip } from "@/components/ui/misc";
import { prepareCourse } from "@/lib/calculations/engine";
import { generateHeatmap } from "@/lib/calculations/heatmap";
import { sortedTiers } from "@/lib/calculations/letter-grade";
import { gradeColor } from "@/lib/grade-colors";
import { useIsDark } from "@/hooks/use-is-dark";
import { download, fmtPct } from "@/lib/utils";

export default function HeatmapPage() {
  return (
    <div>
      <PageHeader title="Grade Heatmap" description="Every combination of scores on two assignments, and the course grade each one produces. Hover or use arrow keys to inspect; click or press Enter to apply." />
      <RequireData>
        <Heatmap />
      </RequireData>
    </div>
  );
}

function Heatmap() {
  const gb = useGradebook();
  const params = useSearchParams();
  const router = useRouter();
  const dark = useIsDark();
  const courseId = params.get("course") && gb.byId.has(params.get("course")!) ? params.get("course")! : gb.courses[0]!.course.id;
  const view = gb.byId.get(courseId)!;
  const apply = useWorkspace((s) => s.applyPercentScores);
  const openAdd = useUi((s) => s.openAdd);
  const sliderMax = gb.settings.sliderMax;

  const options = useMemo(() => {
    const hyps = (gb.scenario?.hypotheticals ?? []).filter((h) => h.courseId === courseId);
    const catName = new Map(view.categories.map((c) => [c.id, c.name]));
    return [
      ...hyps.map((h) => ({ id: h.id, label: `${h.name} (what-if)`, short: h.name, cat: catName.get(h.categoryId) })),
      ...view.assignments.filter((a) => a.possible > 0).map((a) => ({ id: a.id, label: a.name, short: a.name, cat: catName.get(a.categoryId) })),
    ];
  }, [gb.scenario, courseId, view]);

  const hypIds = useMemo(() => (gb.scenario?.hypotheticals ?? []).filter((h) => h.courseId === courseId).map((h) => h.id), [gb.scenario, courseId]);
  const [x, setX] = useState<string>("");
  const [y, setY] = useState<string>("");
  const [step, setStep] = useState(5);
  const [zoom, setZoom] = useState(1);
  const [target, setTarget] = useState<number | null>(view.target);
  const ref = useRef<HeatmapHandle>(null);

  useEffect(() => {
    setX(hypIds[0] ?? "");
    setY(hypIds[1] ?? "");
    setTarget(view.target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);
  useEffect(() => {
    if (!x && hypIds[0]) setX(hypIds[0]);
    if (!y && hypIds[1]) setY(hypIds[1]);
  }, [hypIds, x, y]);

  const ready = !!x && !!y && x !== y && options.some((o) => o.id === x) && options.some((o) => o.id === y);
  const prepared = useMemo(() => prepareCourse({ course: view.course, categories: view.categories, assignments: view.assignments, scenario: gb.scenario, scale: view.scale }), [view, gb.scenario]);
  const data = useMemo(() => (ready ? generateHeatmap(prepared, x, y, { min: 0, max: sliderMax, step }) : null), [prepared, ready, x, y, step, sliderMax]);

  const currentPct = (id: string) => {
    const e = view.effective.find((a) => a.id === id);
    return e && e.earned != null && e.possible > 0 ? (e.earned / e.possible) * 100 : null;
  };
  const baseCell = Math.max(5, Math.min(36, Math.floor(620 / ((sliderMax / step) + 1))));
  const cellSize = Math.round(baseCell * zoom);
  const lx = options.find((o) => o.id === x)?.short ?? "Assignment 1";
  const ly = options.find((o) => o.id === y)?.short ?? "Assignment 2";

  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <Label htmlFor="hm-course">Course</Label>
          <NativeSelect id="hm-course" className="mt-1" value={courseId} onChange={(e) => router.replace(`/heatmap?course=${e.target.value}`)}>
            {gb.courses.map((c) => <option key={c.course.id} value={c.course.id}>{c.course.name}</option>)}
          </NativeSelect>
        </div>
        <div className="lg:col-span-2">
          <Label htmlFor="hm-x">Assignment 1 (horizontal)</Label>
          <NativeSelect id="hm-x" className="mt-1" value={x} onChange={(e) => setX(e.target.value)}>
            <option value="">Choose…</option>
            {options.map((o) => <option key={o.id} value={o.id} disabled={o.id === y}>{o.label}{o.cat ? ` · ${o.cat}` : ""}</option>)}
          </NativeSelect>
        </div>
        <div className="lg:col-span-2">
          <Label htmlFor="hm-y">Assignment 2 (vertical)</Label>
          <NativeSelect id="hm-y" className="mt-1" value={y} onChange={(e) => setY(e.target.value)}>
            <option value="">Choose…</option>
            {options.map((o) => <option key={o.id} value={o.id} disabled={o.id === x}>{o.label}{o.cat ? ` · ${o.cat}` : ""}</option>)}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="hm-step">Grid resolution</Label>
          <NativeSelect id="hm-step" className="mt-1" value={step} onChange={(e) => setStep(Number(e.target.value))}>
            {[1, 2, 5, 10].map((s) => <option key={s} value={s}>{s}%</option>)}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="hm-target">Target grade (%)</Label>
          <Input id="hm-target" className="mt-1" inputMode="decimal" value={target ?? ""} onChange={(e) => setTarget(e.target.value === "" ? null : Number(e.target.value) || 0)} />
        </div>
        <div>
          <Label>Zoom</Label>
          <div className="mt-1 flex items-center gap-1">
            <Button variant="outline" size="icon" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}><Minus /></Button>
            <span className="w-12 text-center text-sm tabular">{Math.round(zoom * 100)}%</span>
            <Button variant="outline" size="icon" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}><Plus /></Button>
          </div>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3 lg:justify-end">
          {data && <span className="mr-auto flex items-center gap-1 text-xs text-subtle lg:mr-0"><Timer className="size-3.5" /> {data.xs.length * data.ys.length} cells · {data.elapsedMs.toFixed(1)} ms</span>}
          <Button
            variant="outline"
            disabled={!data}
            onClick={async () => {
              const blob = await ref.current?.exportPng(`${view.course.name}: ${lx} × ${ly}`);
              if (blob) download(`gradeos-heatmap-${view.course.name.replace(/\W+/g, "-").toLowerCase()}.png`, blob, "image/png");
            }}
          >
            <Download /> Export PNG
          </Button>
        </div>
      </Card>

      {!ready ? (
        <EmptyState
          icon={<Lock />}
          title="Choose two assignments to unlock the heatmap"
          description="The heatmap unlocks automatically when this course has two hypothetical assignments, or when you pick any two assignments above."
          action={<Button onClick={() => openAdd(courseId)}><Plus /> Add hypothetical assignment</Button>}
        />
      ) : data && (
        <div className="grid gap-4 xl:grid-cols-[1fr_260px]">
          <Card className="overflow-auto p-4">
            <HeatmapCanvas
              ref={ref}
              data={data}
              labelX={lx}
              labelY={ly}
              target={target}
              current={{ x: currentPct(x), y: currentPct(y) }}
              cellSize={cellSize}
              precision={gb.settings.precision}
              onApply={(xp, yp) => {
                apply({ [x]: xp, [y]: yp });
                toast.success(`Applied ${lx} ${xp}% and ${ly} ${yp}%`, { action: { label: "Undo", onClick: () => useWorkspace.getState().undo() } });
              }}
            />
          </Card>
          <div className="space-y-4">
            <Card className="p-4 text-sm">
              <h3 className="text-xs font-medium text-muted-foreground">Current</h3>
              <div className="mt-1 text-2xl font-semibold tabular">{fmtPct(view.result.percent, gb.settings.precision)}</div>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><dt className="text-muted-foreground">▲ Highest achievable</dt><dd className="tabular">{fmtPct(data.maxValue, gb.settings.precision)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">▼ Lowest achievable</dt><dd className="tabular">{fmtPct(data.minValue, gb.settings.precision)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Cells reaching target</dt><dd className="tabular">{target == null ? "—" : `${Math.round((Array.from(data.values).filter((v) => v >= target - 1e-9).length / data.values.length) * 100)}%`}</dd></div>
              </dl>
            </Card>
            <Card className="p-4">
              <h3 className="mb-2 text-xs font-medium text-muted-foreground">Legend</h3>
              <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                {sortedTiers(view.scale).map((t) => (
                  <li key={t.letter} className="flex items-center gap-2">
                    <span className="size-3 rounded-sm" style={{ background: gradeColor(t.letter, dark) }} aria-hidden />
                    <span className="font-medium">{t.letter}</span>
                    <span className="ml-auto tabular text-muted-foreground">≥{t.min}</span>
                  </li>
                ))}
              </ul>
              <ul className="mt-3 space-y-1 border-t border-border pt-3 text-2xs text-muted-foreground">
                <li>○ current scores · ▲ highest · ▼ lowest</li>
                <li>Thin lines: letter-grade boundaries</li>
                <li>Dashed line: target boundary; faded cells miss the target</li>
              </ul>
            </Card>
            <Tip content="Shift + arrow keys move 5 cells">
              <p className="px-1 text-2xs text-subtle">Keyboard: focus the map, use arrows to move, Enter to apply.</p>
            </Tip>
          </div>
        </div>
      )}
    </div>
  );
}
