// Deterministic per-frame analysis for video export.
// Produces the same AnalysisFrame shape as the live preview by running the
// shared pure analyzers (bands, energies, beat detection) over decoded PCM.

import type { AnalysisFrame, StereoInfo } from "../types";
import {
  BAND_COUNT,
  BeatDetector,
  SpectrumSmoother,
  computeBandEnergies,
  computeBands,
} from "../audio/analysis";
import { spectrumFromSamples } from "./fft";
import type { PcmData } from "./wav";

export interface PrecomputeOptions {
  fps: number;
  fftSize: number;
  smoothing: number;
  sensitivity: number;
  /** Total duration to cover (seconds). */
  duration: number;
}

/**
 * Build one AnalysisFrame per video frame. Frames are indexed by
 * timestamp = index / fps, so export output is independent of any display.
 */
export function precomputeAnalysis(pcm: PcmData, opts: PrecomputeOptions): AnalysisFrame[] {
  const frameCount = Math.max(1, Math.ceil(opts.duration * opts.fps));
  const fftSize = opts.fftSize;
  const bins = fftSize >> 1;
  const left = pcm.channels[0] ?? new Float32Array(0);
  const right = pcm.channels[1] ?? pcm.channels[0] ?? new Float32Array(0);
  const sr = pcm.sampleRate;

  const frames: AnalysisFrame[] = [];
  const smoother = new SpectrumSmoother();
  const beatDetector = new BeatDetector();
  const spectrum = new Float32Array(bins);
  const bands = new Float32Array(BAND_COUNT);
  const waveform = new Float32Array(fftSize);
  const windowSamples = new Float32Array(fftSize);

  for (let i = 0; i < frameCount; i++) {
    const t = i / opts.fps;
    const center = Math.floor(t * sr);
    const start = center - (fftSize >> 1);

    for (let k = 0; k < fftSize; k++) {
      const idx = start + k;
      const s = idx >= 0 && idx < left.length ? left[idx] : 0;
      windowSamples[k] = s;
      waveform[k] = s;
    }

    spectrumFromSamples(windowSamples, fftSize, spectrum);
    const sens = opts.sensitivity;
    for (let k = 0; k < bins; k++) {
      const v = spectrum[k] * sens;
      spectrum[k] = v > 1 ? 1 : v;
    }
    computeBands(spectrum, sr, fftSize, bands);
    const energies = computeBandEnergies(spectrum, waveform, sr, fftSize);

    // stereo energies over the same window
    let l = 0;
    let r = 0;
    for (let k = 0; k < fftSize; k += 8) {
      const idx = start + k;
      const lv = idx >= 0 && idx < left.length ? left[idx] : 0;
      const rv = idx >= 0 && idx < right.length ? right[idx] : 0;
      l += lv * lv;
      r += rv * rv;
    }
    const sampleCount = Math.max(1, fftSize / 8);
    const leftRms = Math.sqrt(l / sampleCount);
    const rightRms = Math.sqrt(r / sampleCount);

    const smoothed = smoother.update(spectrum, opts.smoothing * 0.55);
    const beat = beatDetector.push(smoothed, t);

    const stereo: StereoInfo = {
      left: leftRms,
      right: rightRms,
      width: Math.min(1, Math.abs(leftRms - rightRms) * 2.5),
    };

    frames.push({
      spectrum: Float32Array.from(smoothed),
      bands: Float32Array.from(bands),
      waveform: Float32Array.from(waveform),
      waveformL: Float32Array.from(waveform),
      waveformR: Float32Array.from(waveform),
      bass: energies.bass,
      mid: energies.mid,
      treble: energies.treble,
      rms: energies.rms,
      energy: energies.energy,
      peak: energies.peak,
      stereo,
      beat,
      sampleRate: sr,
      fftSize,
      time: t,
    });
  }
  return frames;
}

/** Estimate memory footprint (bytes) of a precomputed frame array. */
export function estimateAnalysisBytes(frameCount: number, fftSize: number): number {
  return frameCount * (fftSize * 3 + BAND_COUNT) * 4;
}
