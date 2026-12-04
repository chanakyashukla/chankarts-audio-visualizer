// Project serialization tests: round trip, repair behaviour, versions.

import { describe, expect, it } from "vitest";
import {
  buildProject,
  defaultTimeline,
  parseProjectJson,
  sanitizeAppSettings,
  serializeProject,
  toBundle,
  DEFAULT_APP_SETTINGS,
} from "../src/projects/serialization";
import { mergeSettings } from "../src/visualizers/engine/settings";
import { DEFAULT_COMPOSITION } from "../src/artwork/defaults";
import { DEFAULT_LYRICS_STATE } from "../src/lyrics/defaults";
import type { ImportedAudio } from "../src/types";

function sampleAudio(): ImportedAudio {
  return {
    metadata: {
      title: "Test Song",
      artist: "Tester",
      album: "Album",
      albumArtist: null,
      genre: null,
      year: null,
      trackNumber: null,
      composer: null,
      durationSeconds: 123.5,
      sampleRate: 44100,
      channels: 2,
      bitsPerSample: 16,
      codec: "MP3",
      bitRate: 320000,
      fileName: "test.mp3",
      fileSizeBytes: 1024,
      sourcePath: "/tmp/test.mp3",
    },
    cacheWavPath: null,
    nativeFallback: false,
    coverPath: null,
    peaks: [0, 0.5, -0.5, 0.25],
    decodeWarnings: 0,
  };
}

function sampleBundle() {
  return {
    audio: sampleAudio(),
    visualizerId: "vinyl-record",
    settings: mergeSettings({ glow: 0.77 }),
    composition: {
      ...DEFAULT_COMPOSITION,
      aspect: "square" as const,
      artwork: {
        ...DEFAULT_COMPOSITION.artwork,
        enabled: true,
        style: "circular-vinyl" as const,
        imagePath: "/art/HighRes cover.png",
      },
      logo: {
        ...DEFAULT_COMPOSITION.logo,
        enabled: true,
        imagePath: "/brand/my-logo.png",
        corner: "top-right" as const,
        size: 96,
        opacity: 0.6,
      },
      text: {
        title: { ...DEFAULT_COMPOSITION.text.title, enabled: true, text: "Test Song" },
        artist: { ...DEFAULT_COMPOSITION.text.artist, enabled: true, text: "Tester" },
      },
    },
    lyrics: {
      ...DEFAULT_LYRICS_STATE,
      lines: [
        {
          id: "line-1",
          start: 3,
          end: 6,
          text: "hello world",
          words: [
            { text: "hello", start: 3, end: 4.5 },
            { text: "world", start: 4.5, end: 6 },
          ],
        },
      ],
    },
    timeline: defaultTimeline(),
    customPresets: [],
    favoritePresetIds: ["vinyl-record"],
    colorThemes: [],
  };
}

