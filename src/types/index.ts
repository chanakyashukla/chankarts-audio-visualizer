// ChankArts Audio Visualizer - shared type definitions.
// These types are shared across the audio engine, visualizer engine,
// lyric studio and project management. Keep them serializable.

/* ============================== Audio ============================== */

export interface AudioMetadata {
  title: string | null;
  artist: string | null;
  album: string | null;
  albumArtist: string | null;
  genre: string | null;
  year: string | null;
  trackNumber: string | null;
  composer: string | null;
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  codec: string;
  bitRate: number;
  fileName: string;
  fileSizeBytes: number;
  sourcePath: string;
}

export interface ImportedAudio {
  metadata: AudioMetadata;
  cacheWavPath: string | null;
  nativeFallback: boolean;
  /** Embedded cover art extracted to the media cache, when present. */
  coverPath: string | null;
  /** Normalized [min,max] peak pairs for the waveform overview. */
  peaks: number[];
  decodeWarnings: number;
}

/* ============================ Analysis ============================= */

export interface StereoInfo {
  left: number;
  right: number;
  /** Stereo width 0..1 (channel difference energy). */
  width: number;
}

export interface BeatInfo {
  /** 1.0 on the beat frame, decaying toward 0 between beats. */
  pulse: number;
  /** Strength of the most recent beat, 0..1. */
  strength: number;
  /** Estimated tempo in beats per minute (0 while unknown). */
  bpm: number;
  /** True only on the frame where a beat was detected. */
  isBeat: boolean;
}

export interface AnalysisFrame {
  /** FFT magnitudes normalized 0..1 (length = fftSize / 2). */
  spectrum: Float32Array;
  /** Log-spaced smoothed bands (length = BAND_COUNT). */
  bands: Float32Array;
  /** Time-domain waveform normalized -1..1 (mono mixdown). */
  waveform: Float32Array;
  /** Left channel waveform (-1..1). */
  waveformL: Float32Array;
  /** Right channel waveform (-1..1). */
  waveformR: Float32Array;
  /** Low-frequency energy 0..1. */
  bass: number;
  /** Mid-frequency energy 0..1. */
  mid: number;
  /** High-frequency energy 0..1. */
  treble: number;
  /** Overall loudness 0..1 (RMS). */
  rms: number;
  /** Fast-reacting overall energy 0..1 (peak-based). */
  energy: number;
  peak: number;
  stereo: StereoInfo;
  beat: BeatInfo;
  sampleRate: number;
  fftSize: number;
  /** Playback position in seconds when the frame was captured. */
  time: number;
}

export interface AnalysisConfig {
  fftSize: 512 | 1024 | 2048 | 4096 | 8192;
  /** Exponential smoothing factor 0..1 (higher = smoother). */
  smoothing: number;
  /** Global sensitivity multiplier. */
  sensitivity: number;
}

/* ========================== Visualization ========================== */

export type ColorMode = "solid" | "gradient" | "multi" | "rainbow" | "mono" | "neon";

export interface BackgroundSettings {
  type: "solid" | "gradient" | "image" | "artwork" | "none";
  color: string;
  color2: string;
  gradientAngle: number;
  /** Absolute path of a user image (stored in projects). */
  imagePath: string | null;
  /** Runtime-only decoded image source (asset URL / data URL). */
  imageSource: string | null;
  dim: number;
  blur: number;
  vignette: number;
}

export interface OverlaySettings {
  showArtist: boolean;
  artistText: string;
  artistPosition: OverlayAnchor;
  showTitle: boolean;
  titleText: string;
  titlePosition: OverlayAnchor;
  showAlbum: boolean;
  albumText: string;
  albumPosition: OverlayAnchor;
  showCustomText: boolean;
  customText: string;
  customPosition: OverlayAnchor;
  showLogo: boolean;
  logoPath: string | null;
  logoSource: string | null;
  showArtwork: boolean;
  artworkPosition: OverlayAnchor;
  showWatermark: boolean;
  watermarkText: string;
  watermarkPosition: OverlayAnchor;
  fontSize: number;
  opacity: number;
  textColor: string;
  /** Legacy V1 shared position - kept only for project migration. */
  position?:
    | "top-left"
    | "top-center"
    | "top-right"
    | "bottom-left"
    | "bottom-center"
    | "bottom-right";
}

/** Anchor slots for overlay elements - each element owns its own slot so
 *  overlay items never overlap: elements sharing an anchor stack cleanly. */
