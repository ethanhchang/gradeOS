"use client";
import { useEffect, useRef } from "react";
import { ThemeProvider, useTheme } from "next-themes";
import { Toaster, toast } from "sonner";
import { MotionConfig } from "framer-motion";
import { TooltipProvider } from "@/components/ui/misc";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import { api, ApiError } from "@/lib/api";
import { HOSTED } from "@/lib/hosted";
import type { AppSettings, Workspace } from "@/types/domain";

const SAVE_DEBOUNCE_MS = 800;

/** While set, local changes are not written to the server (used when the user deletes all data). */
let savesSuppressed = false;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
export function suppressSaves(v: boolean) {
  savesSuppressed = v;
  if (v && pendingTimer) clearTimeout(pendingTimer);
}

function usePersistence() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.all([useWorkspace.persist.rehydrate(), useSettings.persist.rehydrate()]);
      if (cancelled) return;
      useWorkspace.getState().setHydrated(true);
      if (HOSTED) {
        // Browser-only: localStorage is the only store.
        useWorkspace.getState().setSaveStatus("idle");
        useWorkspace.getState().setServerChecked(true);
        return;
      }
      try {
        const res = await api<{ data: { workspace: Workspace; settings: AppSettings } | null }>("/api/workspace");
        const local = useWorkspace.getState().workspace;
        const localEmpty = !local.courses.length && !local.scenarios.length;
        if (res.data && (localEmpty || res.data.workspace.updatedAt > local.updatedAt)) {
          useWorkspace.getState().setWorkspace(res.data.workspace, { resetHistory: true });
          useSettings.getState().replace(res.data.settings);
          useWorkspace.getState().setSaveStatus("saved", { at: new Date().toISOString() });
        } else if (!localEmpty && (!res.data || res.data.workspace.updatedAt < local.updatedAt)) {
          useWorkspace.getState().setServerChecked(true);
          schedule(0);
          return;
        } else {
          useWorkspace.getState().setSaveStatus("saved");
        }
      } catch {
        useWorkspace.getState().setSaveStatus("offline");
      }
      useWorkspace.getState().setServerChecked(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    const { workspace } = useWorkspace.getState();
    const { settings } = useSettings.getState();
    try {
      await api("/api/workspace", { method: "PUT", body: JSON.stringify({ workspace, settings }) });
      useWorkspace.getState().setSaveStatus("saved", { at: new Date().toISOString() });
    } catch (e) {
      if (e instanceof ApiError) {
        useWorkspace.getState().setSaveStatus("error", { error: e.issues?.[0] ?? e.message });
      } else {
        useWorkspace.getState().setSaveStatus("offline");
      }
    }
  };

  const schedule = (delay = SAVE_DEBOUNCE_MS) => {
    if (timer.current) clearTimeout(timer.current);
    if (savesSuppressed || HOSTED) return;
    useWorkspace.getState().setSaveStatus("saving");
    timer.current = setTimeout(() => void save(), delay);
    pendingTimer = timer.current;
  };

  useEffect(() => {
    const unsubA = useWorkspace.subscribe((s, prev) => {
      if (s.workspace !== prev.workspace && s.serverChecked && s.hydrated) schedule();
    });
    const unsubB = useSettings.subscribe((s, prev) => {
      if (s.settings !== prev.settings && useWorkspace.getState().serverChecked) schedule();
    });
    const online = () => {
      if (useWorkspace.getState().saveStatus === "offline") schedule(0);
    };
    window.addEventListener("online", online);
    return () => {
      unsubA();
      unsubB();
      window.removeEventListener("online", online);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function AppearanceSync() {
  const accent = useSettings((s) => s.settings.accent);
  const motion = useSettings((s) => s.settings.motion);
  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", motion === "reduce");
  }, [motion]);
  return null;
}

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster theme={resolvedTheme === "dark" ? "dark" : "light"} position="bottom-right" toastOptions={{ className: "!rounded-lg !border-border !text-sm" }} />;
}

export function Providers({ children }: { children: React.ReactNode }) {
  usePersistence();
  const motion = useSettings((s) => s.settings.motion);
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <MotionConfig reducedMotion={motion === "reduce" ? "always" : motion === "full" ? "never" : "user"}>
        <TooltipProvider>
          <AppearanceSync />
          {children}
          <ThemedToaster />
        </TooltipProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}

export { toast };
