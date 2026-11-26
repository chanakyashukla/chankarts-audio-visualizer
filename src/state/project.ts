// Project store: everything that serializes into a .cavproj file, plus
// preset library management, save/open and autosave/recovery.

import { create } from "zustand";
import type {
  Aspect,
  ArtworkSettings,
  BackgroundSettings,
  ColorTheme,
  Composition,
  ExportSettings,
  ImportedAudio,
  LogoSettings,
  LyricsState,
  LyricLine,
  LyricTypography,
  OverlaySettings,
  SavedPreset,
  TextElement,
  TextElementLayout,
  TimelineState,
  VisualizerSettings,
} from "../types";
import {
  buildProject,
  defaultTimeline,
  parseProjectJson,
  serializeProject,
  toBundle,
} from "../projects/serialization";
import { DEFAULT_COMPOSITION } from "../artwork/defaults";
import { extractPalette } from "../artwork/palette";
import { fitElementToFrame, type TextKind } from "../typography/render";
import { mergeSettings } from "../visualizers/engine/settings";
import { DEFAULT_LYRICS_STATE } from "../lyrics/defaults";
import { normalizeLineEnds, nudgeLine, setLineEnd, setLineStart } from "../lyrics/timing";
import { visualizerById, defaultVisualizer } from "../visualizers/registry";
import * as api from "../projects/api";
import { useAppStore } from "./app";
import { usePlayerStore } from "./player";
import { uid } from "../utils/format";

export const APP_VERSION = "0.3.0";

export interface ProjectSlice {
  name: string;
  projectPath: string | null;
  createdAt: string;
  collected: boolean;
  dirty: boolean;
  library: ImportedAudio[];
  audio: ImportedAudio | null;
  visualizerId: string;
  settings: VisualizerSettings;
  composition: Composition;
  lyrics: LyricsState;
  timeline: TimelineState;
  customPresets: SavedPreset[];
  favoritePresetIds: string[];
  colorThemes: ColorTheme[];

  newProject: () => void;
  addAudioFiles: (paths: string[]) => Promise<void>;
  selectTrack: (imported: ImportedAudio) => Promise<void>;
  removeTrack: (imported: ImportedAudio) => void;

  setVisualizerId: (id: string) => void;
  patchSettings: (patch: Partial<VisualizerSettings>) => void;
  patchBackground: (patch: Partial<BackgroundSettings>) => void;
  patchOverlay: (patch: Partial<OverlaySettings>) => void;
  resetSettings: () => void;

  setAspect: (aspect: Aspect) => void;
  patchArtwork: (patch: Partial<ArtworkSettings>) => void;
  patchLogo: (patch: Partial<LogoSettings>) => void;
  patchTextElement: (kind: TextKind, patch: Partial<TextElement>) => void;
  patchTextLayout: (kind: TextKind, patch: Partial<TextElementLayout>) => void;
  fitAllTextToFrame: () => void;
  patchExportSettings: (patch: Partial<ExportSettings>) => void;
  setArtworkImage: (path: string | null) => Promise<void>;
  setLogoImage: (path: string | null) => void;
  applyArtworkPalette: () => void;

  setLyrics: (patch: Partial<LyricsState>) => void;
  setTypography: (patch: Partial<LyricTypography>) => void;
  setLines: (lines: LyricLine[]) => void;
  addLine: () => void;
  removeLine: (id: string) => void;
  updateLine: (id: string, patch: Partial<LyricLine>) => void;
  moveLine: (id: string, direction: -1 | 1) => void;
  nudgeLineById: (id: string, deltaSeconds: number) => void;
  setLineStartById: (id: string, start: number) => void;
  setLineEndById: (id: string, end: number) => void;

  setTimeline: (patch: Partial<TimelineState>) => void;

  saveCustomPreset: (name: string) => void;
  deleteCustomPreset: (id: string) => void;
  applyCustomPreset: (id: string) => void;
  toggleFavorite: (id: string) => void;
  addColorTheme: (name: string, colors: string[]) => void;
  deleteColorTheme: (id: string) => void;