export type OverlayAnchor =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface VisualizerSettings {
  /* Colour */
  colorMode: ColorMode;
  color1: string;
  color2: string;
  color3: string;
  gradientAngle: number;
  neonPalette: string;

  /* Appearance */
  glow: number;
  bloom: number;
  strokeWidth: number;
  barCount: number;
  barSpacing: number;
  radius: number;
  scale: number;
  posX: number;
  posY: number;
  rotation: number;
  opacity: number;
  blur: number;

  /* Animation */
  speed: number;
  rotationSpeed: number;
  particleSpeed: number;
  particleDensity: number;
  motionIntensity: number;
  smoothness: number;
  bassSensitivity: number;
  midSensitivity: number;
  trebleSensitivity: number;
  beatResponse: number;

  /* Composition */
  background: BackgroundSettings;
  overlay: OverlaySettings;
}

export interface ControlSpec {
  key: keyof VisualizerSettings | string;
  label: string;
  group: "Colour" | "Appearance" | "Animation" | "Composition";
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** Optional colour swatch behaviour for the Colour group. */
  kind?: "slider" | "color" | "select";
  options?: { value: string; label: string }[];
}

export type VisualizerCategory =
  | "Spectrum & Equalizer"
  | "Waveform"
  | "Geometric"
  | "Particles"
  | "Cinematic"
  | "Ambient & Atmospheric"
  | "Experimental"
  | "Portrait & Vertical"
  | "Square & Social";

export type VisualizerTier = "standard" | "premium";

export interface RenderEnv {
  width: number;
  height: number;
  /** Seconds since render start (already scaled by speed). */
  time: number;
  dt: number;
  /** Decaying beat envelope 0..1. */
  beat: number;
  quality: "high" | "medium" | "low";
  /** Loaded media images (background, logo, album artwork), if any. */
  media: StageMedia;
}

/** Decoded media images available to the stage and visualizers. */
export interface StageMedia {
  background: HTMLImageElement | null;
  logo: HTMLImageElement | null;
  artwork: HTMLImageElement | null;
}

/** A visualizer implementation registered in the visualizer registry. */
export interface Visualizer {
  id: string;
  name: string;
  category: VisualizerCategory;
  description: string;
  /** Composition formats this design is built for. Omitted = all formats. */
  aspects?: Aspect[];
  /** Licence tier. Omitted = standard (free). */
  tier?: VisualizerTier;
  controls: ControlSpec[];
  defaultSettings: Partial<VisualizerSettings>;
  createState?(): unknown;
  render(
    ctx: CanvasRenderingContext2D,
    frame: AnalysisFrame,
    settings: VisualizerSettings,
    env: RenderEnv,
    state: unknown,
  ): void;
}

/* ============================= Lyrics ============================== */

export type LyricStyleId =
  | "standard-centered"
  | "karaoke-highlight"
  | "one-word"
  | "scrolling"
  | "fade-in-out"
  | "typewriter"
  | "cinematic"
  | "kinetic-words"
  | "current-and-next"
  | "audio-reactive";

export interface LyricWord {
  text: string;
  /** Seconds. Null when not yet timed. */
  start: number | null;
  end: number | null;
  /** Optional per-word style overrides (word selection feature). */
  overrides?: Partial<LyricTypography>;
}

export interface LyricLine {
  id: string;
  start: number;
  end: number | null;
  text: string;
  words: LyricWord[];
  /** Optional per-line style overrides (line selection feature). */
  overrides?: Partial<LyricTypography>;
}

export interface LyricTypography {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  letterSpacing: number;
  lineHeight: number;
  align: "left" | "center" | "right";
  posX: number;
  posY: number;
  textColor: string;
  gradientText: boolean;
  gradientColor2: string;
  outline: number;
  outlineColor: string;
  shadow: number;
  shadowColor: string;
  glow: number;
  glowColor: string;
  backgroundBox: number;
  backgroundColor: string;
  textTransform: "none" | "uppercase" | "lowercase";
  /** Word/line animation speed multiplier. */
  animationSpeed: number;
  transitionDuration: number;
  highlightColor: string;
  highlightMode: "fill" | "underline" | "glow" | "box";
  inactiveOpacity: number;
}

export interface LyricsState {
  enabled: boolean;
  style: LyricStyleId;
  lines: LyricLine[];
  typography: LyricTypography;
  /** Global timing offset applied to every line, seconds. */
  globalOffset: number;
  showRomanization: boolean;
}

/* ============================ Composition ========================== */

export type Aspect = "landscape" | "portrait" | "square";

export type BlendMode =
  | "normal"
  | "screen"
  | "multiply"
  | "overlay"
  | "soft-light"
  | "lighter"
  | "lighten";

export type ArtworkStyleId =
  | "full-background"
  | "blurred-center"
  | "circular-vinyl"
  | "reactive-frame"
  | "radial-spectrum"
  | "floating"
  | "art-landscape"
  | "split"
  | "audio-reactive"
  | "atmospheric";

