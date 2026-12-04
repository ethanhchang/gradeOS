"use client";
import { useEffect, useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { AlertTriangle, Download, FileJson, FileSpreadsheet, FileText, Plus, RotateCcw, ShieldCheck, Trash2, Unplug, Upload } from "lucide-react";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Badge, Card, CardHeader, Label, Switch } from "@/components/ui/misc";
import { Dialog, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { GradeBadge } from "@/components/shared/grade";
import { DEFAULT_GPA, PLUS_MINUS_GPA } from "@/lib/calculations/gpa";
import { sortedTiers, validateScale } from "@/lib/calculations/letter-grade";
import { uid } from "@/lib/utilities/id";
import { clearAllData, disconnectSync, exportAssignmentsCsv, exportCoursesCsv, exportJson, exportPdf } from "@/lib/data-actions";
import { importBackup } from "@/lib/export/backup";
import { cn, fmtDate, relativeTime } from "@/lib/utils";
import { HOSTED } from "@/lib/hosted";
import type { Accent, AppSettings, GradingScale } from "@/types/domain";

const ACCENTS: { id: Accent; label: string; swatch: string }[] = [
  { id: "indigo", label: "Indigo", swatch: "#6366f1" },
  { id: "violet", label: "Violet", swatch: "#8b5cf6" },
  { id: "cyan", label: "Cyan", swatch: "#06b6d4" },
  { id: "emerald", label: "Emerald", swatch: "#10b981" },
  { id: "rose", label: "Rose", swatch: "#f43f5e" },
  { id: "amber", label: "Amber", swatch: "#f59e0b" },
];

const SECTIONS = [
  { id: "appearance", label: "Appearance" },
  { id: "scale", label: "Grade scale" },
  { id: "gpa", label: "GPA" },
  { id: "precision", label: "Precision & sliders" },
  { id: "dashboard", label: "Dashboard" },
  { id: "export", label: "Export & backup" },
  { id: "privacy", label: "Privacy & data" },
];

export default function SettingsPage() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);
  return (
    <div>
      <PageHeader title="Settings" description="Personalize GradeOS. Settings are stored on this device and in the local database." />
      <div className="grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-20 space-y-0.5 text-sm">
            {SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`} className="block rounded-md px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">{s.label}</a></li>)}
          </ul>
        </nav>
        <div className="max-w-3xl space-y-6">
          <Appearance />
          <ScaleEditor />
          <Gpa />
          <Precision />
          <Dashboard />
          <ExportSection />
          <Privacy />
        </div>
      </div>
    </div>
  );
}

function Section({ id, title, description, children, actions }: { id: string; title: string; description?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-20">
      <CardHeader title={title} description={description} actions={actions} />
      <div className="space-y-4 p-4">{children}</div>
    </Card>
  );
}

function Row({ label, hint, children, htmlFor }: { label: string; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <Label htmlFor={htmlFor} className="text-sm">{label}</Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function useSet() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  return [settings, update] as const;
}

function NumberField({ id, value, onCommit, min, max, className }: { id?: string; value: number; onCommit: (n: number) => void; min: number; max: number; step?: number; className?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    if (text.trim() === "" || !Number.isFinite(n)) return setText(String(value));
    const c = Math.min(max, Math.max(min, n));
    setText(String(c));
    if (c !== value) onCommit(c);
  };
  return <Input id={id} inputMode="decimal" className={cn("w-24 text-right tabular", className)} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} aria-valuemin={min} aria-valuemax={max} />;
}

function Appearance() {
  const [s, update] = useSet();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <Section id="appearance" title="Appearance">
      <Row label="Theme" htmlFor="theme">
        <NativeSelect id="theme" className="w-40" value={mounted ? theme : "dark"} onChange={(e) => setTheme(e.target.value)}>
          <option value="dark">Dark</option>
          <option value="light">Light</option>
          <option value="system">System</option>
        </NativeSelect>
      </Row>
      <Row label="Accent color">
        <div role="radiogroup" aria-label="Accent color" className="flex gap-2">
          {ACCENTS.map((a) => (
            <button key={a.id} role="radio" aria-checked={s.accent === a.id} aria-label={a.label} title={a.label} onClick={() => update({ accent: a.id })}
              className={cn("size-7 rounded-full ring-offset-2 ring-offset-card transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", s.accent === a.id && "ring-2 ring-foreground")}
              style={{ background: a.swatch }} />
          ))}
        </div>
      </Row>
      <Row label="Motion" hint="Reduce disables number tweens and page transitions." htmlFor="motion">
        <NativeSelect id="motion" className="w-40" value={s.motion} onChange={(e) => update({ motion: e.target.value as AppSettings["motion"] })}>
          <option value="system">Follow system</option>
          <option value="reduce">Reduce</option>
          <option value="full">Full</option>
        </NativeSelect>
      </Row>
      <Row label="Display name" hint="Shown on exported reports. Optional." htmlFor="sname">
        <Input id="sname" className="w-56" maxLength={60} placeholder="Your name" value={s.studentName} onChange={(e) => update({ studentName: e.target.value })} />
      </Row>
    </Section>
  );
}

function ScaleEditor() {
  const [s, update] = useSet();
  const scales = useWorkspace((x) => x.workspace.scales);
  const saveScale = useWorkspace((x) => x.saveScale);
  const deleteScale = useWorkspace((x) => x.deleteScale);
  const courses = useWorkspace((x) => x.workspace.courses);
  const [selId, setSelId] = useState(s.defaultScaleId);
  const selected = scales.find((x) => x.id === selId) ?? scales[0];
  const [draft, setDraft] = useState<GradingScale | null>(selected ? structuredClone(selected) : null);
  useEffect(() => setDraft(selected ? structuredClone(selected) : null), [selected]);
  const errors = useMemo(() => (draft ? validateScale(draft) : []), [draft]);
  const dirty = draft && selected && JSON.stringify(draft) !== JSON.stringify(selected);
  const usedBy = courses.filter((c) => c.scaleId === selected?.id).length;

  const setTier = (i: number, patch: Partial<{ letter: string; min: number }>) => setDraft((d) => d && { ...d, tiers: d.tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)) });

  return (
    <Section id="scale" title="Grade scale" description="Letter cutoffs are inclusive minimums. The default is an example — confirm your teachers' scales from their syllabi.">
      <Row label="Default scale for classes" hint="Classes can override this in their own settings." htmlFor="defscale">
        <NativeSelect id="defscale" className="w-72" value={s.defaultScaleId} onChange={(e) => update({ defaultScaleId: e.target.value })}>
          {scales.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </NativeSelect>
      </Row>
      <div className="rounded-lg border border-border">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <NativeSelect aria-label="Scale to edit" className="w-72" value={selected?.id} onChange={(e) => setSelId(e.target.value)}>
            {scales.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </NativeSelect>
          <Button size="sm" variant="outline" onClick={() => { const n: GradingScale = { id: uid("scale"), name: `Custom scale ${scales.length - 1}`, tiers: structuredClone(selected?.tiers ?? []) }; saveScale(n); setSelId(n.id); toast.success("Scale created"); }}><Plus /> Duplicate as new</Button>
          {selected && scales.length > 1 && selected.id !== s.defaultScaleId && (
            <Button size="sm" variant="ghost" onClick={() => { deleteScale(selected.id); setSelId(s.defaultScaleId); toast.success(`Deleted ${selected.name}${usedBy ? `; ${usedBy} class(es) now use the default` : ""}`); }}><Trash2 /> Delete</Button>
          )}
        </div>
        {draft && (
          <div className="space-y-3 p-3">
            <div className="flex items-center gap-2"><Label htmlFor="scalename" className="w-14 text-xs">Name</Label><Input id="scalename" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
            <div className="grid grid-cols-[1fr_1fr_auto] gap-x-3 gap-y-1.5 text-xs sm:grid-cols-[100px_120px_1fr_auto]">
              <span className="font-medium text-muted-foreground">Letter</span><span className="font-medium text-muted-foreground">Minimum %</span><span className="hidden sm:block" /><span />
              {draft.tiers.map((t, i) => (
                <ScaleTierRow key={i} letter={t.letter} min={t.min} onLetter={(v) => setTier(i, { letter: v })} onMin={(v) => setTier(i, { min: v })} onRemove={() => setDraft({ ...draft, tiers: draft.tiers.filter((_, j) => j !== i) })} />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setDraft({ ...draft, tiers: [...draft.tiers, { letter: "", min: 0 }] })}><Plus /> Add tier</Button>
              <Button size="sm" variant="outline" onClick={() => setDraft({ ...draft, tiers: sortedTiers(draft) })}>Sort</Button>
              <div className="flex-1" />
              {dirty && <Button size="sm" variant="ghost" onClick={() => setDraft(structuredClone(selected!))}>Discard</Button>}
              <Button size="sm" disabled={!dirty || errors.length > 0} onClick={() => { saveScale({ ...draft, tiers: sortedTiers(draft) }); toast.success("Scale saved — grades recalculated"); }}>Save scale</Button>
            </div>
            {errors.length > 0 && <ul role="alert" className="space-y-0.5 text-xs text-grade-f">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
            {usedBy > 0 && <p className="text-xs text-muted-foreground">Used directly by {usedBy} class{usedBy === 1 ? "" : "es"}.</p>}
          </div>
        )}
      </div>
    </Section>
  );
}

function ScaleTierRow({ letter, min, onLetter, onMin, onRemove }: { letter: string; min: number; onLetter: (v: string) => void; onMin: (v: number) => void; onRemove: () => void }) {
  return (
    <>
      <Input aria-label="Letter" value={letter} maxLength={4} onChange={(e) => onLetter(e.target.value.trim())} className="h-7" />
      <Input aria-label={`Minimum percent for ${letter || "tier"}`} type="number" step="0.01" value={Number.isFinite(min) ? min : ""} onChange={(e) => onMin(e.target.value === "" ? NaN : Number(e.target.value))} className="h-7 tabular" />
      <span className="hidden items-center sm:flex"><GradeBadge size="sm" letter={letter || null} /></span>
      <Button size="icon" variant="ghost" className="size-7" aria-label={`Remove ${letter || "tier"}`} onClick={onRemove}><Trash2 className="size-3.5" /></Button>
    </>
  );
}

function Gpa() {
  const [s, update] = useSet();
  const g = s.gpa;
  const preset = JSON.stringify(g.scale) === JSON.stringify(DEFAULT_GPA.scale) ? "whole" : JSON.stringify(g.scale) === JSON.stringify(PLUS_MINUS_GPA) ? "plusminus" : "custom";
  const set = (patch: Partial<AppSettings["gpa"]>) => update({ gpa: { ...g, ...patch } });
  return (
    <Section id="gpa" title="GPA calculation" description={<>GradeOS does not know SRVUSD&apos;s official GPA rules. Every GPA shown is an <strong className="font-medium text-foreground">estimate</strong> using these settings.</>}
      actions={<Badge tone="warning">Estimated</Badge>}>
      <Row label="Points per letter" htmlFor="gpapreset">
        <NativeSelect id="gpapreset" className="w-56" value={preset} onChange={(e) => e.target.value === "whole" ? set({ scale: DEFAULT_GPA.scale }) : e.target.value === "plusminus" && set({ scale: PLUS_MINUS_GPA })}>
          <option value="whole">Whole letters (A=4 … F=0)</option>
          <option value="plusminus">Plus/minus (A-=3.7 …)</option>
          {preset === "custom" && <option value="custom">Custom</option>}
        </NativeSelect>
      </Row>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {g.scale.map((r, i) => (
          <label key={r.letter} className="flex flex-col gap-1 rounded-md border border-border p-1.5 text-center text-xs">
            <span className="font-medium">{r.letter}</span>
            <input aria-label={`GPA points for ${r.letter}`} type="number" step="0.1" min={0} max={6} value={r.points}
              onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set({ scale: g.scale.map((x, j) => (j === i ? { ...x, points: Math.max(0, Math.min(6, n)) } : x)) }); }}
              className="w-full rounded bg-transparent text-center tabular outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>
        ))}
      </div>
      <Row label="Weighted bonus" hint="Added for classes marked Honors/AP." htmlFor="bonus"><NumberField id="bonus" value={g.weightedBonus} min={0} max={2} step={0.5} onCommit={(n) => set({ weightedBonus: n })} /></Row>
      <Row label="Bonus requires at least" hint="Unweighted points needed to receive the bonus (e.g. 1 = D or better)." htmlFor="bonusmin"><NumberField id="bonusmin" value={g.bonusMinPoints} min={0} max={4} onCommit={(n) => set({ bonusMinPoints: n })} /></Row>
      <Row label="Cap weighted points per class" htmlFor="cap">
        <div className="flex items-center gap-2">
          <Switch aria-label="Enable weighted cap" checked={g.weightedCap != null} onCheckedChange={(v) => set({ weightedCap: v ? 5 : null })} />
          {g.weightedCap != null && <NumberField id="cap" value={g.weightedCap} min={4} max={6} onCommit={(n) => set({ weightedCap: n })} />}
        </div>
      </Row>
      <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={() => update({ gpa: DEFAULT_GPA })}><RotateCcw /> Reset GPA rules</Button></div>
    </Section>
  );
}

function Precision() {
  const [s, update] = useSet();
  return (
    <Section id="precision" title="Precision & sliders">
      <Row label="Decimal places" hint="For displayed percentages. Calculations always use full precision." htmlFor="prec">
        <NativeSelect id="prec" className="w-24" value={s.precision} onChange={(e) => update({ precision: Number(e.target.value) })}>{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</NativeSelect>
      </Row>
      <Row label="Slider step" hint="Percent increment for score sliders." htmlFor="step">
        <NativeSelect id="step" className="w-24" value={s.sliderStep} onChange={(e) => update({ sliderStep: Number(e.target.value) })}>{[0.1, 0.5, 1, 2, 5].map((n) => <option key={n} value={n}>{n}%</option>)}</NativeSelect>
      </Row>
      <Row label="Slider maximum" hint="Above 100% allows extra-credit scores." htmlFor="smax"><NumberField id="smax" value={s.sliderMax} min={100} max={200} onCommit={(n) => update({ sliderMax: n })} /></Row>
      <Row label="Default target grade" hint="Used for classes without their own target." htmlFor="dtarget"><NumberField id="dtarget" value={s.defaultTarget} min={0} max={150} step={0.5} onCommit={(n) => update({ defaultTarget: n })} /></Row>
    </Section>
  );
}

function Dashboard() {
  const [s, update] = useSet();
  const labels: Record<keyof AppSettings["dashboardSections"], string> = { gpa: "GPA summary", distribution: "Grade distribution", timeline: "Grade timeline", categories: "Category performance", insights: "Insights" };
  return (
    <Section id="dashboard" title="Dashboard">
      <Row label="Class layout" htmlFor="layout">
        <NativeSelect id="layout" className="w-40" value={s.dashboardLayout} onChange={(e) => update({ dashboardLayout: e.target.value as "grid" | "list" })}><option value="grid">Cards</option><option value="list">Compact list</option></NativeSelect>
      </Row>
      <Row label="Class order" htmlFor="order">
        <NativeSelect id="order" className="w-40" value={s.courseOrder} onChange={(e) => update({ courseOrder: e.target.value as AppSettings["courseOrder"] })}>
          <option value="manual">Manual</option><option value="name">Name</option><option value="period">Period</option><option value="grade-desc">Highest grade</option><option value="grade-asc">Lowest grade</option>
        </NativeSelect>
      </Row>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Sections</legend>
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <div key={k} className="flex items-center justify-between">
            <Label htmlFor={`sec-${k}`} className="font-normal">{labels[k]}</Label>
            <Switch id={`sec-${k}`} checked={s.dashboardSections[k]} onCheckedChange={(v) => update({ dashboardSections: { ...s.dashboardSections, [k]: v } })} />
          </div>
        ))}
      </fieldset>
    </Section>
  );
}

function ExportSection() {
  const hasData = useWorkspace((x) => x.workspace.courses.length > 0);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => void | Promise<void>, label: string) => {
    try { setBusy(true); await fn(); toast.success(`${label} downloaded`); } catch (e) { toast.error(`Export failed: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  const restore = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error("Backup is larger than 10 MB.");
    const r = importBackup(await file.text());
    if (r.ok) toast.success("Backup restored"); else toast.error(r.error);
  };
  return (
    <Section id="export" title="Export & backup" description="Files are generated in your browser. Exports reflect the active scenario where noted.">
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" disabled={busy} onClick={() => run(exportJson, "Backup")} className="justify-start"><FileJson /> Full backup (JSON)</Button>
        <Button variant="outline" disabled={busy || !hasData} onClick={() => run(exportPdf, "PDF report")} className="justify-start"><FileText /> Academic report (PDF)</Button>
        <Button variant="outline" disabled={busy || !hasData} onClick={() => run(exportAssignmentsCsv, "Assignments CSV")} className="justify-start"><FileSpreadsheet /> Assignments (CSV)</Button>
        <Button variant="outline" disabled={busy || !hasData} onClick={() => run(exportCoursesCsv, "Classes CSV")} className="justify-start"><FileSpreadsheet /> Class summary (CSV)</Button>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md border border-dashed border-border p-3">
        <div className="text-xs text-muted-foreground">Restore a GradeOS backup. This replaces all current data.</div>
        <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
          <Upload className="size-3.5" /> Restore…
          <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      <p className="text-2xs text-muted-foreground"><Download className="mr-1 inline size-3" />Heatmap PNGs are exported from the Grade Heatmap page.</p>
    </Section>
  );
}

