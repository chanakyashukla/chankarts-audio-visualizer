// Project serialization: .cavproj <-> state, with strict validation.
// Unknown or damaged data is repaired to safe defaults and reported as
// issues instead of throwing - projects never fail to open silently.

import type {
  AppSettings,
  CavProject,
  ColorTheme,
  Composition,
  ImportedAudio,
  LyricsState,
  LyricLine,
  SavedPreset,
  TimelineState,
  VisualizerSettings,
} from "../types";
import { sanitizeSettings, mergeSettings } from "../visualizers/engine/settings";
import { sanitizeComposition } from "../artwork/defaults";
import { DEFAULT_LYRICS_STATE, DEFAULT_LYRIC_TYPOGRAPHY } from "../lyrics/defaults";
import { normalizeLineEnds } from "../lyrics/timing";
import { uid } from "../utils/format";

export const PROJECT_FORMAT = "cavproj";
export const PROJECT_VERSION = 2;

export interface ProjectBundle {
  audio: ImportedAudio | null;
  visualizerId: string;
  settings: VisualizerSettings;
  composition: Composition;
  lyrics: LyricsState;
  timeline: TimelineState;
  customPresets: SavedPreset[];
  favoritePresetIds: string[];
  colorThemes: ColorTheme[];
}

export interface ValidationResult {
  project: CavProject | null;
  issues: string[];
}

export function defaultTimeline(): TimelineState {
  return { zoom: 90, scroll: 0, snap: false, followPlayback: true };
}

export function buildProject(bundle: ProjectBundle, meta: {
  name: string;
  createdAt: string;
  appVersion: string;
  sourcePath: string | null;
  relativePath: string | null;
  collected: boolean;
}): CavProject {
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    appVersion: meta.appVersion,
    name: meta.name,
    createdAt: meta.createdAt,
    modifiedAt: new Date().toISOString(),
    audio: bundle.audio
      ? {
          sourcePath: bundle.audio.metadata.sourcePath,
          relativePath: meta.relativePath,
          collected: meta.collected,
          metadata: bundle.audio.metadata,
          peaks: Array.from(bundle.audio.peaks),
          nativeFallback: bundle.audio.nativeFallback,
        }
      : null,
    visualizer: {
      presetId: bundle.visualizerId,
      settings: bundle.settings,
      favoriteIds: bundle.favoritePresetIds,
    },
    composition: bundle.composition,
    lyrics: bundle.lyrics,
    timeline: bundle.timeline,
    customPresets: bundle.customPresets,
  };
}

function sanitizeLines(raw: unknown, issues: string[]): LyricLine[] {
  if (!Array.isArray(raw)) {
    if (raw !== undefined) issues.push("lyric lines were invalid; cleared");
    return [];
  }
  const out: LyricLine[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const o = item as Record<string, unknown>;
    const start = typeof o.start === "number" && Number.isFinite(o.start) ? o.start : 0;
    const text = typeof o.text === "string" ? o.text : "";
    if (!text.trim()) continue;
    const wordsRaw = Array.isArray(o.words) ? o.words : [];
    const words = wordsRaw
      .map((w) => {
        const ww = w as Record<string, unknown>;
        return {
          text: typeof ww.text === "string" ? ww.text : "",
          start: typeof ww.start === "number" ? ww.start : null,
          end: typeof ww.end === "number" ? ww.end : null,
        };
      })
      .filter((w) => w.text.length > 0);
    out.push({
      id: typeof o.id === "string" ? o.id : uid("line"),
      start,
      end: typeof o.end === "number" ? o.end : null,
      text,
      words: words.length > 0 ? words : text.split(/(\s+)/).filter((t) => t.length > 0).map((t) => ({ text: t, start: null, end: null })),
    });
  }
  return normalizeLineEnds(out);
}

