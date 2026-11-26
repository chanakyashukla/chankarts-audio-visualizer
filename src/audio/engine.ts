// AudioEngine: binds the HTMLAudioElement + Web Audio graph to the pure
// analysis module. Deliberately independent of any visualizer or UI code.

import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { AnalysisConfig, AnalysisFrame, ImportedAudio, StereoInfo } from "../types";
import {
  BeatDetector,
  BAND_COUNT,
  SpectrumSmoother,
  computeBandEnergies,
  computeBands,
  idleFrame,
} from "./analysis";

export interface PlayerState {
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  rate: number;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  trackTitle: string | null;
}

type StateListener = (state: PlayerState) => void;

const DEFAULT_CONFIG: AnalysisConfig = {
  fftSize: 2048,
  smoothing: 0.75,
  sensitivity: 1,
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private el: HTMLAudioElement | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;

  private freqBytes = new Uint8Array(0);
  private timeBytes = new Uint8Array(0);
  private timeBytesL = new Uint8Array(0);
  private timeBytesR = new Uint8Array(0);
  private spectrum = new Float32Array(0);
  private waveform = new Float32Array(0);
  private waveformL = new Float32Array(0);
  private waveformR = new Float32Array(0);
  private bands = new Float32Array(BAND_COUNT);
  private smoother = new SpectrumSmoother();
  private beatDetector = new BeatDetector();
  private stereo: StereoInfo = { left: 0, right: 0, width: 0 };
  private stereoSmooth = 0;

  private config: AnalysisConfig = { ...DEFAULT_CONFIG };
  private listeners = new Set<StateListener>();
  private blobUrl: string | null = null;
  private state: PlayerState = {
    playing: false,
    currentTime: 0,
    duration: 0,
    volume: 0.9,
    rate: 1,
    loaded: false,
    loading: false,
    error: null,
    trackTitle: null,
  };

  /* ----------------------------- setup ----------------------------- */

  private ensureElement(): HTMLAudioElement {
    if (!this.el) {
      const el = document.createElement("audio");
      el.preload = "auto";
      el.crossOrigin = "anonymous";
      el.volume = this.state.volume;
      el.addEventListener("play", () => this.patch({ playing: true, error: null }));
      el.addEventListener("pause", () => this.patch({ playing: false }));
      el.addEventListener("ended", () => this.patch({ playing: false }));
      el.addEventListener("timeupdate", () =>
        this.patch({ currentTime: el.currentTime, duration: el.duration || 0 }),
      );
      el.addEventListener("durationchange", () =>
        this.patch({ duration: Number.isFinite(el.duration) ? el.duration : 0 }),
      );
      el.addEventListener("loadedmetadata", () =>
        this.patch({
          duration: Number.isFinite(el.duration) ? el.duration : 0,
          loaded: true,
          loading: false,
        }),
      );
      el.addEventListener("error", () => {
        this.patch({ loading: false, playing: false, error: "Audio could not be played" });
      });
      this.el = el;
    }
    return this.el;
  }

  private ensureGraph(): void {
    if (this.ctx) return;
    const el = this.ensureElement();
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    const gain = ctx.createGain();
    gain.gain.value = 1;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = this.config.fftSize;
    analyser.smoothingTimeConstant = Math.min(0.98, Math.max(0, this.config.smoothing));
    analyser.minDecibels = -90;
    analyser.maxDecibels = -8;

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    analyserL.fftSize = 512;
    analyserR.fftSize = 512;

    const source = ctx.createMediaElementSource(el);
    source.connect(gain);
    gain.connect(analyser);
    gain.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);
    gain.connect(ctx.destination);

    this.ctx = ctx;
    this.analyser = analyser;
    this.analyserL = analyserL;
    this.analyserR = analyserR;
    this.allocAnalysisBuffers();
  }

  private allocAnalysisBuffers(): void {
    if (!this.analyser || !this.analyserL || !this.analyserR) return;
    this.freqBytes = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeBytes = new Uint8Array(this.analyser.fftSize);
    this.timeBytesL = new Uint8Array(this.analyserL.fftSize);
    this.timeBytesR = new Uint8Array(this.analyserR.fftSize);
    this.spectrum = new Float32Array(this.analyser.frequencyBinCount);
    this.waveform = new Float32Array(this.analyser.fftSize);
    this.waveformL = new Float32Array(this.analyserL.fftSize);
    this.waveformR = new Float32Array(this.analyserR.fftSize);
  }

  /* ---------------------------- loading ---------------------------- */

  /** Load an imported track into the player element. */
  async loadTrack(imported: ImportedAudio): Promise<void> {
    const el = this.ensureElement();
    this.patch({ loading: true, error: null, loaded: false });
    if (this.blobUrl) {
      URL.revokeObjectURL(this.blobUrl);
      this.blobUrl = null;
    }

    const playPath = imported.cacheWavPath ?? imported.metadata.sourcePath;
    let source = "";
    try {
      source = convertFileSrc(playPath);
      el.src = source;
      el.load();
    } catch {
      /* fall through to byte loading below */
    }

    // Verify the asset URL actually loads; otherwise load bytes as a blob.
    const ok = await this.waitForLoad(el, 2500);
    if (!ok) {
      try {
        const b64 = await invoke<string>("read_file_b64", { path: playPath });
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: "audio/wav" });
        this.blobUrl = URL.createObjectURL(blob);
        el.src = this.blobUrl;
        el.load();
        await this.waitForLoad(el, 8000);
      } catch (e) {
        this.patch({
          loading: false,
          loaded: false,
          error: e instanceof Error ? e.message : "Audio could not be loaded",
        });
        return;
      }
    }

    this.ensureGraph();
    this.beatDetector.reset();
    this.smoother.reset();
    this.patch({
      loaded: true,
      loading: false,
      duration: Number.isFinite(el.duration) ? el.duration : imported.metadata.durationSeconds,
      trackTitle: imported.metadata.title,
    });
  }

  private waitForLoad(el: HTMLAudioElement, timeoutMs: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (el.readyState >= 2 && el.duration > 0) {
        resolve(true);
        return;
      }
      const timer = window.setTimeout(() => {
        cleanup();
        resolve(false);
      }, timeoutMs);
      const onOk = () => {
        cleanup();
        resolve(true);
      };
      const onErr = () => {
        cleanup();
        resolve(false);
      };
      const cleanup = () => {
        window.clearTimeout(timer);
        el.removeEventListener("loadeddata", onOk);
        el.removeEventListener("canplay", onOk);
        el.removeEventListener("error", onErr);
      };
      el.addEventListener("loadeddata", onOk);
      el.addEventListener("canplay", onOk);
      el.addEventListener("error", onErr);
    });
  }

  /* ---------------------------- playback --------------------------- */

  async play(): Promise<void> {
    const el = this.ensureElement();
    this.ensureGraph();
    if (this.ctx && this.ctx.state === "suspended") {
      await this.ctx.resume().catch(() => undefined);
    }
    try {
      await el.play();
    } catch (e) {
      this.patch({ error: e instanceof Error ? e.message : "Playback failed" });
    }
  }

  pause(): void {
    this.el?.pause();
  }

  async toggle(): Promise<void> {
    if (this.state.playing) this.pause();
    else await this.play();
  }

  seek(time: number): void {
    const el = this.ensureElement();
    const clamped = Math.max(0, Math.min(time, this.state.duration || time));
    el.currentTime = clamped;
    this.patch({ currentTime: clamped });
    this.beatDetector.reset();
    this.smoother.reset();
  }

  setVolume(volume: number): void {
    const v = Math.max(0, Math.min(1, volume));
    if (this.el) this.el.volume = v;
    this.patch({ volume: v });
  }

  setRate(rate: number): void {
    const r = Math.max(0.25, Math.min(4, rate));
    if (this.el) this.el.playbackRate = r;
    this.patch({ rate: r });
  }

  setConfig(config: Partial<AnalysisConfig>): void {
    this.config = { ...this.config, ...config };
    if (this.analyser) {
      this.analyser.fftSize = this.config.fftSize;
      this.analyser.smoothingTimeConstant = Math.min(0.98, Math.max(0, this.config.smoothing));
      this.allocAnalysisBuffers();
    }
  }

  getConfig(): AnalysisConfig {
    return { ...this.config };
  }

  /* ---------------------------- analysis --------------------------- */

  /**
   * Capture the current audio analysis frame. Called from the render loop;
   * allocates nothing per frame after setup.
   */
  captureFrame(): AnalysisFrame {
    if (!this.analyser || !this.analyserL || !this.analyserR || !this.ctx) {
      return idleFrame(44100, this.config.fftSize);
    }
    const { analyser, analyserL, analyserR, ctx } = this;

    analyser.getByteFrequencyData(this.freqBytes);
    analyser.getByteTimeDomainData(this.timeBytes);

    const sens = this.config.sensitivity;
    for (let i = 0; i < this.freqBytes.length; i++) {
      const v = (this.freqBytes[i] / 255) * sens;
      this.spectrum[i] = v > 1 ? 1 : v;
    }
    for (let i = 0; i < this.timeBytes.length; i++) {
      this.waveform[i] = (this.timeBytes[i] - 128) / 128;
    }

    computeBands(this.spectrum, ctx.sampleRate, analyser.fftSize, this.bands);
    const energies = computeBandEnergies(this.spectrum, this.waveform, ctx.sampleRate, analyser.fftSize);

    analyserL.getByteTimeDomainData(this.timeBytesL);
    analyserR.getByteTimeDomainData(this.timeBytesR);
    let l = 0;
    let r = 0;
    for (let i = 0; i < this.timeBytesL.length; i++) {
      const lv = (this.timeBytesL[i] - 128) / 128;
      const rv = (this.timeBytesR[i] - 128) / 128;
      this.waveformL[i] = lv;
      this.waveformR[i] = rv;
      if (i % 8 === 0) {
        l += lv * lv;
        r += rv * rv;
      }
    }
    const left = Math.sqrt(l / (this.timeBytesL.length / 8));
    const right = Math.sqrt(r / (this.timeBytesR.length / 8));
    this.stereoSmooth =
      this.stereoSmooth * 0.85 + Math.min(1, Math.abs(left - right) * 2.5) * 0.15;
    this.stereo = { left, right, width: this.stereoSmooth };

    const smoothedSpectrum = this.smoother.update(this.spectrum, this.config.smoothing * 0.55);
    const beat = this.beatDetector.push(smoothedSpectrum, this.el?.currentTime ?? 0);

    return {
      spectrum: smoothedSpectrum,
      bands: this.bands,
      waveform: this.waveform,
      waveformL: this.waveformL,
      waveformR: this.waveformR,
      bass: energies.bass,
      mid: energies.mid,
      treble: energies.treble,
      rms: energies.rms,
      energy: energies.energy,
      peak: energies.peak,
      stereo: this.stereo,
      beat,
      sampleRate: ctx.sampleRate,
      fftSize: analyser.fftSize,
      time: this.el?.currentTime ?? 0,
    };
  }

  /* ---------------------------- state ------------------------------ */

  getState(): PlayerState {
    return { ...this.state };
  }

  addListener(cb: StateListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private patch(partial: Partial<PlayerState>): void {
    this.state = { ...this.state, ...partial };
    for (const cb of this.listeners) cb(this.state);
  }

  dispose(): void {
    this.el?.pause();
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
    this.ctx?.close().catch(() => undefined);
    this.listeners.clear();
  }
}

export const audioEngine = new AudioEngine();