export interface ArtworkSettings {
  enabled: boolean;
  style: ArtworkStyleId;
  /** Absolute path of the artwork image (stored in projects). */
  imagePath: string | null;
  /** Runtime-only decoded image source. */
  imageSource: string | null;
  scale: number;
  posX: number;
  posY: number;
  rotation: number;
  /** Zoom-crop factor (1 = fit, higher = crop in). */
  cropZoom: number;
  cropX: number;
  cropY: number;
  cornerRadius: number;
  circularMask: boolean;
  border: number;
  borderColor: string;
  shadow: number;
  glow: number;
  blur: number;
  opacity: number;
  /** Subtle depth drift reacting to audio. */
  parallax: number;
  backgroundDim: number;
  backgroundBlur: number;
  blend: BlendMode;
  audioReactive: boolean;
  /** Palette extracted from the artwork (cache, for theme matching). */
  palette: string[];
}

export interface LogoSettings {
  enabled: boolean;
  imagePath: string | null;
  imageSource: string | null;
  /** "auto" places the logo in the corner least used by overlays. */
  corner: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "auto";
  /** Height in reference pixels (scaled with output height / 1080). */
  size: number;
  opacity: number;
  margin: number;
  shadow: number;
  glow: number;
}

/** Placement of a text element inside one aspect-ratio layout. */
export interface TextElementLayout {
  /** Offset from centre, normalized (-0.5..0.5) against canvas width/height. */
  x: number;
  y: number;
  /** Independent scale multiplier. */
  scale: number;
}

export interface TextElement {
  enabled: boolean;
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  color: string;
  letterSpacing: number;
  lineHeight: number;
  align: "left" | "center" | "right";
  transform: "none" | "uppercase" | "lowercase";
  outline: number;
  outlineColor: string;
  shadow: number;
  shadowColor: string;
  glow: number;
  glowColor: string;
  /** Text panel (background box) opacity, 0 = off. */
  backgroundPanel: number;
  backgroundColor: string;
  /** Maximum text width as a fraction of canvas width (0..1). */
  maxWidth: number;
  wrap: boolean;
  /** Independent layout per aspect ratio - keeps text in frame. */
  layouts: Record<Aspect, TextElementLayout>;
}

export interface TextComposition {
  title: TextElement;
  artist: TextElement;
}

export interface ExportSettings {
  width: number;
  height: number;
  fps: number;
  quality: "smaller" | "standard" | "high";
  includeAudio: boolean;
  outputDirectory: string | null;
  outputFileName: string;
}

export interface Composition {
  aspect: Aspect;
  artwork: ArtworkSettings;
  logo: LogoSettings;
  text: TextComposition;
  export: ExportSettings;
}

/* ============================= Project ============================= */

export interface TimelineState {
  zoom: number; // pixels per second
  scroll: number; // seconds at left edge
  snap: boolean;
  followPlayback: boolean;
}

export interface CavProject {
  format: "cavproj";
  version: number;
  appVersion: string;
  name: string;
  createdAt: string;
  modifiedAt: string;
  audio: {
    /** Absolute path at save time (informational). */
    sourcePath: string;
    /** Path relative to the project file when media was collected. */
    relativePath: string | null;
    collected: boolean;
    metadata: AudioMetadata;
    peaks: number[];
    nativeFallback: boolean;
  } | null;
  visualizer: {
    presetId: string;
    settings: VisualizerSettings;
    /** Saved custom presets embedded for convenience. */
    favoriteIds: string[];
  };
  /** V2: aspect + artwork composition + logo + text + export settings. */
  composition: Composition;
  lyrics: LyricsState;
  timeline: TimelineState;
  customPresets: SavedPreset[];
}

export interface SavedPreset {
  id: string;
  name: string;
  baseVisualizerId: string;
  category: VisualizerCategory;
  settings: VisualizerSettings;
  createdAt: string;
  thumbnail?: string;
}

export interface ColorTheme {
  id: string;
  name: string;
  colors: string[];
  createdAt: string;
}

/* ============================= App state =========================== */

export type AppView =
  | "home"
  | "visualizer"
  | "live"
  | "lyrics"
  | "presets"
  | "projects"
  | "settings";

export interface AppSettings {
  fftSize: AnalysisConfig["fftSize"];
  smoothing: number;
  sensitivity: number;
  autoQuality: boolean;
  renderScale: number;
  autosaveIntervalSeconds: number;
  theme: "dark" | "dark-contrast";
}

export interface RecentProject {
  path: string;
  name: string;
  openedAt: string;
}

/** Resolved application directories (mirrors the Rust AppPaths struct). */
export interface AppPaths {
  root: string;
  portable: boolean;
  data: string;
  projects: string;
  presets: string;
  mediaCache: string;
  exportCache: string;
  logs: string;
}

export interface DirEntry {
  name: string;
  path: string;
  isDir: boolean;
  sizeBytes: number;
  modifiedMs: number;
}