function sanitizeLyrics(raw: unknown, issues: string[]): LyricsState {
  if (typeof raw !== "object" || raw === null) {
    return structuredClone(JSON.parse(JSON.stringify(DEFAULT_LYRICS_STATE)));
  }
  const o = raw as Record<string, unknown>;
  const styles = [
    "standard-centered",
    "karaoke-highlight",
    "one-word",
    "scrolling",
    "fade-in-out",
    "typewriter",
    "cinematic",
    "kinetic-words",
    "current-and-next",
    "audio-reactive",
  ];
  const style =
    typeof o.style === "string" && styles.includes(o.style)
      ? (o.style as LyricsState["style"])
      : "standard-centered";
  const typRaw = o.typography as Partial<typeof DEFAULT_LYRIC_TYPOGRAPHY> | undefined;
  return {
    enabled: typeof o.enabled === "boolean" ? o.enabled : true,
    style,
    lines: sanitizeLines(o.lines, issues),
    typography: { ...DEFAULT_LYRIC_TYPOGRAPHY, ...(typRaw ?? {}) },
    globalOffset: typeof o.globalOffset === "number" && Number.isFinite(o.globalOffset) ? o.globalOffset : 0,
    showRomanization: typeof o.showRomanization === "boolean" ? o.showRomanization : false,
  };
}

function sanitizeTimeline(raw: unknown): TimelineState {
  const base = defaultTimeline();
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  return {
    zoom: typeof o.zoom === "number" && o.zoom > 0 ? o.zoom : base.zoom,
    scroll: typeof o.scroll === "number" && o.scroll >= 0 ? o.scroll : base.scroll,
    snap: typeof o.snap === "boolean" ? o.snap : base.snap,
    followPlayback: typeof o.followPlayback === "boolean" ? o.followPlayback : base.followPlayback,
  };
}

/** Validate arbitrary parsed JSON into a CavProject, collecting issues. */
export function validateProject(raw: unknown): ValidationResult {
  const issues: string[] = [];
  if (typeof raw !== "object" || raw === null) {
    return { project: null, issues: ["file is not a project"] };
  }
  const o = raw as Record<string, unknown>;
  if (o.format !== PROJECT_FORMAT) {
    return { project: null, issues: ["file is not a .cavproj project"] };
  }
  if (typeof o.version !== "number" || o.version > PROJECT_VERSION) {
    issues.push(`project version ${String(o.version)} is newer than supported; best effort load`);
  }

  const vis = (o.visualizer ?? {}) as Record<string, unknown>;
  const { settings, issues: settingsIssues } = sanitizeSettings(vis.settings);
  issues.push(...settingsIssues);
  if (o.name !== undefined && typeof o.name !== "string") {
    issues.push("project name was invalid; using default");
  }

  // V1 -> V2 migration: derive a composition from legacy overlay logo fields.
  let composition = sanitizeComposition(o.composition);
  if (o.version === 1 || o.composition === undefined) {
    const overlay = settings.overlay as unknown as Record<string, unknown>;
    if (overlay.showLogo === true && typeof overlay.logoPath === "string") {
      composition = {
        ...composition,
        logo: { ...composition.logo, enabled: true, imagePath: overlay.logoPath },
      };
    }
  }

  const audioRaw = o.audio as Record<string, unknown> | null | undefined;
  let audio: CavProject["audio"] = null;
  if (audioRaw && typeof audioRaw === "object") {
    const md = (audioRaw.metadata ?? {}) as Record<string, unknown>;
    const num = (v: unknown, d: number): number =>
      typeof v === "number" && Number.isFinite(v) ? v : d;
    const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
    audio = {
      sourcePath: str(audioRaw.sourcePath) ?? "",
      relativePath: str(audioRaw.relativePath),
      collected: audioRaw.collected === true,
      metadata: {
        title: str(md.title),
        artist: str(md.artist),
        album: str(md.album),
        albumArtist: str(md.albumArtist),
        genre: str(md.genre),
        year: str(md.year),
        trackNumber: str(md.trackNumber),
        composer: str(md.composer),
        durationSeconds: num(md.durationSeconds, 0),
        sampleRate: num(md.sampleRate, 44100),
        channels: num(md.channels, 2),
        bitsPerSample: num(md.bitsPerSample, 16),
        codec: str(md.codec) ?? "unknown",
        bitRate: num(md.bitRate, 0),
        fileName: str(md.fileName) ?? "",
        fileSizeBytes: num(md.fileSizeBytes, 0),
        sourcePath: str(md.sourcePath) ?? "",
      },
      peaks: Array.isArray(audioRaw.peaks)
        ? audioRaw.peaks.filter((p): p is number => typeof p === "number" && Number.isFinite(p))
        : [],
      nativeFallback: audioRaw.nativeFallback === true,
    };
    if (!audio.sourcePath && !audio.metadata.sourcePath) {
      issues.push("project has an audio reference but no path");
    }
  }

  const project: CavProject = {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    appVersion: typeof o.appVersion === "string" ? o.appVersion : "unknown",
    name: typeof o.name === "string" && o.name.trim() ? o.name : "Untitled Project",
    createdAt: typeof o.createdAt === "string" ? o.createdAt : new Date().toISOString(),
    modifiedAt: typeof o.modifiedAt === "string" ? o.modifiedAt : new Date().toISOString(),
    audio,
    visualizer: {
      presetId: typeof vis.presetId === "string" ? vis.presetId : "classic-spectrum-bars",
      settings,
      favoriteIds: Array.isArray(vis.favoriteIds)
        ? vis.favoriteIds.filter((f): f is string => typeof f === "string")
        : [],
    },
    composition,
    lyrics: sanitizeLyrics(o.lyrics, issues),
    timeline: sanitizeTimeline(o.timeline),
    customPresets: Array.isArray(o.customPresets)
      ? o.customPresets.filter((p): p is SavedPreset => typeof p === "object" && p !== null)
      : [],
  };
  return { project, issues };
}

