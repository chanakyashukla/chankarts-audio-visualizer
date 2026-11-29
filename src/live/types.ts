// Live Performance Mode - shared types (mirror the Rust analysis payload).

export interface LiveDeviceInfo {
  name: string;
  isDefault: boolean;
  maxInputChannels: number;
  sampleRates: number[];
}

export interface LiveBeat {
  pulse: number;
  strength: number;
  bpm: number;
  isBeat: boolean;
}

export interface LiveAnalysisPayload {
  bands: number[];
  spectrum: number[];
  bass: number;
  mid: number;
  treble: number;
  rms: number;
  peak: number;
  energy: number;
  centroid: number;
  flux: number;
  beat: LiveBeat;
  waveform: number[];
  left: number;
  right: number;
  width: number;
  clip: boolean;
  noiseFloor: number;
  signalDetected: boolean;
  timeMs: number;
}

export interface LiveCaptureConfig {
  device: string | null;
  channels: number;
  sampleRate: number | null;
}

export interface LiveControlState {
  running: boolean;
  blackout: boolean;
  freeze: boolean;
}

/** Live-specific DSP controls (applied in the frontend engine). */
export interface LiveDspSettings {
  sensitivity: number;
  gain: number;
  smoothing: number;
  attack: number;
  release: number;
  bassResponse: number;
  midResponse: number;
  trebleResponse: number;
  beatSensitivity: number;
  motionIntensity: number;
  colorIntensity: number;
  backgroundBrightness: number;
  noiseGate: number;
  noiseThreshold: number;
  reducedFlash: boolean;
}

export const DEFAULT_LIVE_DSP: LiveDspSettings = {
  sensitivity: 1,
  gain: 1,
  smoothing: 0.35,
  attack: 0.18,
  release: 0.42,
  bassResponse: 1,
  midResponse: 1,
  trebleResponse: 1,
  beatSensitivity: 1,
  motionIntensity: 1,
  colorIntensity: 1,
  backgroundBrightness: 1,
  noiseGate: 0.12,
  noiseThreshold: 0.01,
  reducedFlash: false,
};
