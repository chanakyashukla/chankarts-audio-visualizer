// Audio analysis: pure, framework-independent functions and detectors.
// The visualizer engine consumes AnalysisFrame; nothing here touches the DOM.

import type { AnalysisFrame, BeatInfo, StereoInfo } from "../types";

export const BAND_COUNT = 64;

/** Convert a spectrum bin index to a frequency in Hz. */
export function binToFreq(bin: number, sampleRate: number, fftSize: number): number {
  return (bin * sampleRate) / fftSize;
}

/**
 * Map a linear FFT magnitude spectrum onto BAND_COUNT log-spaced bands
 * (20 Hz .. 16 kHz or Nyquist). Fractional bin edges avoid band gaps.
 */
export function computeBands(
  spectrum: Float32Array,
  sampleRate: number,
  fftSize: number,
  out?: Float32Array,
): Float32Array {
  const bands = out && out.length === BAND_COUNT ? out : new Float32Array(BAND_COUNT);
  const nyquist = sampleRate / 2;
  const fMin = 20;
  const fMax = Math.min(16000, nyquist);
  const binHz = sampleRate / fftSize;
  const logMin = Math.log(fMin);
  const logMax = Math.log(Math.max(fMax, fMin + 1));
  for (let b = 0; b < BAND_COUNT; b++) {
    const f0 = Math.exp(logMin + ((logMax - logMin) * b) / BAND_COUNT);
    const f1 = Math.exp(logMin + ((logMax - logMin) * (b + 1)) / BAND_COUNT);
    const i0 = f0 / binHz;
    const i1 = Math.max(f1 / binHz, i0 + 1);
    let sum = 0;
    let weight = 0;
    const start = Math.max(0, Math.floor(i0));
    const end = Math.min(spectrum.length - 1, Math.ceil(i1));
    for (let i = start; i <= end; i++) {
      const overlap = Math.min(i + 1, i1) - Math.max(i, i0);
      const w = Math.max(0, overlap);
      sum += spectrum[i] * w;
      weight += w;
    }
    bands[b] = weight > 0 ? sum / weight : 0;
  }
  return bands;
}

export interface BandEnergies {
  bass: number;
  mid: number;
  treble: number;
  rms: number;
  energy: number;
  peak: number;
}

/** Average magnitude inside a frequency range (Hz). */
function rangeEnergy(
  spectrum: Float32Array,
  sampleRate: number,
  fftSize: number,
  f0: number,
  f1: number,
): number {
  const binHz = sampleRate / fftSize;
  const i0 = Math.max(0, Math.floor(f0 / binHz));
  const i1 = Math.min(spectrum.length - 1, Math.ceil(f1 / binHz));
  if (i1 <= i0) return 0;
  let sum = 0;
  for (let i = i0; i <= i1; i++) sum += spectrum[i];
  return sum / (i1 - i0 + 1);
}

