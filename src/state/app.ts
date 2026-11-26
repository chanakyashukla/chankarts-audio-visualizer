// App store: navigation, settings, paths, recents and notifications.

import { create } from "zustand";
import type { AppPaths, AppSettings, AppView, RecentProject } from "../types";
import { DEFAULT_APP_SETTINGS, sanitizeAppSettings } from "../projects/serialization";
import * as api from "../projects/api";

export interface Toast {
  id: number;
  kind: "info" | "success" | "warning" | "error";
  text: string;
}

interface SettingsFile {
  appSettings: AppSettings;
  recents: RecentProject[];
  recentPresetIds: string[];
}

export interface AppSlice {
  view: AppView;
  paths: AppPaths | null;
  appSettings: AppSettings;
  recents: RecentProject[];
  recentPresetIds: string[];
  toasts: Toast[];
  recovery: { path: string; savedAt: string; projectName: string; projectPath: string | null } | null;
  setView: (view: AppView) => void;
  bootstrap: () => Promise<void>;
  setAppSettings: (patch: Partial<AppSettings>) => void;
  addRecent: (path: string, name: string) => void;
  addRecentPreset: (id: string) => void;
  dismissRecovery: () => void;
  toast: (kind: Toast["kind"], text: string) => void;
  dismissToast: (id: number) => void;
}

let toastCounter = 0;

async function loadSettingsFile(paths: AppPaths): Promise<SettingsFile> {
  const file = api.joinPath(paths.data, "settings.json");
  try {
    const text = await api.readTextFile(file);
    const raw = JSON.parse(text) as Partial<SettingsFile>;
    return {
      appSettings: sanitizeAppSettings(raw.appSettings),
      recents: Array.isArray(raw.recents) ? raw.recents : [],
      recentPresetIds: Array.isArray(raw.recentPresetIds) ? raw.recentPresetIds : [],
    };
  } catch {
    return { appSettings: { ...DEFAULT_APP_SETTINGS }, recents: [], recentPresetIds: [] };
  }
}

export const useAppStore = create<AppSlice>((set, get) => ({
  view: "home",
  paths: null,
  appSettings: { ...DEFAULT_APP_SETTINGS },
  recents: [],
  recentPresetIds: [],
  toasts: [],
  recovery: null,

  setView: (view) => set({ view }),

  bootstrap: async () => {
    const paths = await api.resolvePaths();
    const settingsFile = await loadSettingsFile(paths);
    set({ paths, appSettings: settingsFile.appSettings, recents: settingsFile.recents });

    // recovery check
    try {
      const manifestPath = api.joinPath(paths.data, "Autosave", "recovery.json");
      const manifestRaw = JSON.parse(await api.readTextFile(manifestPath)) as {
        savedAt: string;
        projectPath: string | null;
        projectName: string;
      };
      const recoveryPath = api.joinPath(paths.data, "Autosave", "recovery.cavproj");
      if (await api.fileExists(recoveryPath)) {
        set({
          recovery: {
            path: recoveryPath,
            savedAt: manifestRaw.savedAt,
            projectName: manifestRaw.projectName ?? "Untitled Project",
            projectPath: manifestRaw.projectPath ?? null,
          },
        });
      }
    } catch {
      /* no recovery available */
    }
  },

  setAppSettings: (patch) => {
    const next = { ...get().appSettings, ...patch };
    set({ appSettings: next });
    void persistSettings(get());
  },

  addRecent: (path, name) => {
    const recents = [
      { path, name, openedAt: new Date().toISOString() },
      ...get().recents.filter((r) => r.path !== path),
    ].slice(0, 12);
    set({ recents });
    void persistSettings(get());
  },

  addRecentPreset: (id) => {
    const recentPresetIds = [id, ...get().recentPresetIds.filter((r) => r !== id)].slice(0, 10);
    set({ recentPresetIds });
    void persistSettings(get());
  },

  dismissRecovery: () => set({ recovery: null }),

  toast: (kind, text) => {
    const id = ++toastCounter;
    set({ toasts: [...get().toasts, { id, kind, text }] });
    window.setTimeout(() => {
      set({ toasts: get().toasts.filter((t) => t.id !== id) });
    }, kind === "error" ? 8000 : 4200);
  },

  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

function persistSettings(state: AppSlice): Promise<void> {
  if (!state.paths) return Promise.resolve();
  const file: SettingsFile = {
    appSettings: state.appSettings,
    recents: state.recents,
    recentPresetIds: state.recentPresetIds,
  };
  return api
    .writeTextFile(api.joinPath(state.paths.data, "settings.json"), JSON.stringify(file, null, 2))
    .catch(() => undefined);
}
