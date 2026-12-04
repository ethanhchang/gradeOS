"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label, Switch, Tip } from "@/components/ui/misc";
import { useWorkspace } from "@/stores/workspace-store";
import type { Category, Course } from "@/types/domain";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="mt-1">{children}</div>
      {hint && <p className="mt-1 text-2xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function CourseSettingsDialog({ open, onOpenChange, course, categories }: { open: boolean; onOpenChange: (o: boolean) => void; course: Course; categories: Category[] }) {
  const update = useWorkspace((s) => s.updateCourse);
  const updateCat = useWorkspace((s) => s.updateCategory);
  const addCat = useWorkspace((s) => s.addCategory);
  const delCat = useWorkspace((s) => s.deleteCategory);
  const delCourse = useWorkspace((s) => s.deleteCourse);
  const scales = useWorkspace((s) => s.workspace.scales);
  const router = useRouter();
  const total = categories.filter((c) => !c.excluded && !c.extraCredit).reduce((s, c) => s + c.weight, 0);
  const num = (v: string, min = 0) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= min ? n : null;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" title="Course settings" description="These settings describe how this class calculates grades. GradeOS never assumes a policy — confirm these match your teacher's gradebook.">
        <div className="space-y-6">
          <section className="grid gap-3 sm:grid-cols-2">
            <Field label="Course name"><Input defaultValue={course.name} onBlur={(e) => e.target.value.trim() && update(course.id, { name: e.target.value.trim() })} /></Field>
            <Field label="Teacher"><Input defaultValue={course.teacher} onBlur={(e) => update(course.id, { teacher: e.target.value.trim() || undefined })} /></Field>
            <Field label="Grading model" hint={course.model === "weighted" ? "Overall = Σ(category average × weight)" : "Overall = total earned ÷ total possible"}>
              <NativeSelect value={course.model} onChange={(e) => update(course.id, { model: e.target.value as Course["model"] })}>
                <option value="weighted">Weighted categories</option>
                <option value="points">Total points</option>
              </NativeSelect>
            </Field>
            <Field label="Weight policy" hint="Normalize redistributes weight from categories with no graded work (Infinite Campus behaviour).">
              <NativeSelect value={course.weightPolicy} disabled={course.model !== "weighted"} onChange={(e) => update(course.id, { weightPolicy: e.target.value as Course["weightPolicy"] })}>
                <option value="normalize">Normalize to graded categories</option>
                <option value="raw">Raw weights (no renormalization)</option>
              </NativeSelect>
            </Field>
            <Field label="Missing assignments" hint="Missing flags only count as zero if your teacher's policy says so.">
              <NativeSelect value={course.missingPolicy} onChange={(e) => update(course.id, { missingPolicy: e.target.value as Course["missingPolicy"] })}>
                <option value="exclude">Don&apos;t count until scored</option>
                <option value="zero">Count as zero</option>
              </NativeSelect>
            </Field>
            <Field label="Drop-lowest method">
              <NativeSelect value={course.dropMode} onChange={(e) => update(course.id, { dropMode: e.target.value as Course["dropMode"] })}>
                <option value="lowest-percent">Lowest percentage</option>
                <option value="optimal">Best for my grade</option>
              </NativeSelect>
            </Field>
            <Field label="Grading scale">
              <NativeSelect value={course.scaleId ?? ""} onChange={(e) => update(course.id, { scaleId: e.target.value || undefined })}>
                <option value="">Default (from Settings)</option>
                {scales.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Round before letter grade" hint="e.g. 89.995% → 90.00% with 2 decimals">
              <NativeSelect value={course.letterRounding ?? "none"} onChange={(e) => update(course.id, { letterRounding: e.target.value === "none" ? null : Number(e.target.value) })}>
                <option value="none">No rounding</option>
                <option value="0">Whole number</option>
                <option value="1">1 decimal</option>
                <option value="2">2 decimals</option>
              </NativeSelect>
            </Field>
            <Field label="Credits"><Input inputMode="decimal" defaultValue={course.credits} onBlur={(e) => { const n = num(e.target.value); if (n != null) update(course.id, { credits: n }); }} /></Field>
            <div className="flex flex-col justify-end gap-3 pb-1">
              <label className="flex items-center justify-between gap-3 text-sm">Honors / AP (weighted GPA) <Switch checked={course.gpaWeighted} onCheckedChange={(v) => update(course.id, { gpaWeighted: v })} /></label>
              <label className="flex items-center justify-between gap-3 text-sm">Include in GPA <Switch checked={course.includeInGpa} onCheckedChange={(v) => update(course.id, { includeInGpa: v })} /></label>
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Categories</h3>
              {course.model === "weighted" && <span className={Math.abs(total - 100) < 0.01 ? "text-xs text-grade-a" : "text-xs text-grade-c"}>Weights total {Number(total.toFixed(2))}%</span>}
            </div>
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
                  <tr><th className="px-2 py-1.5 text-left font-medium">Name</th><th className="w-20 px-2 text-left font-medium">Weight %</th><th className="w-16 px-2 text-left font-medium">Drop</th><th className="w-16 px-2 font-medium">Excl.</th><th className="w-16 px-2 font-medium">Extra cr.</th><th className="w-10" /></tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.id} className="border-t border-border">
                      <td className="px-2 py-1.5"><Input defaultValue={c.name} aria-label="Category name" onBlur={(e) => e.target.value.trim() && updateCat(c.id, { name: e.target.value.trim() })} /></td>
                      <td className="px-2"><Input defaultValue={c.weight} inputMode="decimal" aria-label={`${c.name} weight`} disabled={course.model !== "weighted"} onBlur={(e) => { const n = num(e.target.value); if (n != null) updateCat(c.id, { weight: n }); else toast.error("Weight must be ≥ 0"); }} /></td>
                      <td className="px-2"><Input defaultValue={c.dropLowest} inputMode="numeric" aria-label={`${c.name} drop lowest`} onBlur={(e) => { const n = num(e.target.value); if (n != null) updateCat(c.id, { dropLowest: Math.floor(n) }); }} /></td>
                      <td className="px-2 text-center"><Switch checked={c.excluded} onCheckedChange={(v) => updateCat(c.id, { excluded: v })} aria-label={`Exclude ${c.name}`} /></td>
                      <td className="px-2 text-center"><Switch checked={c.extraCredit} onCheckedChange={(v) => updateCat(c.id, { extraCredit: v })} aria-label={`${c.name} is extra credit`} /></td>
                      <td className="px-1">
                        <Tip content="Delete category and its assignments">
                          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${c.name}`} onClick={() => confirm(`Delete category “${c.name}” and its assignments?`) && delCat(c.id)}><Trash2 /></Button>
                        </Tip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => addCat(course.id, { name: `Category ${categories.length + 1}` })}><Plus /> Add category</Button>
          </section>

          <section className="flex items-center justify-between rounded-md border border-grade-f/30 p-3">
            <div className="text-sm"><div className="font-medium">Delete course</div><div className="text-xs text-muted-foreground">Removes its imported data and what-if changes from this device.</div></div>
            <Button variant="destructive" size="sm" onClick={() => { if (confirm(`Delete ${course.name}?`)) { delCourse(course.id); onOpenChange(false); router.push("/courses"); toast.success("Course deleted"); } }}>Delete</Button>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
