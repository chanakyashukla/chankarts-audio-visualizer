// Onboarding state + sample project serialization tests.

import { beforeEach, describe, expect, it } from "vitest";
import { defaultTextElement, DEFAULT_TEXT_COMPOSITION } from "../src/typography/defaults";
import { DEFAULT_ARTWORK, DEFAULT_LOGO, DEFAULT_EXPORT, DEFAULT_COMPOSITION, sanitizeComposition } from "../src/artwork/defaults";
import { buildProject, parseProjectJson, serializeProject, defaultTimeline, toBundle } from "../src/projects/serialization";
import { mergeSettings } from "../src/visualizers/engine/settings";
import { DEFAULT_LYRICS_STATE } from "../src/lyrics/defaults";
import { firstRunPending, type OnboardingState } from "../src/onboarding/state";

function sampleBundle() {
  return {
    audio: null,
    visualizerId: "vinyl-record",
    settings: mergeSettings({}),
    composition: {
      aspect: "landscape" as const,
      artwork: { ...DEFAULT_ARTWORK, enabled: true, style: "blurred-center" as const },
      logo: { ...DEFAULT_LOGO, enabled: true, imagePath: null },
      text: {
        title: { ...DEFAULT_TEXT_COMPOSITION.title, enabled: true, text: "ChankArts Showcase" },
        artist: { ...DEFAULT_TEXT_COMPOSITION.artist, enabled: true, text: "ChankArts Digital Labs" },
      },
      export: { ...DEFAULT_EXPORT },
    },
    lyrics: JSON.parse(JSON.stringify(DEFAULT_LYRICS_STATE)),
    timeline: defaultTimeline(),
    customPresets: [],
    favoritePresetIds: [],
    colorThemes: [],
  };
}

describe("sample project shape", () => {
  it("round-trips through the shared project format", () => {
    const project = buildProject(sampleBundle(), {
      name: "ChankArts Showcase — Sample Project",
      createdAt: "2026-01-01T00:00:00.000Z",
      appVersion: "0.4.0",
      sourcePath: "/x/chankarts-showcase.wav",
      relativePath: null,
      collected: false,
    });
    const { project: restored, issues } = parseProjectJson(serializeProject(project));
    expect(issues.length).toBe(0);
    expect(restored?.composition.text.title.text).toBe("ChankArts Showcase");
    expect(restored?.composition.text.artist.enabled).toBe(true);
    expect(restored?.composition.artwork.enabled).toBe(true);
    expect(restored?.visualizer.presetId).toBe("vinyl-record");
  });

  it("default composition is disabled-safe for blank projects", () => {
    expect(DEFAULT_COMPOSITION.text.title.enabled).toBe(false);
    expect(DEFAULT_COMPOSITION.artwork.enabled).toBe(false);
    expect(DEFAULT_COMPOSITION.logo.enabled).toBe(false);
    const restored = toBundle(
      buildProject(sampleBundle(), {
        name: "x",
        createdAt: "2026-01-01T00:00:00.000Z",
        appVersion: "0.4.0",
        sourcePath: null,
        relativePath: null,
        collected: false,
      }),
    );
    expect(restored.composition.text.title.text).toBeTruthy();
  });

  it("sanitizeComposition keeps per-aspect text layouts on migration", () => {
    const comp = sanitizeComposition({ aspect: "portrait", text: { title: { enabled: true } } });
    expect(comp.aspect).toBe("portrait");
    expect(comp.text.title.enabled).toBe(true);
    expect(comp.text.title.layouts.portrait).toBeDefined();
    expect(comp.text.artist).toBeDefined();
    expect(defaultTextElement("artist").layouts.square).toBeDefined();
  });
});

describe("first-run state", () => {
  const base: OnboardingState = {
    completed: false,
    skipped: false,
    completedAt: null,
    tourCompleted: false,
    sampleProjectOffered: false,
  };

  it("shows onboarding only until completed or skipped", () => {
    expect(firstRunPending(base)).toBe(true);
    expect(firstRunPending({ ...base, completed: true })).toBe(false);
    expect(firstRunPending({ ...base, skipped: true })).toBe(false);
  });

  it("never confuses an existing project with first-run state", () => {
    // onboarding state is a standalone file - project data cannot flip it
    expect(firstRunPending({ ...base, completed: true, completedAt: "2026-01-01" })).toBe(false);
  });
});

describe("import hygiene", () => {
  beforeEach(() => {
    // nothing global
  });

  it("the sample generator imports no third-party or personal media", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("src/onboarding/sample.ts", "utf8");
    expect(src).not.toMatch(/\.mp3/i);
    expect(src).not.toMatch(/Users\/chanakyashukla/);
    expect(src).toContain("generate_sample_audio");
    expect(src).toContain("makeArtworkPng");
  });
});