export function parseProjectJson(text: string): ValidationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { project: null, issues: ["file is not valid JSON"] };
  }
  return validateProject(raw);
}

export function serializeProject(project: CavProject): string {
  return JSON.stringify(project, null, 2);
}

/** Rehydrate a validated project into store-ready pieces. */
export function toBundle(project: CavProject): ProjectBundle {
  return {
    audio: project.audio
      ? ({
          metadata: project.audio.metadata,
          cacheWavPath: null,
          nativeFallback: project.audio.nativeFallback,
          coverPath: null,
          peaks: project.audio.peaks,
          decodeWarnings: 0,
        } as ImportedAudio)
      : null,
    visualizerId: project.visualizer.presetId,
    settings: mergeSettings(project.visualizer.settings as Partial<VisualizerSettings>),
    composition: sanitizeComposition(project.composition),
    lyrics: project.lyrics,
    timeline: project.timeline,
    customPresets: project.customPresets,
    favoritePresetIds: project.visualizer.favoriteIds,
    colorThemes: [],
  };
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  fftSize: 2048,
  smoothing: 0.75,
  sensitivity: 1,
  autoQuality: true,
  renderScale: 1,
  autosaveIntervalSeconds: 30,
  theme: "dark",
};

export function sanitizeAppSettings(raw: unknown): AppSettings {
  const base = { ...DEFAULT_APP_SETTINGS };
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const fftOptions = [512, 1024, 2048, 4096, 8192];
  return {
    fftSize: (fftOptions.includes(o.fftSize as number) ? o.fftSize : base.fftSize) as AppSettings["fftSize"],
    smoothing: typeof o.smoothing === "number" ? Math.min(0.95, Math.max(0, o.smoothing)) : base.smoothing,
    sensitivity: typeof o.sensitivity === "number" ? Math.min(3, Math.max(0.1, o.sensitivity)) : base.sensitivity,
    autoQuality: typeof o.autoQuality === "boolean" ? o.autoQuality : base.autoQuality,
    renderScale: typeof o.renderScale === "number" ? Math.min(2, Math.max(0.5, o.renderScale)) : base.renderScale,
    autosaveIntervalSeconds: typeof o.autosaveIntervalSeconds === "number" ? Math.max(10, o.autosaveIntervalSeconds) : base.autosaveIntervalSeconds,
    theme: o.theme === "dark-contrast" ? "dark-contrast" : "dark",
  };
}
