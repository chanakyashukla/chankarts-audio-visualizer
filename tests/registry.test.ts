// Registry and visualizer implementation tests: completeness, validity and
// genuine behavioural distinctness of all 30 presets.

import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  allVisualizers,
  browseVisualizers,
  defaultVisualizer,
  registryStats,
  searchVisualizers,
  supportsAspect,
  visualizerAspects,
  visualizerById,
  visualizerTier,
} from "../src/visualizers/registry";
import { CONTROL_LIBRARY, mergeSettings, controlsFor } from "../src/visualizers/engine/settings";
import { createFakeFrame } from "../src/visualizers/engine/fakeFrame";
import { createStubContext } from "./helpers/stubContext";
import type { RenderEnv } from "../src/types";

function makeEnv(time: number): RenderEnv {
  return {
    width: 640,
    height: 360,
    time,
    dt: 1 / 60,
    beat: Math.max(0, 1 - (time % 1)),
    quality: "high",
    media: { background: null, logo: null, artwork: null },
  };
}

describe("visualizer registry", () => {
  it("contains at least 50 visualizers with unique ids", () => {
    const all = allVisualizers();
    expect(all.length).toBeGreaterThanOrEqual(50);
    const ids = new Set(all.map((v) => v.id));
    expect(ids.size).toBe(all.length);
  });

  it("classifies exactly 10 premium and the rest standard", () => {
    const stats = registryStats();
    expect(stats.total).toBe(allVisualizers().length);
    expect(stats.premium).toBe(10);
    expect(stats.standard).toBe(stats.total - stats.premium);
    for (const v of allVisualizers()) {
      expect(visualizerTier(v) === "premium" || visualizerTier(v) === "standard").toBe(true);
    }
  });

  it("covers every category with at least 6 presets", () => {
    const stats = registryStats();
    for (const category of CATEGORIES) {
      expect(stats.byCategory[category], category).toBeGreaterThanOrEqual(6);
    }
  });

  it("has at least 8 dedicated portrait and 8 dedicated square designs", () => {
    const all = allVisualizers();
    const portraitOnly = all.filter(
      (v) => visualizerAspects(v).length === 1 && visualizerAspects(v)[0] === "portrait",
    );
    const squareOnly = all.filter(
      (v) => visualizerAspects(v).length === 1 && visualizerAspects(v)[0] === "square",
    );
    expect(portraitOnly.length).toBeGreaterThanOrEqual(8);
    expect(squareOnly.length).toBeGreaterThanOrEqual(8);
  });

  it("aspect filtering works", () => {
    const all = allVisualizers();
    const forPortrait = browseVisualizers({ aspect: "portrait" });
    const forSquare = browseVisualizers({ aspect: "square" });
    expect(forPortrait.length).toBeGreaterThan(all.length / 2);
    expect(forSquare.length).toBeGreaterThan(all.length / 2);
    for (const v of all) {
      expect(supportsAspect(v, "all")).toBe(true);
    }
    const vis = visualizerById("portrait-frequency-waterfall");
    expect(vis).toBeTruthy();
    expect(supportsAspect(vis!, "landscape")).toBe(false);
  });

  it("search finds visualizers by name, description and category", () => {
    expect(searchVisualizers("spectrum").length).toBeGreaterThan(5);
    expect(searchVisualizers("vinyl").length).toBe(1);
    expect(searchVisualizers("particle").length).toBeGreaterThanOrEqual(3);
    expect(searchVisualizers("")).toBe(allVisualizers());
  });

  it("every control reference resolves in the control library", () => {
    for (const vis of allVisualizers()) {
      expect(vis.controls.length).toBeGreaterThan(3);
      for (const control of vis.controls) {
        const key = String(control.key);
        expect(CONTROL_LIBRARY[key], `${vis.id} -> ${key}`).toBeDefined();
        if (control.kind === "select") {
          expect(control.options?.length ?? 0).toBeGreaterThan(1);
        }
      }
    }
  });

  it("default settings merge into complete settings", () => {
    for (const vis of allVisualizers()) {
      const settings = mergeSettings(vis.defaultSettings);
      expect(settings.background).toBeDefined();
      expect(settings.overlay).toBeDefined();
      expect(Number.isFinite(settings.glow)).toBe(true);
    }
  });

  it("has a valid default visualizer", () => {
    const vis = defaultVisualizer();
    expect(vis).toBeTruthy();
    expect(visualizerById(vis.id)).toBe(vis);
  });

  it("controlsFor returns ordered specs and ignores unknown keys", () => {
    const specs = controlsFor(["glow", "not-a-key", "barCount"]);
    expect(specs.map((s) => s.key)).toEqual(["glow", "barCount"]);
  });
});

describe("visualizer rendering", () => {
  it("all presets draw substantial, distinct output on a stub context", () => {
    const signatures: string[] = [];
    for (const vis of allVisualizers()) {
      const ctx = createStubContext();
      const settings = mergeSettings(vis.defaultSettings);
      const state = vis.createState ? vis.createState() : {};
      // render several frames so stateful presets (particles, rings) draw
      for (const t of [0, 0.5, 1.2, 2.7]) {
        vis.render(ctx, createFakeFrame(t), settings, makeEnv(t), state);
      }
      const drawOps =
        (ctx.counts.fill ?? 0) +
        (ctx.counts.stroke ?? 0) +
        (ctx.counts.fillRect ?? 0) +
        (ctx.counts.fillText ?? 0) +
        (ctx.counts.drawImage ?? 0) +
        (ctx.counts.lineTo ?? 0) +
        (ctx.counts.arc ?? 0);
      expect(drawOps, `${vis.id} should draw`).toBeGreaterThan(20);
      signatures.push(JSON.stringify(ctx.counts));
    }
    // genuine distinctness: behavioural fingerprints must not collapse
    const unique = new Set(signatures);
    expect(unique.size).toBeGreaterThanOrEqual(25);
  });

  it("renders are deterministic for stateless time-driven presets", () => {
    for (const vis of allVisualizers()) {
      const run = () => {
        const ctx = createStubContext();
        const settings = mergeSettings(vis.defaultSettings);
        const state = vis.createState ? vis.createState() : {};
        vis.render(ctx, createFakeFrame(1.5), settings, makeEnv(1.5), state);
        return JSON.stringify(ctx.counts);
      };
      expect(run(), `${vis.id} should be deterministic`).toBe(run());
    }
  });
});