/** Derive bass/mid/treble/RMS/energy/peak from spectrum + waveform. */
export function computeBandEnergies(
  spectrum: Float32Array,
  waveform: Float32Array,
  sampleRate: number,
  fftSize: number,
): BandEnergies {
  const bass = rangeEnergy(spectrum, sampleRate, fftSize, 20, 250);
  const mid = rangeEnergy(spectrum, sampleRate, fftSize, 250, 2000);
  const treble = rangeEnergy(spectrum, sampleRate, fftSize, 2000, 16000);
  let sq = 0;
  let peak = 0;
  for (let i = 0; i < waveform.length; i++) {
    const v = waveform[i];
    sq += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  const rms = waveform.length > 0 ? Math.sqrt(sq / waveform.length) : 0;
  return {
    bass,
    mid,
    treble,
    rms,
    energy: Math.min(1, rms * 2.2),
    peak,
  };
}

/**
 * Beat detection via spectral flux with an adaptive threshold, refractory
 * period and BPM estimation from recent inter-beat intervals.
 */
export class BeatDetector {
  private fluxHistory: number[] = [];
  private prevSpectrum: Float32Array | null = null;
  private lastBeatTime = -10;
  private intervals: number[] = [];
  private pulse = 0;
  private strength = 0;
  private bpm = 0;

  constructor(
    private historySize = 48,
    private sensitivity = 1.35,
    private refractory = 0.22,
  ) {}

  push(spectrum: Float32Array, time: number): BeatInfo {
    let flux = 0;
    if (this.prevSpectrum && this.prevSpectrum.length === spectrum.length) {
      for (let i = 0; i < spectrum.length; i++) {
        const d = spectrum[i] - this.prevSpectrum[i];
        if (d > 0) flux += d;
      }
    }
    this.prevSpectrum = Float32Array.from(spectrum);

    this.fluxHistory.push(flux);
    if (this.fluxHistory.length > this.historySize) this.fluxHistory.shift();

    const mean = this.fluxHistory.reduce((a, b) => a + b, 0) / this.fluxHistory.length;
    const variance =
      this.fluxHistory.reduce((a, b) => a + (b - mean) * (b - mean), 0) / this.fluxHistory.length;
    const std = Math.sqrt(variance);
    const threshold = mean + this.sensitivity * std;

    let isBeat = false;
    const dt = time - this.lastBeatTime;
    if (
      this.fluxHistory.length > this.historySize / 2 &&
      flux > threshold &&
      flux > mean * 1.2 &&
      dt > this.refractory
    ) {
      isBeat = true;
      this.lastBeatTime = time;
      this.strength = Math.min(1, (flux - threshold) / (std * 3 + 1e-6));
      if (dt > 0.25 && dt < 2.5) {
        this.intervals.push(dt);
        if (this.intervals.length > 24) this.intervals.shift();
        const sorted = [...this.intervals].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        const instantBpm = 60 / median;
        this.bpm = this.bpm === 0 ? instantBpm : this.bpm * 0.85 + instantBpm * 0.15;
      }
    }

    const sinceBeat = time - this.lastBeatTime;
    this.pulse = Math.max(0, 1 - sinceBeat / 0.38);
    if (isBeat) this.pulse = 1;

    return {
      pulse: this.pulse,
      strength: this.strength,
      bpm: this.bpm,
      isBeat,
    };
  }

  reset(): void {
    this.fluxHistory = [];
    this.prevSpectrum = null;
    this.lastBeatTime = -10;
    this.intervals = [];
    this.pulse = 0;
    this.strength = 0;
    this.bpm = 0;
  }
}

/** Per-bin exponential smoothing to remove visual jitter. */
export class SpectrumSmoother {
  private prev: Float32Array | null = null;

  update(spectrum: Float32Array, factor: number): Float32Array {
    if (!this.prev || this.prev.length !== spectrum.length) {
      this.prev = Float32Array.from(spectrum);
      return this.prev;
    }
    const a = Math.min(0.95, Math.max(0, factor));
    for (let i = 0; i < spectrum.length; i++) {
      this.prev[i] = this.prev[i] * a + spectrum[i] * (1 - a);
    }
    return this.prev;
  }

  reset(): void {
    this.prev = null;
  }
}

/** Build a silent/idle analysis frame (used before audio is loaded). */
export function idleFrame(sampleRate = 44100, fftSize = 2048): AnalysisFrame {
  const bins = fftSize / 2;
  const stereo: StereoInfo = { left: 0, right: 0, width: 0 };
  const beat: BeatInfo = { pulse: 0, strength: 0, bpm: 0, isBeat: false };
  return {
    spectrum: new Float32Array(bins),
    bands: new Float32Array(BAND_COUNT),
    waveform: new Float32Array(bins),
    waveformL: new Float32Array(bins),
    waveformR: new Float32Array(bins),
    bass: 0,
    mid: 0,
    treble: 0,
    rms: 0,
    energy: 0,
    peak: 0,
    stereo,
    beat,
    sampleRate,
    fftSize,
    time: 0,
  };
}
