"use client";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Card, Label } from "@/components/ui/misc";
import { useWorkspace } from "@/stores/workspace-store";

const schema = z.object({
  name: z.string().trim().min(1, "Course name is required").max(200),
  teacher: z.string().max(120).optional(),
  period: z.string().max(30).optional(),
  model: z.enum(["weighted", "points"]),
  categories: z.array(z.object({ name: z.string().trim().min(1, "Required").max(120), weight: z.coerce.number().min(0).max(1000) })).min(1, "Add at least one category"),
});
type V = z.infer<typeof schema>;

export function ManualCourseForm() {
  const router = useRouter();
  const addCourse = useWorkspace((s) => s.addCourse);
  const addCategory = useWorkspace((s) => s.addCategory);
  const { register, control, handleSubmit, watch, formState } = useForm<V>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", teacher: "", period: "", model: "weighted", categories: [{ name: "Tests", weight: 60 }, { name: "Homework", weight: 40 }] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "categories" });
  const model = watch("model");
  const cats = watch("categories");
  const total = cats.reduce((s, c) => s + (Number(c.weight) || 0), 0);
  const onSubmit = (v: V) => {
    const id = addCourse({ name: v.name, teacher: v.teacher || undefined, period: v.period || undefined, model: v.model });
    v.categories.forEach((c, i) => addCategory(id, { name: c.name, weight: v.model === "weighted" ? c.weight : 0, sortOrder: i }));
    toast.success(`Created ${v.name}. Add assignments from the course page.`);
    router.push(`/courses/${id}`);
  };
  return (
    <Card className="p-5">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <Label htmlFor="m-name">Course name</Label>
            <Input id="m-name" className="mt-1" {...register("name")} aria-invalid={!!formState.errors.name} />
            {formState.errors.name && <p className="mt-1 text-xs text-grade-f">{formState.errors.name.message}</p>}
          </div>
          <div>
            <Label htmlFor="m-teacher">Teacher</Label>
            <Input id="m-teacher" className="mt-1" {...register("teacher")} />
          </div>
          <div>
            <Label htmlFor="m-period">Period</Label>
            <Input id="m-period" className="mt-1" {...register("period")} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="m-model">Grading model</Label>
            <NativeSelect id="m-model" className="mt-1" {...register("model")}>
              <option value="weighted">Weighted categories</option>
              <option value="points">Total points</option>
            </NativeSelect>
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label>Categories</Label>
            {model === "weighted" && <span className={total === 100 ? "text-xs text-grade-a" : "text-xs text-grade-c"}>Weights total {total}%</span>}
          </div>
          <div className="mt-2 space-y-2">
            {fields.map((f, i) => (
              <div key={f.id} className="flex items-center gap-2">
                <Input placeholder="Category name" aria-label={`Category ${i + 1} name`} {...register(`categories.${i}.name`)} />
                {model === "weighted" && <Input className="w-24" inputMode="decimal" aria-label={`Category ${i + 1} weight`} {...register(`categories.${i}.weight`)} />}
                <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)} aria-label={`Remove category ${i + 1}`} disabled={fields.length <= 1}>
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => append({ name: "", weight: 0 })}>
            <Plus /> Add category
          </Button>
        </div>
        <div className="flex justify-end">
          <Button type="submit">Create course</Button>
        </div>
      </form>
    </Card>
  );
}
