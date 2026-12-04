"use client";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FlaskConical } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/misc";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import type { Category, HypotheticalType } from "@/types/domain";
import { cn } from "@/lib/utils";

export const PRESETS: Record<HypotheticalType, { label: string; possible: number; match: RegExp }> = {
  quiz: { label: "Quiz", possible: 20, match: /quiz/i },
  test: { label: "Test", possible: 100, match: /test|assess|exam|unit/i },
  homework: { label: "Homework", possible: 10, match: /home|hw|practice|classwork/i },
  project: { label: "Project", possible: 100, match: /project|essay|paper/i },
  lab: { label: "Lab", possible: 25, match: /lab/i },
  final: { label: "Final exam", possible: 200, match: /final|exam/i },
  custom: { label: "Custom", possible: 100, match: /.^/ },
};

const schema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(200),
    categoryId: z.string().min(1, "Choose a category"),
    type: z.enum(["quiz", "test", "homework", "project", "lab", "final", "custom"]),
    possible: z.coerce.number({ invalid_type_error: "Enter a number" }).positive("Must be greater than 0").max(100000),
    expected: z.coerce.number({ invalid_type_error: "Enter a number" }).min(0, "Cannot be negative").max(1000),
    dueDate: z.string().optional(),
    notes: z.string().max(2000).optional(),
  });
type FormValues = z.infer<typeof schema>;

export function AddHypotheticalDialog({ open, onOpenChange, courseId, categories }: { open: boolean; onOpenChange: (o: boolean) => void; courseId: string; categories: Category[] }) {
  const add = useWorkspace((s) => s.addHypothetical);
  const sliderMax = useSettings((s) => s.settings.sliderMax);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", categoryId: categories[0]?.id ?? "", type: "test", possible: 100, expected: 90, dueDate: "", notes: "" },
  });
  const { register, handleSubmit, setValue, watch, formState, reset } = form;
  const type = watch("type");

  useEffect(() => {
    if (open) reset({ name: "", categoryId: categories.find((c) => !c.excluded)?.id ?? categories[0]?.id ?? "", type: "test", possible: 100, expected: 90, dueDate: "", notes: "" });
  }, [open, categories, reset]);

  const applyPreset = (t: HypotheticalType) => {
    setValue("type", t);
    setValue("possible", PRESETS[t].possible);
    const cat = categories.find((c) => PRESETS[t].match.test(c.name));
    if (cat) setValue("categoryId", cat.id);
    if (!form.getValues("name")) setValue("name", t === "custom" ? "" : `Upcoming ${PRESETS[t].label.toLowerCase()}`);
  };

  const onSubmit = (v: FormValues) => {
    if (v.expected > sliderMax) {
      form.setError("expected", { message: `Max ${sliderMax}% (change in Settings)` });
      return;
    }
    add({ courseId, categoryId: v.categoryId, name: v.name, type: v.type, possible: v.possible, earned: Number(((v.expected / 100) * v.possible).toFixed(4)), multiplier: 1, dueDate: v.dueDate || undefined, notes: v.notes || undefined, enabled: true });
    toast.success(`Added hypothetical “${v.name}”`);
    onOpenChange(false);
  };

  const err = formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add hypothetical assignment" description="Hypothetical assignments live in your active scenario and never change imported grades.">
        {!categories.length ? (
          <p className="text-sm text-muted-foreground">This course has no categories yet. Add one in the course settings first.</p>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div>
              <Label>Preset</Label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(Object.keys(PRESETS) as HypotheticalType[]).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => applyPreset(t)}
                    className={cn("rounded-md border px-2 py-1 text-xs transition-colors", type === t ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}
                    aria-pressed={type === t}
                  >
                    {PRESETS[t].label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="h-name">Assignment name</Label>
                <Input id="h-name" className="mt-1" autoFocus {...register("name")} aria-invalid={!!err.name} />
                {err.name && <p className="mt-1 text-xs text-grade-f">{err.name.message}</p>}
              </div>
              <div>
                <Label htmlFor="h-cat">Category</Label>
                <NativeSelect id="h-cat" className="mt-1" {...register("categoryId")}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.excluded ? " (excluded)" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label htmlFor="h-due">Due date</Label>
                <Input id="h-due" type="date" className="mt-1" {...register("dueDate")} />
              </div>
              <div>
                <Label htmlFor="h-pos">Possible points</Label>
                <Input id="h-pos" inputMode="decimal" className="mt-1" {...register("possible")} aria-invalid={!!err.possible} />
                {err.possible && <p className="mt-1 text-xs text-grade-f">{err.possible.message}</p>}
              </div>
              <div>
                <Label htmlFor="h-exp">Expected score (%)</Label>
                <Input id="h-exp" inputMode="decimal" className="mt-1" {...register("expected")} aria-invalid={!!err.expected} />
                {err.expected && <p className="mt-1 text-xs text-grade-f">{err.expected.message}</p>}
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="h-notes">Notes (optional)</Label>
                <Textarea id="h-notes" className="mt-1" rows={2} {...register("notes")} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit">
                <FlaskConical /> Add assignment
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
