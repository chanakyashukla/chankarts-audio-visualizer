// Live engine DSP tests: gain, envelopes, noise gate and interpolation on
// deterministic synthetic payloads (the Rust DSP itself is tested with
// synthetic sine/sweep/impulse signals in cargo test).

import { describe, expect, it, beforeEach } from "vitest";
import { LiveEngine } from "../src/live/engine";
import { DEFAULT_LIVE_DSP, type LiveAnalysisPayload } from "../src/live/types";

function payload(patch: Partial<LiveAnalysisPayload> = {}): LiveAnalysisPayload {
  return {
    bands: new Array(64).fill(0.3),
    spectrum: new Array(128).fill(0.4),
    bass: 0.5,
    mid: 0.4,
    treble: 0.3,
    rms: 0.2,
    peak: 0.5,
    energy: 0.4,
    centroid: 1200,
    flux: 0.3,
    beat: { pulse: 0.5, strength: 0.5, bpm: 120, isBeat: false },
    waveform: new Array(256).fill(0.1),
    left: 0.2,
    right: 0.22,
    width: 0.05,
    clip: false,
    noiseFloor: 0.01,
    signalDetected: true,
    timeMs: 0,
    ...patch,
  };
}

describe("live engine", () => {
  let engine: LiveEngine;
  beforeEach(() => {
    engine = new LiveEngine();
  });

  it("returns a zeroed frame before any signal", () => {
    const frame = engine.captureFrame();
    expect(frame.rms).toBe(0);
    expect(frame.bass).toBe(0);
    expect(frame.beat.isBeat).toBe(false);
  });

  it("gain and sensitivity scale the response", () => {
    engine.setDsp({ gain: 1, sensitivity: 1, noiseGate: 0, attack: 1, release: 1 });
    engine.ingestForTests(payload({ bass: 0.4 }));
    const base = engine.captureFrame().bass;

    const engine2 = new LiveEngine();
    engine2.setDsp({ gain: 2, sensitivity: 1, noiseGate: 0, attack: 1, release: 1 });
    engine2.ingestForTests(payload({ bass: 0.4 }));
    const boosted = engine2.captureFrame().bass;

    expect(boosted).toBeGreaterThan(base * 1.5);
  });

  it("the noise gate silences signals below threshold", () => {
    engine.setDsp({ noiseGate: 1, noiseThreshold: 0.05, attack: 1, release: 1, gain: 1 });
    engine.ingestForTests(payload({ rms: 0.01, bass: 0.5, mid: 0.5, treble: 0.5 }));
    const frame = engine.captureFrame();
    expect(frame.bass).toBeLessThan(0.2);
  });

  it("envelopes attack quickly and release gradually", () => {
    engine.setDsp({ attack: 0.9, release: 0.05, noiseGate: 0, gain: 1 });
    engine.ingestForTests(payload({ bass: 1 }));
    const first = engine.captureFrame().bass;
    engine.ingestForTests(payload({ bass: 0 }));
    const released = engine.captureFrame().bass;
    expect(first).toBeGreaterThan(0.5);
    expect(released).toBeLessThan(first);
    expect(released).toBeGreaterThan(0);
  });

  it("per-band response controls shape the output independently", () => {
    engine.setDsp({ bassResponse: 2, midResponse: 0, trebleResponse: 0, noiseGate: 0, attack: 1, release: 1, gain: 1 });
    engine.ingestForTests(payload({ bass: 0.5, mid: 0.5, treble: 0.5 }));
    const frame = engine.captureFrame();
    expect(frame.bass).toBeGreaterThan(frame.mid);
    expect(frame.treble).toBeLessThan(0.05);
  });

  it("clip state is carried through to the payload", () => {
    engine.ingestForTests(payload({ clip: true }));
    expect(engine.latestPayload()?.clip).toBe(true);
  });

  it("defaults suit live music (sane ranges)", () => {
    expect(DEFAULT_LIVE_DSP.sensitivity).toBeGreaterThan(0);
    expect(DEFAULT_LIVE_DSP.attack).toBeLessThan(1);
    expect(DEFAULT_LIVE_DSP.release).toBeGreaterThanOrEqual(DEFAULT_LIVE_DSP.attack);
    expect(DEFAULT_LIVE_DSP.reducedFlash).toBe(false);
  });
});

describe("live scenes", () => {
  it("scene snapshot shape covers the composition", async () => {
    const { useLiveStore } = await import("../src/live/store");
    const scene = {
      id: "s1",
      name: "Opening",
      visualizerId: "classic-spectrum-bars",
      settings: (await import("../src/visualizers/engine/settings")).mergeSettings({ glow: 0.5 }),
      dsp: { ...DEFAULT_LIVE_DSP },
      aspect: "landscape" as const,
      artworkEnabled: true,
      logoEnabled: false,
      textEnabled: true,
    };
    useLiveStore.setState({ scenes: [scene] });
    expect(useLiveStore.getState().scenes.length).toBe(1);
    useLiveStore.getState().deleteScene("s1");
    expect(useLiveStore.getState().scenes.length).toBe(0);
  });
});
