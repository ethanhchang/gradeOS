"use client";
import { useEffect, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Sidebar, MobileNav } from "./sidebar";
import { Topbar } from "./topbar";
import { CommandPalette } from "./command-palette";
import { NAV } from "./nav";
import { useUi } from "@/stores/ui-store";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import { AddHypotheticalDialog } from "@/components/assignments/add-hypothetical-dialog";
import { Skeleton } from "@/components/ui/misc";

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
}

/** The course that "current context" refers to (course page or ?course=). */
export function useContextCourseId(): string | null {
  const pathname = usePathname();
  const params = useSearchParams();
  const courses = useWorkspace((s) => s.workspace.courses);
  return useMemo(() => {
    const m = pathname.match(/^\/courses\/([^/]+)/);
    if (m) return decodeURIComponent(m[1]!);
    const q = params.get("course");
    if (q && courses.some((c) => c.id === q)) return q;
    return courses[0]?.id ?? null;
  }, [pathname, params, courses]);
}

function GlobalShortcuts() {
  const router = useRouter();
  const ctxCourse = useContextCourseId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === "k") {
        e.preventDefault();
        useUi.getState().setPaletteOpen(!useUi.getState().paletteOpen);
        return;
      }
      if (mod && e.shiftKey && key === "r") {
        e.preventDefault();
        const ws = useWorkspace.getState();
        if (!ws.activeScenario()) {
          toast("No what-if changes to reset — you are viewing actual grades.");
          return;
        }
        ws.resetWhatIf();
        toast("What-if changes reset", { action: { label: "Undo", onClick: () => useWorkspace.getState().undo() } });
        return;
      }
      if (mod && e.shiftKey && key === "a") {
        e.preventDefault();
        if (ctxCourse) useUi.getState().openAdd(ctxCourse);
        else toast("Import or add a course first.");
        return;
      }
      if (isTyping(e)) return;
      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) useWorkspace.getState().redo();
        else useWorkspace.getState().undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        useWorkspace.getState().redo();
        return;
      }
      if (!mod && !e.altKey && key === "[") {
        const s = useSettings.getState();
        s.setSidebarCollapsed(!s.sidebarCollapsed);
        return;
      }
      if (e.altKey && !mod) {
        const n = NAV.find((x) => e.code === `Digit${x.key}`);
        if (n) {
          e.preventDefault();
          router.push(n.href);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, ctxCourse]);
  return null;
}

function GlobalAddDialog() {
  const addFor = useUi((s) => s.addFor);
  const openAdd = useUi((s) => s.openAdd);
  const categories = useWorkspace((s) => s.workspace.categories);
  const cats = useMemo(() => categories.filter((c) => c.courseId === addFor).sort((a, b) => a.sortOrder - b.sortOrder), [categories, addFor]);
  return <AddHypotheticalDialog open={!!addFor} onOpenChange={(o) => !o && openAdd(null)} courseId={addFor ?? ""} categories={cats} />;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hydrated = useWorkspace((s) => s.hydrated);
  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <Sidebar />
      <MobileNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {hydrated ? (
            <motion.div key={pathname} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16, ease: "easeOut" }}>
              {children}
            </motion.div>
          ) : (
            <div className="space-y-4" aria-busy="true" aria-label="Loading">
              <Skeleton className="h-8 w-56" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)}
              </div>
              <Skeleton className="h-64" />
            </div>
          )}
        </main>
      </div>
      <CommandPalette />
      <GlobalShortcuts />
      <GlobalAddDialog />
    </div>
  );
}
