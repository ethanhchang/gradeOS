"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppSettings } from "@/types/domain";
import { DEFAULT_SETTINGS } from "@/lib/defaults";

interface SettingsState {
  settings: AppSettings;
  sidebarCollapsed: boolean;
  update: (patch: Partial<AppSettings>) => void;
  replace: (s: AppSettings) => void;
  reset: () => void;
  setSidebarCollapsed: (v: boolean) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SETTINGS,
      sidebarCollapsed: false,
      update: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      replace: (settings) => set({ settings: { ...DEFAULT_SETTINGS, ...settings } }),
      reset: () => set({ settings: DEFAULT_SETTINGS }),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
    }),
    {
      name: "gradeos-settings",
      version: 1,
      skipHydration: true,
      merge: (persisted, current) => {
        const p = persisted as Partial<SettingsState> | undefined;
        return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...(p?.settings ?? {}), dashboardSections: { ...DEFAULT_SETTINGS.dashboardSections, ...(p?.settings?.dashboardSections ?? {}) } } };
      },
    },
  ),
);