  saveProject: (path?: string) => Promise<boolean>;
  openProject: (path: string) => Promise<boolean>;
  openProjectText: (text: string, path: string | null) => Promise<boolean>;
  collectMedia: () => Promise<void>;
  writeRecovery: () => Promise<void>;
  restoreFromRecovery: () => Promise<boolean>;
  loadPresetLibrary: () => Promise<void>;
}

function freshSettings(): VisualizerSettings {
  return mergeSettings(defaultVisualizer().defaultSettings);
}

function freshState() {
  return {
    name: "Untitled Project",
    projectPath: null as string | null,
    createdAt: new Date().toISOString(),
    collected: false,
    dirty: false,
    library: [] as ImportedAudio[],
    audio: null as ImportedAudio | null,
    visualizerId: defaultVisualizer().id,
    settings: freshSettings(),
    composition: JSON.parse(JSON.stringify(DEFAULT_COMPOSITION)) as Composition,
    lyrics: JSON.parse(JSON.stringify(DEFAULT_LYRICS_STATE)) as LyricsState,
    timeline: defaultTimeline(),
  };
}

export const useProjectStore = create<ProjectSlice>((set, get) => ({
  ...freshState(),
  customPresets: [],
  favoritePresetIds: [],
  colorThemes: [],

  newProject: () => {
    const keep = {
      customPresets: get().customPresets,
      favoritePresetIds: get().favoritePresetIds,
      colorThemes: get().colorThemes,
      library: get().library,
    };
    set({ ...freshState(), ...keep });
    useAppStore.getState().toast("info", "New project created");
  },

  addAudioFiles: async (paths) => {
    const toast = useAppStore.getState().toast;
    const imported: ImportedAudio[] = [];
    for (const path of paths) {
      try {
        const result = await api.importAudio(path);
        imported.push(result);
      } catch (e) {
        toast("error", `Could not import ${api.fileNameOf(path)}: ${String(e)}`);
      }
    }
    if (imported.length === 0) return;
    set({ library: [...get().library, ...imported] });
    if (!get().audio) {
      await get().selectTrack(imported[0]);
    } else {
      toast("success", `Imported ${imported.length} file${imported.length > 1 ? "s" : ""}`);
    }
  },

  selectTrack: async (imported) => {
    set({ audio: imported, dirty: true });
    // Auto-fill overlay texts on first use.
    const ov = get().settings.overlay;
    const patch: Partial<OverlaySettings> = {};
    if (!ov.titleText && imported.metadata.title) patch.titleText = imported.metadata.title;
    if (!ov.artistText && imported.metadata.artist) patch.artistText = imported.metadata.artist;
    if (!ov.albumText && imported.metadata.album) patch.albumText = imported.metadata.album;
    if (Object.keys(patch).length > 0) {
      set({ settings: { ...get().settings, overlay: { ...ov, ...patch } } });
    }
    // Auto-fill typography text elements (kept disabled until the user enables).
    const text = get().composition.text;
    const textPatch: { title?: Partial<TextElement>; artist?: Partial<TextElement> } = {};
    if (!text.title.text && imported.metadata.title) textPatch.title = { text: imported.metadata.title };
    if (!text.artist.text && imported.metadata.artist) textPatch.artist = { text: imported.metadata.artist };
    if (Object.keys(textPatch).length > 0) {
      set({
        composition: {
          ...get().composition,
          text: {
            title: textPatch.title ? { ...text.title, ...textPatch.title } : text.title,
            artist: textPatch.artist ? { ...text.artist, ...textPatch.artist } : text.artist,
          },
        },
      });
    }
    await usePlayerStore.getState().loadTrack(imported);
  },

  removeTrack: (imported) => {
    const library = get().library.filter((t) => t !== imported);
    set({ library, dirty: true });
    if (get().audio === imported) {
      const next = library[0] ?? null;
      set({ audio: next });
      if (next) void get().selectTrack(next);
    }
  },

  setVisualizerId: (id) => {
    const vis = visualizerById(id);
    if (!vis) return;
    set({
      visualizerId: id,
      settings: mergeSettings({ ...vis.defaultSettings, background: get().settings.background, overlay: get().settings.overlay }),
      dirty: true,
    });
  },

  patchSettings: (patch) => {
    set({ settings: { ...get().settings, ...patch }, dirty: true });
  },

  patchBackground: (patch) => {
    set({
      settings: { ...get().settings, background: { ...get().settings.background, ...patch } },
      dirty: true,
    });
  },

  patchOverlay: (patch) => {
    set({
      settings: { ...get().settings, overlay: { ...get().settings.overlay, ...patch } },
      dirty: true,
    });
  },

  resetSettings: () => {
    const vis = visualizerById(get().visualizerId) ?? defaultVisualizer();
    set({
      settings: mergeSettings({ ...vis.defaultSettings, background: get().settings.background, overlay: get().settings.overlay }),
      dirty: true,
    });
    useAppStore.getState().toast("info", "Visualizer settings reset to defaults");
  },

  setAspect: (aspect) => {
    set({ composition: { ...get().composition, aspect }, dirty: true });
  },

  patchArtwork: (patch) => {
    set({
      composition: {
        ...get().composition,
        artwork: { ...get().composition.artwork, ...patch },
      },
      dirty: true,
    });
  },

  patchLogo: (patch) => {
    set({
      composition: { ...get().composition, logo: { ...get().composition.logo, ...patch } },
      dirty: true,
    });
  },

  patchExportSettings: (patch) => {
    set({
      composition: { ...get().composition, export: { ...get().composition.export, ...patch } },
      dirty: true,
    });
  },

  patchTextElement: (kind, patch) => {
    const composition = get().composition;
    set({
      composition: {
        ...composition,
        text: {
          ...composition.text,
          [kind]: { ...composition.text[kind], ...patch },
        },
      },
      dirty: true,
    });
  },

  patchTextLayout: (kind, patch) => {
    const composition = get().composition;
    const aspect = composition.aspect;
    const element = composition.text[kind];
    set({
      composition: {
        ...composition,
        text: {
          ...composition.text,
          [kind]: {
            ...element,
            layouts: {
              ...element.layouts,
              [aspect]: { ...element.layouts[aspect], ...patch },
            },
          },
        },
      },
      dirty: true,
    });
  },

  fitAllTextToFrame: () => {
    const dims: Record<Aspect, [number, number]> = {
      landscape: [1920, 1080],
      portrait: [1080, 1920],
      square: [1080, 1080],
    };
    const composition = get().composition;
    const next = { ...composition.text };
    for (const kind of ["title", "artist"] as TextKind[]) {
      const el = next[kind];
      const layouts = { ...el.layouts };
      for (const aspect of ["landscape", "portrait", "square"] as Aspect[]) {
        const [w, h] = dims[aspect];
        layouts[aspect] = fitElementToFrame(el, kind, w, h, aspect);
      }
      next[kind] = { ...el, layouts };
    }
    set({ composition: { ...composition, text: next }, dirty: true });
    useAppStore.getState().toast("success", "Text fitted to frame for all aspect ratios");
  },

  setArtworkImage: async (path) => {
    const artwork = { ...get().composition.artwork, imagePath: path, imageSource: null };
    if (path) {
      artwork.enabled = true;
      // Best-effort palette extraction for theme matching.
      try {
        artwork.palette = await extractPalette(path);
      } catch {
        artwork.palette = [];
      }
    }
    set({ composition: { ...get().composition, artwork }, dirty: true });
  },

  setLogoImage: (path) => {
    const logo = { ...get().composition.logo, imagePath: path, imageSource: null };
    if (path) logo.enabled = true;
    set({ composition: { ...get().composition, logo }, dirty: true });
  },

  applyArtworkPalette: () => {
    const palette = get().composition.artwork.palette;
    if (palette.length === 0) {
      useAppStore.getState().toast("warning", "No artwork palette yet - import artwork first");
      return;
    }
    get().patchSettings({
      color1: palette[0] ?? get().settings.color1,
      color2: palette[1] ?? get().settings.color2,
      color3: palette[2] ?? get().settings.color3,
    });
    useAppStore.getState().toast("success", "Visualizer colours set from artwork palette");
  },

  setLyrics: (patch) => {
    set({ lyrics: { ...get().lyrics, ...patch }, dirty: true });
  },

  setTypography: (patch) => {
    set({
      lyrics: { ...get().lyrics, typography: { ...get().lyrics.typography, ...patch } },
      dirty: true,
    });
  },

  setLines: (lines) => {
    set({ lyrics: { ...get().lyrics, lines: normalizeLineEnds(lines) }, dirty: true });
  },

  addLine: () => {
    const lines = [...get().lyrics.lines];
    const last = lines[lines.length - 1];
    const start = last ? (last.end ?? last.start + 4) + 0.5 : 0;
    lines.push({
      id: uid("line"),
      start,
      end: start + 3,
      text: "New lyric line",
      words: [{ text: "New lyric line", start: null, end: null }],
    });
    set({ lyrics: { ...get().lyrics, lines }, dirty: true });
  },

  removeLine: (id) => {
    set({
      lyrics: { ...get().lyrics, lines: get().lyrics.lines.filter((l) => l.id !== id) },
      dirty: true,
    });
  },

  updateLine: (id, patch) => {
    set({
      lyrics: {
        ...get().lyrics,
        lines: get().lyrics.lines.map((l) =>
          l.id === id ? { ...l, ...patch, words: patch.words ?? l.words } : l,
        ),
      },
      dirty: true,
    });
  },

  moveLine: (id, direction) => {
    const lines = [...get().lyrics.lines];
    const idx = lines.findIndex((l) => l.id === id);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= lines.length) return;
    [lines[idx], lines[target]] = [lines[target], lines[idx]];
    set({ lyrics: { ...get().lyrics, lines }, dirty: true });
  },

  nudgeLineById: (id, deltaSeconds) => {
    set({
      lyrics: {
        ...get().lyrics,
        lines: get().lyrics.lines.map((l) => (l.id === id ? nudgeLine(l, deltaSeconds) : l)),
      },
      dirty: true,
    });
  },

  setLineStartById: (id, start) => {
    set({
      lyrics: {
        ...get().lyrics,
        lines: get().lyrics.lines.map((l) => (l.id === id ? setLineStart(l, start) : l)),
      },
      dirty: true,
    });
  },

  setLineEndById: (id, end) => {
    set({
      lyrics: {
        ...get().lyrics,
        lines: get().lyrics.lines.map((l) => (l.id === id ? setLineEnd(l, end) : l)),
      },
      dirty: true,
    });
  },

  setTimeline: (patch) => {
    set({ timeline: { ...get().timeline, ...patch }, dirty: true });
  },

  saveCustomPreset: (name) => {
    const preset: SavedPreset = {
      id: uid("preset"),
      name,
      baseVisualizerId: get().visualizerId,
      category: (visualizerById(get().visualizerId)?.category ?? "Spectrum & Equalizer"),
      settings: JSON.parse(JSON.stringify(get().settings)) as VisualizerSettings,
      createdAt: new Date().toISOString(),
    };
    set({ customPresets: [...get().customPresets, preset], dirty: true });
    void persistPresetLibrary(get());
    useAppStore.getState().toast("success", `Preset "${name}" saved`);
  },

  deleteCustomPreset: (id) => {
    set({ customPresets: get().customPresets.filter((p) => p.id !== id), dirty: true });
    void persistPresetLibrary(get());
  },

  applyCustomPreset: (id) => {
    const preset = get().customPresets.find((p) => p.id === id);
    if (!preset) return;
    set({
      visualizerId: preset.baseVisualizerId,
      settings: mergeSettings(preset.settings),
      dirty: true,
    });
  },

  toggleFavorite: (id) => {
    const favorites = get().favoritePresetIds.includes(id)
      ? get().favoritePresetIds.filter((f) => f !== id)
      : [...get().favoritePresetIds, id];
    set({ favoritePresetIds: favorites, dirty: true });
    void persistPresetLibrary(get());
  },

  addColorTheme: (name, colors) => {
    const theme: ColorTheme = { id: uid("theme"), name, colors, createdAt: new Date().toISOString() };
    set({ colorThemes: [...get().colorThemes, theme], dirty: true });
    void persistPresetLibrary(get());
  },

  deleteColorTheme: (id) => {
    set({ colorThemes: get().colorThemes.filter((t) => t.id !== id), dirty: true });
    void persistPresetLibrary(get());
  },

  saveProject: async (path) => {
    const state = get();
    const app = useAppStore.getState();
    let target = path ?? state.projectPath;
    if (!target) {
      target = await api.askSaveProjectPath(state.name || "Untitled Project");
      if (!target) return false;
    }
    const project = buildProject(
      {
        audio: state.audio,
        visualizerId: state.visualizerId,
        settings: state.settings,
        composition: state.composition,
        lyrics: state.lyrics,
        timeline: state.timeline,
        customPresets: state.customPresets,
        favoritePresetIds: state.favoritePresetIds,
        colorThemes: state.colorThemes,
      },
      {
        name: state.name,
        createdAt: state.createdAt,
        appVersion: APP_VERSION,
        sourcePath: state.audio?.metadata.sourcePath ?? null,
        relativePath: null,
        collected: state.collected,
      },
    );
    try {
      await api.saveProjectFile(target, serializeProject(project));
      set({ projectPath: target, dirty: false });
      app.addRecent(target, state.name);
      app.toast("success", `Saved ${api.fileNameOf(target)}`);
      return true;
    } catch (e) {
      app.toast("error", `Save failed: ${String(e)}`);
      return false;
    }
  },

  openProject: async (path) => {
    try {
      const text = await api.readTextFile(path);
      return await get().openProjectText(text, path);
    } catch (e) {
      useAppStore.getState().toast("error", `Could not open project: ${String(e)}`);
      return false;
    }
  },

  openProjectText: async (text, path) => {
    const app = useAppStore.getState();
    const { project, issues } = parseProjectJson(text);
    if (!project) {
      app.toast("error", `Not a valid project: ${issues.join(", ")}`);
      return false;
    }
    for (const issue of issues.slice(0, 4)) app.toast("warning", issue);

    const bundle = toBundle(project);
    set({
      name: project.name,
      projectPath: path,
      createdAt: project.createdAt,
      collected: project.audio?.collected ?? false,
      dirty: false,
      audio: bundle.audio,
      visualizerId: visualizerById(bundle.visualizerId) ? bundle.visualizerId : defaultVisualizer().id,
      settings: bundle.settings,
      composition: bundle.composition,
      lyrics: bundle.lyrics,
      timeline: bundle.timeline,
      customPresets: [...get().customPresets, ...bundle.customPresets.filter((p) => !get().customPresets.some((q) => q.id === p.id))],
      favoritePresetIds: bundle.favoritePresetIds,
    });
    if (path) app.addRecent(path, project.name);

    // Restore audio playback from the project's audio reference.
    if (project.audio) {
      const candidates: string[] = [];
      if (project.audio.relativePath && path) {
        candidates.push(api.joinPath(api.parentDir(path), project.audio.relativePath));
      }
      if (project.audio.sourcePath) candidates.push(project.audio.sourcePath);
      let restored = false;
      for (const candidate of candidates) {
        try {
          if (await api.fileExists(candidate)) {
            const imported = await api.importAudio(candidate);
            await get().selectTrack(imported);
            restored = true;
            break;
          }
        } catch {
          /* try next candidate */
        }
      }
      if (!restored) {
        app.toast(
          "warning",
          `Audio file for this project could not be found. Use "Locate audio" to reconnect it.`,
        );
      }
    }
    app.setView("visualizer");
    return true;
  },

  collectMedia: async () => {
    const state = get();
    const app = useAppStore.getState();
    if (!state.projectPath) {
      app.toast("warning", "Save the project before collecting media");
      return;
    }
    if (!state.audio) {
      app.toast("warning", "No audio to collect");
      return;
    }
    const projectDir = api.parentDir(state.projectPath);
    const baseName = state.name.replace(/[^\w\- ]+/g, "").trim() || "Project";
    const assetDir = api.joinPath(projectDir, `${baseName}.assets`);
    const destName = api.fileNameOf(state.audio.metadata.sourcePath);
    const destPath = api.joinPath(assetDir, destName);
    try {
      await api.copyFile(state.audio.metadata.sourcePath, destPath);
      const rel = `${baseName}.assets/${destName}`;
      set({ collected: true, dirty: true });
      await get().saveProject();
      app.toast("success", `Media collected into ${baseName}.assets/`);
      // rewrite relative path by saving again with collected info
      const project = buildProject(
        {
          audio: state.audio,
          visualizerId: state.visualizerId,
          settings: state.settings,
          composition: state.composition,
          lyrics: state.lyrics,
          timeline: state.timeline,
          customPresets: state.customPresets,
          favoritePresetIds: state.favoritePresetIds,
          colorThemes: state.colorThemes,
        },
        {
          name: state.name,
          createdAt: state.createdAt,
          appVersion: APP_VERSION,
          sourcePath: state.audio.metadata.sourcePath,
          relativePath: rel,
          collected: true,
        },
      );
      await api.saveProjectFile(state.projectPath, serializeProject(project));
    } catch (e) {
      app.toast("error", `Collect media failed: ${String(e)}`);
    }
  },

  writeRecovery: async () => {
    const state = get();
    const app = useAppStore.getState();
    if (!app.paths) return;
    try {
      const project = buildProject(
        {
          audio: state.audio,
          visualizerId: state.visualizerId,
          settings: state.settings,
          composition: state.composition,
          lyrics: state.lyrics,
          timeline: state.timeline,
          customPresets: state.customPresets,
          favoritePresetIds: state.favoritePresetIds,
          colorThemes: state.colorThemes,
        },
        {
          name: state.name,
          createdAt: state.createdAt,
          appVersion: APP_VERSION,
          sourcePath: state.audio?.metadata.sourcePath ?? null,
          relativePath: null,
          collected: state.collected,
        },
      );
      const dir = api.joinPath(app.paths.data, "Autosave");
      await api.writeTextFile(api.joinPath(dir, "recovery.cavproj"), serializeProject(project));
      await api.writeTextFile(
        api.joinPath(dir, "recovery.json"),
        JSON.stringify(
          {
            savedAt: new Date().toISOString(),
            projectPath: state.projectPath,
            projectName: state.name,
          },
          null,
          2,
        ),
      );
    } catch {
      /* recovery is best-effort */
    }
  },

  restoreFromRecovery: async () => {
    const app = useAppStore.getState();
    if (!app.recovery) return false;
    try {
      const text = await api.readTextFile(app.recovery.path);
      const ok = await get().openProjectText(text, app.recovery.projectPath);
      if (ok) {
        set({ dirty: true });
        app.dismissRecovery();
        app.toast("success", "Recovered unsaved work from autosave");
      }
      return ok;
    } catch (e) {
      app.toast("error", `Recovery failed: ${String(e)}`);
      return false;
    }
  },

  loadPresetLibrary: async () => {
    const app = useAppStore.getState();
    if (!app.paths) return;
    try {
      const raw = JSON.parse(await api.readTextFile(api.joinPath(app.paths.presets, "custom-presets.json")));
      const presets = Array.isArray(raw?.presets) ? raw.presets : [];
      const themes = Array.isArray(raw?.themes) ? raw.themes : [];
      const favorites = Array.isArray(raw?.favorites) ? raw.favorites : [];
      set({
        customPresets: presets,
        colorThemes: themes,
        favoritePresetIds: favorites,
      });
    } catch {
      /* first run */
    }
  },
}));

function persistPresetLibrary(state: ProjectSlice): Promise<void> {
  const app = useAppStore.getState();
  if (!app.paths) return Promise.resolve();
  return api
    .writeTextFile(
      api.joinPath(app.paths.presets, "custom-presets.json"),
      JSON.stringify(
        {
          presets: state.customPresets,
          themes: state.colorThemes,
          favorites: state.favoritePresetIds,
        },
        null,
        2,
      ),
    )
    .catch(() => undefined);
}
