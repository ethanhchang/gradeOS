"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/misc";
import { useWorkspace } from "@/stores/workspace-store";
import type { Category } from "@/types/domain";

const schema = z.object({
  name: z.string().trim().min(1, "Required").max(300),
  categoryId: z.string().min(1),
  earned: z.string().refine((v) => v.trim() === "" || (Number.isFinite(Number(v)) && Number(v) >= 0), "Enter a number ≥ 0"),
  possible: z.coerce.number().min(0, "Must be ≥ 0"),
  dueDate: z.string().optional(),
  missing: z.boolean(),
});
type V = z.infer<typeof schema>;

/** Manually record a real (actual) score — labelled as manual entry. */
export function AddActualDialog({ open, onOpenChange, courseId, categories }: { open: boolean; onOpenChange: (o: boolean) => void; courseId: string; categories: Category[] }) {
  const add = useWorkspace((s) => s.addAssignment);
  const { register, handleSubmit, formState, reset } = useForm<V>({ resolver: zodResolver(schema), defaultValues: { name: "", categoryId: categories[0]?.id ?? "", earned: "", possible: 10, dueDate: "", missing: false } });
  const onSubmit = (v: V) => {
    add({ courseId, categoryId: v.categoryId, name: v.name, earned: v.earned.trim() === "" ? null : Number(v.earned), possible: v.possible, dueDate: v.dueDate || undefined, flags: { missing: v.missing, late: false, incomplete: false, exempt: false, dropped: false, turnedIn: false } });
    toast.success("Assignment added");
    reset();
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add actual assignment" description="For grades not yet imported. Stored as a manual entry, separate from what-if scenarios.">
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-3 sm:grid-cols-2" noValidate>
          <div className="sm:col-span-2"><Label htmlFor="aa-name">Name</Label><Input id="aa-name" className="mt-1" {...register("name")} aria-invalid={!!formState.errors.name} /></div>
          <div><Label htmlFor="aa-cat">Category</Label><NativeSelect id="aa-cat" className="mt-1" {...register("categoryId")}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect></div>
          <div><Label htmlFor="aa-due">Due date</Label><Input id="aa-due" type="date" className="mt-1" {...register("dueDate")} /></div>
          <div><Label htmlFor="aa-e">Earned (blank = not graded)</Label><Input id="aa-e" inputMode="decimal" className="mt-1" {...register("earned")} aria-invalid={!!formState.errors.earned} />{formState.errors.earned && <p className="mt-1 text-xs text-grade-f">{formState.errors.earned.message}</p>}</div>
          <div><Label htmlFor="aa-p">Possible</Label><Input id="aa-p" inputMode="decimal" className="mt-1" {...register("possible")} aria-invalid={!!formState.errors.possible} /></div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" {...register("missing")} /> Flagged as missing</label>
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit">Add</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
