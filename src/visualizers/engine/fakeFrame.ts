// Synthetic analysis frames for preset thumbnails and idle previews.
// Produces musically plausible, animated data so thumbnails show what a
// visualizer really looks like in action.

import type { AnalysisFrame, BeatInfo, StereoInfo } from "../../types";
import { BAND_COUNT } from "../../audio/analysis";
import { clamp } from "../../utils/color";

export interface FakeFrameOptions {
  fftSize?: number;
  sampleRate?: number;
  /** Beats per minute of the fake pulse. */
  bpm?: number;
  /** Overall loudness 0..1. */
  level?: number;
}

/**
 * Create a deterministic, animated fake analysis frame at time `t` seconds.
 * The same (t, options) always produce the same frame - thumbnails stay stable.
 */
export function createFakeFrame(t: number, options: FakeFrameOptions = {}): AnalysisFrame {
  const fftSize = options.fftSize ?? 2048;
  const sampleRate = options.sampleRate ?? 44100;
  const bpm = options.bpm ?? 120;
  const level = options.level ?? 1;
  const bins = fftSize / 2;

  const spectrum = new Float32Array(bins);
  const phase = ((t * bpm) / 60) % 1;
  const pulse = Math.pow(1 - phase, 2.4); // beat envelope at each beat
  const halfBeat = ((t * bpm) / 60 + 0.5) % 1;
  const pulse2 = Math.pow(1 - halfBeat, 3) * 0.5;

  for (let i = 0; i < bins; i++) {
    const x = i / bins;
    // Spectral tilt + moving formant bumps + harmonic comb.
    const tilt = Math.pow(1 - x, 1.15) * 0.72;
    const bump1 = Math.exp(-Math.pow((x - 0.06 - 0.02 * Math.sin(t * 0.9)) / 0.05, 2)) * 0.55;
    const bump2 = Math.exp(-Math.pow((x - 0.18 - 0.03 * Math.sin(t * 1.3 + 1)) / 0.09, 2)) * 0.4;
    const bump3 = Math.exp(-Math.pow((x - 0.42 - 0.04 * Math.sin(t * 0.6 + 2)) / 0.16, 2)) * 0.3;
    const comb = 0.08 * (1 + Math.sin(x * 60 - t * 4));
    const wobble = 0.05 * Math.sin(x * 21 + t * 2.2);
    const bassBoost = Math.exp(-Math.pow(x / 0.09, 2)) * pulse * 0.5;
    spectrum[i] = clamp(
      (tilt + bump1 + bump2 + bump3 + comb + wobble + bassBoost + pulse2 * 0.12) * level,
      0,
      1,
    );
  }

  const bands = new Float32Array(BAND_COUNT);
  for (let b = 0; b < BAND_COUNT; b++) {
    const idx = Math.floor(Math.pow(b / BAND_COUNT, 1.35) * bins);
    bands[b] = spectrum[Math.min(idx, bins - 1)];
  }

  const waveform = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const x = i / bins;
    waveform[i] =
      (Math.sin(x * Math.PI * 8 + t * 3) * 0.42 +
        Math.sin(x * Math.PI * 22 + t * 5.1) * 0.24 +
        Math.sin(x * Math.PI * 4 - t * 1.7) * 0.2) *
      level *
      (0.72 + 0.28 * pulse);
  }

  const bass = spectrum[Math.floor(bins * 0.04)];
  const mid = spectrum[Math.floor(bins * 0.25)];
  const treble = spectrum[Math.floor(bins * 0.7)];
  const rms = 0.32 * level * (0.8 + 0.4 * pulse);

  const stereo: StereoInfo = {
    left: rms * 1.02,
    right: rms * 0.96,
    width: 0.3 + 0.2 * Math.sin(t * 1.1),
  };
  const beat: BeatInfo = {
    pulse: pulse + pulse2,
    strength: 0.6 + 0.3 * pulse,
    bpm,
    isBeat: phase < 0.04,
  };

  return {
    spectrum,
    bands,
    waveform,
    waveformL: Float32Array.from(
      waveform,
      (v, i) => v * (1 + 0.12 * Math.sin(i * 0.05 + t * 2)),
    ),
    waveformR: Float32Array.from(
      waveform,
      (v, i) => v * (1 - 0.12 * Math.sin(i * 0.05 + t * 2)),
    ),
    bass,
    mid,
    treble,
    rms,
    energy: clamp(rms * 2, 0, 1),
    peak: clamp(rms * 2.6, 0, 1),
    stereo,
    beat,
    sampleRate,
    fftSize,
    time: t,
  };
}
