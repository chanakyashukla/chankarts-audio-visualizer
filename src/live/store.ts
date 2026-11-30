// Live Performance Mode state: devices, DSP, performance controls, scenes.

import { create } from "zustand";
import { emit } from "@tauri-apps/api/event";
import type { VisualizerSettings } from "../types";
import { liveEngine, listInputDevices } from "./engine";
import type { LiveDeviceInfo, LiveDspSettings } from "./types";
import { DEFAULT_LIVE_DSP } from "./types";
import { joinPath, readTextFile, writeTextFile } from "../projects/api";
import { workspacePaths } from "../platform/storage";
import { useProjectStore } from "../state/project";

export interface LiveScene {
  id: string;
  name: string;
  visualizerId: string;
  settings: VisualizerSettings;
  dsp: LiveDspSettings;
  aspect: "landscape" | "portrait" | "square";
  artworkEnabled: boolean;
  logoEnabled: boolean;
  textEnabled: boolean;
}

interface LiveCaptureInfo {
  device: string;
  channels: number;
  sampleRate: number;
}

export interface LiveStore {
  devices: LiveDeviceInfo[];
  selectedDevice: string | null;
  channels: 1 | 2;
  sampleRate: number | null;
  dsp: LiveDspSettings;
  running: boolean;
  captureInfo: LiveCaptureInfo | null;
  inputError: string | null;
  blackout: boolean;
  freeze: boolean;
  performancePreset: "performance" | "balanced" | "high";
  outputMonitorIndex: number;
  outputOpen: boolean;
  thisScreenFullscreen: boolean;
  scenes: LiveScene[];
  activeSceneId: string | null;
  pinnedIds: string[];
  wizardDone: boolean;

  refreshDevices: () => Promise<void>;
  setSelectedDevice: (name: string | null) => void;
  setChannels: (channels: 1 | 2) => void;
  patchDsp: (patch: Partial<LiveDspSettings>) => void;
  resetDsp: () => void;
  start: () => Promise<string | null>;
  stop: () => Promise<void>;
  toggleBlackout: () => void;
  toggleFreeze: () => void;
  setPerformancePreset: (p: "performance" | "balanced" | "high") => void;
  setOutputMonitor: (index: number) => void;
  setOpenOutput: (open: boolean) => void;
  setThisScreenFullscreen: (on: boolean) => void;
  saveScene: (name: string) => void;
  togglePin: (id: string) => void;
  applyScene: (id: string) => void;
  deleteScene: (id: string) => void;
  setWizardDone: () => void;
  loadScenes: () => Promise<void>;
}

function scenesFile(): Promise<string> {
  return workspacePaths().then((p) => joinPath(p.presets, "live-scenes.json"));
}

