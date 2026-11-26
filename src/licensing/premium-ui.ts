// Shared UI state for the premium purchase flow.

import { create } from "zustand";

interface PremiumUIState {
  dialogOpen: boolean;
  celebrationVisible: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  showCelebration: () => void;
  hideCelebration: () => void;
}

export const usePremiumUI = create<PremiumUIState>((set) => ({
  dialogOpen: false,
  celebrationVisible: false,
  openDialog: () => set({ dialogOpen: true }),
  closeDialog: () => set({ dialogOpen: false }),
  showCelebration: () => set({ celebrationVisible: true }),
  hideCelebration: () => set({ celebrationVisible: false }),
}));