describe("project round trip", () => {
  it("serializes and re-validates without loss", () => {
    const project = buildProject(sampleBundle(), {
      name: "My Song",
      createdAt: "2026-01-01T00:00:00.000Z",
      appVersion: "0.1.0",
      sourcePath: "/tmp/test.mp3",
      relativePath: "My Song.assets/test.mp3",
      collected: true,
    });
    const text = serializeProject(project);
    const { project: restored, issues } = parseProjectJson(text);
    expect(restored).not.toBeNull();
    expect(issues.length).toBe(0);
    expect(restored?.name).toBe("My Song");
    expect(restored?.visualizer.presetId).toBe("vinyl-record");
    expect(restored?.visualizer.settings.glow).toBeCloseTo(0.77);
    expect(restored?.lyrics.lines[0].words.length).toBe(2);
    expect(restored?.audio?.relativePath).toBe("My Song.assets/test.mp3");
    expect(restored?.audio?.collected).toBe(true);
    expect(restored?.audio?.metadata.durationSeconds).toBeCloseTo(123.5);
    expect(restored?.composition.aspect).toBe("square");
    expect(restored?.composition.artwork.style).toBe("circular-vinyl");
    // Artwork + Branding image paths must survive save/reopen.
    expect(restored?.composition.artwork.imagePath).toBe("/art/HighRes cover.png");
    expect(restored?.composition.logo.imagePath).toBe("/brand/my-logo.png");
    expect(restored?.composition.logo.enabled).toBe(true);
    expect(restored?.composition.logo.corner).toBe("top-right");
    expect(restored?.composition.logo.size).toBe(96);
    expect(restored?.composition.logo.opacity).toBeCloseTo(0.6);
    expect(restored?.composition.text.title.text).toBe("Test Song");
    expect(restored?.composition.text.artist.text).toBe("Tester");
    expect(restored?.composition.text.title.enabled).toBe(true);
  });

  it("toBundle rehydrates store state", () => {
    const project = buildProject(sampleBundle(), {
      name: "X",
      createdAt: "2026-01-01T00:00:00.000Z",
      appVersion: "0.1.0",
      sourcePath: "/tmp/test.mp3",
      relativePath: null,
      collected: false,
    });
    const bundle = toBundle(project);
    expect(bundle.visualizerId).toBe("vinyl-record");
    expect(bundle.audio?.metadata.title).toBe("Test Song");
    expect(bundle.lyrics.lines.length).toBe(1);
  });
});

describe("project validation", () => {
  it("rejects non-project files", () => {
    expect(parseProjectJson("{}").project).toBeNull();
    expect(parseProjectJson("not json").project).toBeNull();
    const wrongFormat = parseProjectJson(JSON.stringify({ format: "other", version: 1 }));
    expect(wrongFormat.project).toBeNull();
  });

  it("repairs damaged content with issues instead of failing", () => {
    const damaged = {
      format: "cavproj",
      version: 1,
      name: 123,
      visualizer: { presetId: "x", settings: { glow: "bad", barCount: 32 } },
      lyrics: { style: "unknown-style", lines: [{ start: "NaN", text: "ok" }, { text: "" }] },
      timeline: { zoom: -5 },
      audio: { sourcePath: "", metadata: {} },
    };
    const { project, issues } = parseProjectJson(JSON.stringify(damaged));
    expect(project).not.toBeNull();
    expect(project?.name).toBe("Untitled Project");
    expect(project?.visualizer.settings.glow).toBeCloseTo(0.55);
    expect(project?.visualizer.settings.barCount).toBe(32);
    expect(project?.lyrics.style).toBe("standard-centered");
    expect(project?.lyrics.lines.length).toBe(1);
    expect(project?.timeline.zoom).toBe(defaultTimeline().zoom);
    expect(issues.length).toBeGreaterThan(2);
  });

  it("warns on newer project versions but still loads", () => {
    const text = JSON.stringify({
      format: "cavproj",
      version: 99,
      name: "future",
      visualizer: { presetId: "classic-spectrum-bars", settings: {} },
    });
    const { project, issues } = parseProjectJson(text);
    expect(project).not.toBeNull();
    expect(project?.name).toBe("future");
    expect(issues.some((i) => i.includes("newer"))).toBe(true);
  });
});

describe("app settings", () => {
  it("sanitizes app settings with clamping", () => {
    const s = sanitizeAppSettings({
      fftSize: 12345,
      smoothing: 5,
      sensitivity: -3,
      renderScale: 10,
      autosaveIntervalSeconds: 1,
    });
    expect(s.fftSize).toBe(DEFAULT_APP_SETTINGS.fftSize);
    expect(s.smoothing).toBeLessThanOrEqual(0.95);
    expect(s.sensitivity).toBeGreaterThanOrEqual(0.1);
    expect(s.renderScale).toBeLessThanOrEqual(2);
    expect(s.autosaveIntervalSeconds).toBeGreaterThanOrEqual(10);
  });
});
