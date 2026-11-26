// Player store: a reactive mirror of the AudioEngine for React UI.

import { create } from "zustand";
import { audioEngine } from "../audio/engine";
import type { ImportedAudio } from "../types";

export interface PlayerSlice {
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  rate: number;
  loading: boolean;
  error: string | null;
  trackTitle: string | null;
  initialized: boolean;
  init: () => void;
  loadTrack: (imported: ImportedAudio) => Promise<void>;
  play: () => Promise<void>;
  pause: () => void;
  toggle: () => Promise<void>;
  seek: (time: number) => void;
  setVolume: (v: number) => void;
  setRate: (r: number) => void;
}

export const usePlayerStore = create<PlayerSlice>((set, get) => ({
  playing: false,
  currentTime: 0,
  duration: 0,
  volume: 0.9,
  rate: 1,
  loading: false,
  error: null,
  trackTitle: null,
  initialized: false,

  init: () => {
    if (get().initialized) return;
    audioEngine.addListener((state) => {
      set({
        playing: state.playing,
        currentTime: state.currentTime,
        duration: state.duration,
        volume: state.volume,
        rate: state.rate,
        loading: state.loading,
        error: state.error,
        trackTitle: state.trackTitle,
      });
    });
    set({ initialized: true });
  },

  loadTrack: async (imported) => {
    set({ loading: true, error: null });
    await audioEngine.loadTrack(imported);
  },

  play: () => audioEngine.play(),
  pause: () => audioEngine.pause(),
  toggle: () => audioEngine.toggle(),
  seek: (time) => audioEngine.seek(time),
  setVolume: (v) => audioEngine.setVolume(v),
  setRate: (r) => audioEngine.setRate(r),
}));
