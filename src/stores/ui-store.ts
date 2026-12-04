"use client";
import { create } from "zustand";

interface UiState {
  paletteOpen: boolean;
  mobileNavOpen: boolean;
  addFor: string | null;
  setPaletteOpen: (v: boolean) => void;
  setMobileNavOpen: (v: boolean) => void;
  openAdd: (courseId: string | null) => void;
}

export const useUi = create<UiState>()((set) => ({
  paletteOpen: false,
  mobileNavOpen: false,
  addFor: null,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  openAdd: (addFor) => set({ addFor }),
}));