function Privacy() {
  const ws = useWorkspace((x) => x.workspace);
  const deleteAllCourses = useWorkspace((x) => x.deleteAllCourses);
  const [confirm, setConfirm] = useState<null | "courses" | "all">(null);
  const [typed, setTyped] = useState("");
  return (
    <Section id="privacy" title="Privacy & data" actions={<ShieldCheck className="size-4 text-grade-a" aria-hidden />}>
      <ul className="space-y-1.5 text-sm text-muted-foreground">
        {HOSTED ? (
          <>
            <li>• Your grades are stored only in this browser on this device. They are never sent to the website&apos;s server or to anyone else — imported files are read in your browser, and the site is locked so it can only talk to itself.</li>
            <li>• Each device keeps its own copy. To move your grades, export a full backup and restore it on the other device.</li>
            <li>• Clearing your browser&apos;s site data for this website deletes your grades. Keep a backup.</li>
            <li>• GradeOS never asks for your school or Microsoft password.</li>
          </>
        ) : (
          <>
            <li>• Your grades are stored only on this computer: in this browser and in a local SQLite file outside the web root. Nothing is sent to third parties.</li>
            <li>• GradeOS never stores school or Microsoft passwords, MFA codes, or session cookies. You sign in yourself in a separate browser window, which closes after import.</li>
            <li>• The local server only answers requests from this machine.</li>
          </>
        )}
        <li>• GradeOS is an independent student tool. It is not affiliated with SRVUSD or Infinite Campus, and it does not claim FERPA compliance — no compliance review has been done.</li>
      </ul>
      <div className="grid gap-2 rounded-lg border border-border p-3 text-sm sm:grid-cols-2">
        <div><div className="text-xs text-muted-foreground">Last import</div><div className="font-medium">{ws.sync.lastSyncedAt ? `${fmtDate(ws.sync.lastSyncedAt, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })} (${relativeTime(ws.sync.lastSyncedAt)})` : "Never"}</div></div>
        <div><div className="text-xs text-muted-foreground">Source</div><div className="font-medium">{ws.isDemo ? "Demo data" : ws.sync.lastImportOrigin ?? "—"}{ws.sync.status === "failed" || ws.sync.status === "expired" ? <Badge tone="danger" className="ml-2">{ws.sync.status}</Badge> : null}</div></div>
        <div><div className="text-xs text-muted-foreground">Stored</div><div className="font-medium tabular">{ws.courses.length} classes · {ws.assignments.length} assignments · {ws.snapshots.length} snapshots</div></div>
      </div>
      <div className="flex flex-wrap gap-2">
        {!HOSTED && <Button variant="outline" size="sm" onClick={async () => { try { await disconnectSync(); toast.success("Sign-in browser closed. No session is kept."); } catch (e) { toast.error((e as Error).message); } }}><Unplug /> Disconnect sign-in session</Button>}
        <Button variant="outline" size="sm" disabled={!ws.courses.length} onClick={() => setConfirm("courses")}><Trash2 /> Delete imported classes</Button>
        <Button variant="destructive" size="sm" onClick={() => { setTyped(""); setConfirm("all"); }}><AlertTriangle /> Clear all local data</Button>
      </div>
      <Dialog open={confirm != null} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent title={confirm === "all" ? "Clear all local data?" : "Delete all classes?"} description={confirm === "all" ? `Deletes every class, assignment, scenario, snapshot and setting from this browser${HOSTED ? "" : " and the local database"}. This cannot be undone.` : "Removes every class with its assignments and snapshots. Scenarios are kept but emptied. Export a backup first if you may want them back."}>
          {confirm === "all" && (
            <div className="space-y-2 p-5">
              <Label htmlFor="confirmtext" className="text-xs">Type <strong>DELETE</strong> to confirm</Label>
              <Input id="confirmtext" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </div>
          )}
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button variant="destructive" disabled={confirm === "all" && typed !== "DELETE"} onClick={async () => {
              if (confirm === "courses") { deleteAllCourses(); toast.success("All classes deleted"); }
              else { try { await clearAllData(); toast.success("All local data cleared"); } catch (e) { toast.error(`Could not clear the database: ${(e as Error).message}`); } }
              setConfirm(null);
            }}>{confirm === "all" ? "Clear everything" : "Delete classes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
