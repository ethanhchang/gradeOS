"use client";
import Link from "next/link";
import { Download, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { useWorkspace } from "@/stores/workspace-store";
import { useRouter } from "next/navigation";

export function RequireData({ children }: { children: React.ReactNode }) {
  const hasCourses = useWorkspace((s) => s.workspace.courses.length > 0);
  const loadDemo = useWorkspace((s) => s.loadDemo);
  const router = useRouter();
  if (hasCourses) return <>{children}</>;
  return (
    <EmptyState
      icon={<Upload />}
      title="No grades yet"
      description="Import your Infinite Campus grades, or explore GradeOS with clearly-labelled demo data."
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link href="/import">
              <Download /> Import grades
            </Link>
          </Button>
          <Button variant="outline" onClick={() => { loadDemo(); router.refresh(); }}>
            <Sparkles /> Try demo data
          </Button>
        </div>
      }
    />
  );
}
