// Settings sanitization and analysis engine tests.

import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  mergeSettings,
  sanitizeSettings,
} from "../src/visualizers/engine/settings";
import {
  BeatDetector,
  BAND_COUNT,
  SpectrumSmoother,
  binToFreq,
  computeBandEnergies,
  computeBands,
  idleFrame,
} from "../src/audio/analysis";

describe("settings", () => {
  it("mergeSettings produces a complete settings object", () => {
    const s = mergeSettings({ glow: 0.9 });
    expect(s.glow).toBe(0.9);
    expect(s.background.type).toBe(DEFAULT_SETTINGS.background.type);
    expect(s.overlay.watermarkText).toBe("ChankArts");
  });

  it("sanitizeSettings repairs invalid data and reports issues", () => {
    const { settings, issues } = sanitizeSettings({
      glow: "bright",
      colorMode: "neon",
      barCount: 48,
      background: { type: "solid", color: "#123456" },
    });
    expect(settings.glow).toBe(DEFAULT_SETTINGS.glow);
    expect(settings.colorMode).toBe("neon");
    expect(settings.barCount).toBe(48);
    expect(settings.background.type).toBe("solid");
    expect(issues.length).toBeGreaterThan(0);
  });

  it("sanitizeSettings rejects invalid color modes", () => {
    const { settings, issues } = sanitizeSettings({ colorMode: "plasma" });
    expect(settings.colorMode).toBe(DEFAULT_SETTINGS.colorMode);
    expect(issues.some((i) => i.includes("colorMode"))).toBe(true);
  });

  it("sanitizeSettings handles non-object input", () => {
    const { issues } = sanitizeSettings(null);
    expect(issues.length).toBeGreaterThan(0);
  });
});

describe("analysis", () => {
  it("binToFreq maps bins to Hz", () => {
    expect(binToFreq(100, 44100, 2048)).toBeCloseTo((100 * 44100) / 2048);
  });

  it("computeBands spreads spectrum into log-spaced bands", () => {
    const spectrum = new Float32Array(1024);
    // energy only in the low region
    for (let i = 0; i < 20; i++) spectrum[i] = 1;
    const bands = computeBands(spectrum, 44100, 2048);
    expect(bands.length).toBe(BAND_COUNT);
    expect(bands[0]).toBeGreaterThan(0.2);
    expect(bands[BAND_COUNT - 1]).toBeLessThan(0.05);
  });

  it("computeBandEnergies extracts bass/mid/treble and RMS", () => {
    const spectrum = new Float32Array(1024);
    spectrum[2] = 1; // bass bin
    spectrum[60] = 0.5; // mid bin
    const waveform = new Float32Array(2048).fill(0.5);
    const e = computeBandEnergies(spectrum, waveform, 44100, 2048);
    expect(e.bass).toBeGreaterThan(e.mid);
    expect(e.rms).toBeCloseTo(0.5, 2);
    expect(e.peak).toBeCloseTo(0.5, 2);
  });

  it("SpectrumSmoother reduces jitter and converges", () => {
    const smoother = new SpectrumSmoother();
    const a = new Float32Array(8).fill(0);
    const b = new Float32Array(8).fill(1);
    let out = smoother.update(a, 0.5);
    expect(out[0]).toBe(0);
    out = smoother.update(b, 0.5);
    expect(out[0]).toBeCloseTo(0.5);
    out = smoother.update(b, 0.5);
    expect(out[0]).toBeCloseTo(0.75);
    smoother.reset();
    out = smoother.update(b, 0.5);
    expect(out[0]).toBe(1);
  });

  it("BeatDetector finds a regular pulse train", () => {
    const detector = new BeatDetector(48, 1.2, 0.15);
    const spectrum = new Float32Array(128);
    const beats: number[] = [];
    // 120 BPM: an energy spike every 0.5s
    for (let step = 0; step < 600; step++) {
      const t = step * 0.01;
      const phase = t % 0.5;
      const spike = phase < 0.02 ? 1 : 0.02;
      for (let i = 0; i < spectrum.length; i++) {
        spectrum[i] = spike * (1 - i / 200);
      }
      const info = detector.push(spectrum, t);
      if (info.isBeat) beats.push(t);
    }
    expect(beats.length).toBeGreaterThan(10);
    // beats should land close to multiples of 0.5s
    for (const t of beats.slice(4)) {
      const nearest = Math.round(t / 0.5) * 0.5;
      expect(Math.abs(t - nearest)).toBeLessThan(0.06);
    }
  });

  it("idleFrame is zeroed and shaped correctly", () => {
    const f = idleFrame(48000, 1024);
    expect(f.spectrum.length).toBe(512);
    expect(f.bands.length).toBe(BAND_COUNT);
    expect(f.rms).toBe(0);
    expect(f.beat.isBeat).toBe(false);
  });
});