export const useLiveStore = create<LiveStore>((set, get) => ({
  devices: [],
  selectedDevice: null,
  channels: 1,
  sampleRate: null,
  dsp: { ...DEFAULT_LIVE_DSP },
  running: false,
  captureInfo: null,
  inputError: null,
  blackout: false,
  freeze: false,
  performancePreset: "balanced",
  outputMonitorIndex: -1,
  outputOpen: false,
  thisScreenFullscreen: false,
  scenes: [],
  activeSceneId: null,
  pinnedIds: [],
  wizardDone: false,

  refreshDevices: async () => {
    try {
      const devices = await listInputDevices();
      set({ devices, inputError: null });
    } catch (e) {
      set({ inputError: String(e) });
    }
  },

  setSelectedDevice: (name) => set({ selectedDevice: name }),
  setChannels: (channels) => set({ channels }),

  patchDsp: (patch) => {
    const dsp = { ...get().dsp, ...patch };
    set({ dsp });
    liveEngine.setDsp(patch);
  },

  resetDsp: () => {
    set({ dsp: { ...DEFAULT_LIVE_DSP } });
    liveEngine.setDsp(DEFAULT_LIVE_DSP);
  },

  start: async () => {
    const s = get();
    try {
      const info = await liveEngine.start({
        device: s.selectedDevice,
        channels: s.channels,
        sampleRate: s.sampleRate,
      });
      liveEngine.setDsp(s.dsp);
      set({ running: true, captureInfo: info, inputError: null, blackout: false, freeze: false });
      void emit("live-control", { type: "started" });
      return info.device;
    } catch (e) {
      set({ inputError: String(e) });
      return null;
    }
  },

  stop: async () => {
    await liveEngine.stop();
    set({ running: false, captureInfo: null, blackout: false, freeze: false });
    void emit("live-control", { type: "stopped" });
  },

  toggleBlackout: () => {
    const blackout = !get().blackout;
    set({ blackout });
    void emit("live-control", { type: "blackout", value: blackout });
  },

  toggleFreeze: () => {
    const freeze = !get().freeze;
    set({ freeze });
    void emit("live-control", { type: "freeze", value: freeze });
  },

  setPerformancePreset: (p) => {
    set({ performancePreset: p });
    const patch =
      p === "performance"
        ? { smoothing: 0.5, motionIntensity: 0.85 }
        : p === "high"
          ? { smoothing: 0.22, motionIntensity: 1.15 }
          : { smoothing: 0.35, motionIntensity: 1 };
    get().patchDsp(patch);
    void emit("live-control", { type: "quality", value: p });
  },

  setOutputMonitor: (index) => set({ outputMonitorIndex: index }),
  setOpenOutput: (open) => set({ outputOpen: open }),
  setThisScreenFullscreen: (on) => set({ thisScreenFullscreen: on }),

  saveScene: (name) => {
    const project = useProjectStore.getState();
    const scene: LiveScene = {
      id: `scene-${Date.now().toString(36)}`,
      name,
      visualizerId: project.visualizerId,
      settings: JSON.parse(JSON.stringify(project.settings)),
      dsp: { ...get().dsp },
      aspect: project.composition.aspect,
      artworkEnabled: project.composition.artwork.enabled,
      logoEnabled: project.composition.logo.enabled,
      textEnabled: project.composition.text.title.enabled || project.composition.text.artist.enabled,
    };
    const scenes = [...get().scenes, scene];
    set({ scenes });
    void persistScenes(scenes);
  },

  applyScene: (id) => {
    const scene = get().scenes.find((x) => x.id === id);
    if (!scene) return;
    const project = useProjectStore.getState();
    project.setVisualizerId(scene.visualizerId);
    useLiveStore.getState().patchDsp(scene.dsp);
    set({ activeSceneId: id });
    void emit("live-control", {
      type: "scene",
      visualizerId: scene.visualizerId,
      settings: scene.settings,
      aspect: scene.aspect,
    });
  },

  deleteScene: (id) => {
    const scenes = get().scenes.filter((x) => x.id !== id);
    set({ scenes, activeSceneId: get().activeSceneId === id ? null : get().activeSceneId });
    void persistScenes(scenes);
  },

  togglePin: (id) => {
    const pinned = get().pinnedIds.includes(id)
      ? get().pinnedIds.filter((x) => x !== id)
      : [...get().pinnedIds, id];
    set({ pinnedIds: pinned });
    void workspacePaths().then((p) =>
      writeTextFile(
        joinPath(p.data, "live-settings.json"),
        JSON.stringify({ wizardDone: get().wizardDone, pinnedIds: pinned }),
      ),
    );
  },

  setWizardDone: () => {
    set({ wizardDone: true });
    void workspacePaths().then((p) =>
      writeTextFile(
        joinPath(p.data, "live-settings.json"),
        JSON.stringify({ wizardDone: true }),
      ),
    );
  },

  loadScenes: async () => {
    try {
      const raw = JSON.parse(await readTextFile(await scenesFile())) as { scenes?: LiveScene[] };
      set({ scenes: Array.isArray(raw.scenes) ? raw.scenes : [] });
    } catch {
      /* first run */
    }
  },
}));

async function persistScenes(scenes: LiveScene[]): Promise<void> {
  try {
    await writeTextFile(await scenesFile(), JSON.stringify({ scenes }, null, 2));
  } catch {
    /* best effort */
  }
}

export async function loadLiveSettings(): Promise<boolean> {
  try {
    const p = await workspacePaths();
    const raw = JSON.parse(await readTextFile(joinPath(p.data, "live-settings.json"))) as {
      wizardDone?: boolean;
    };
    return raw.wizardDone === true;
  } catch {
    return false;
  }
}

export async function loadPinnedIds(): Promise<string[]> {
  try {
    const p = await workspacePaths();
    const raw = JSON.parse(await readTextFile(joinPath(p.data, "live-settings.json"))) as {
      pinnedIds?: string[];
    };
    return Array.isArray(raw.pinnedIds) ? raw.pinnedIds : [];
  } catch {
    return [];
  }
}

