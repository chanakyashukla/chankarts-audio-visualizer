// Visualizer settings: defaults, merging and validation.

import type {
  BackgroundSettings,
  ControlSpec,
  OverlayAnchor,
  OverlaySettings,
  VisualizerSettings,
} from "../../types";

export const DEFAULT_BACKGROUND: BackgroundSettings = {
  type: "gradient",
  color: "#0b0e1f",
  color2: "#141a33",
  gradientAngle: 90,
  imagePath: null,
  imageSource: null,
  dim: 0.35,
  blur: 0,
  vignette: 0.45,
};

export const DEFAULT_OVERLAY: OverlaySettings = {
  showArtist: false,
  artistText: "",
  artistPosition: "bottom-left",
  showTitle: false,
  titleText: "",
  titlePosition: "top-left",
  showAlbum: false,
  albumText: "",
  albumPosition: "top-left",
  showCustomText: false,
  customText: "",
  customPosition: "bottom-center",
  showLogo: false,
  logoPath: null,
  logoSource: null,
  showArtwork: false,
  artworkPosition: "bottom-right",
  showWatermark: false,
  watermarkText: "ChankArts",
  watermarkPosition: "bottom-right",
  fontSize: 18,
  opacity: 0.85,
  textColor: "#ffffff",
};

export const DEFAULT_SETTINGS: VisualizerSettings = {
  colorMode: "gradient",
  color1: "#00e5ff",
  color2: "#7a5cff",
  color3: "#ff2d95",
  gradientAngle: 90,
  neonPalette: "cyber",

  glow: 0.55,
  bloom: 0.25,
  strokeWidth: 2,
  barCount: 64,
  barSpacing: 2,
  radius: 0.28,
  scale: 1,
  posX: 0,
  posY: 0,
  rotation: 0,
  opacity: 1,
  blur: 0,

  speed: 1,
  rotationSpeed: 0.25,
  particleSpeed: 1,
  particleDensity: 1,
  motionIntensity: 1,
  smoothness: 0.6,
  bassSensitivity: 1,
  midSensitivity: 1,
  trebleSensitivity: 1,
  beatResponse: 1,

  background: { ...DEFAULT_BACKGROUND },
  overlay: { ...DEFAULT_OVERLAY },
};

export function mergeSettings(partial?: Partial<VisualizerSettings> | null): VisualizerSettings {
  if (!partial) return structuredCloneSafe(DEFAULT_SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    background: { ...DEFAULT_BACKGROUND, ...(partial.background ?? {}) },
    overlay: { ...DEFAULT_OVERLAY, ...(partial.overlay ?? {}) },
  };
}

function structuredCloneSafe(s: VisualizerSettings): VisualizerSettings {
  return {
    ...s,
    background: { ...s.background },
    overlay: { ...s.overlay },
  };
}

const NUMERIC_KEYS: (keyof VisualizerSettings)[] = [
  "gradientAngle",
  "glow",
  "bloom",
  "strokeWidth",
  "barCount",
  "barSpacing",
  "radius",
  "scale",
  "posX",
  "posY",
  "rotation",
  "opacity",
  "blur",
  "speed",
  "rotationSpeed",
  "particleSpeed",
  "particleDensity",
  "motionIntensity",
  "smoothness",
  "bassSensitivity",
  "midSensitivity",
  "trebleSensitivity",
  "beatResponse",
];

const COLOR_KEYS: (keyof VisualizerSettings)[] = ["color1", "color2", "color3"];
const COLOR_MODES = ["solid", "gradient", "multi", "rainbow", "mono", "neon"];

/**
 * Validate and repair arbitrary (possibly project-file) data into a complete
 * VisualizerSettings. Unknown or invalid values fall back to defaults and are
 * reported as issues instead of throwing.
 */
export function sanitizeSettings(raw: unknown): {
  settings: VisualizerSettings;
  issues: string[];
} {
  const issues: string[] = [];
  const settings = mergeSettings(null);
  if (typeof raw !== "object" || raw === null) {
    issues.push("settings missing; defaults applied");
    return { settings, issues };
  }
  const input = raw as Record<string, unknown>;

  for (const key of NUMERIC_KEYS) {
    const v = input[key];
    if (typeof v === "number" && Number.isFinite(v)) {
      (settings[key] as number) = v;
    } else if (v !== undefined) {
      issues.push(`invalid number for ${String(key)}; default applied`);
    }
  }
  for (const key of COLOR_KEYS) {
    const v = input[key];
    if (typeof v === "string") {
      (settings[key] as string) = v;
    } else if (v !== undefined) {
      issues.push(`invalid color for ${String(key)}; default applied`);
    }
  }
  if (typeof input.colorMode === "string" && COLOR_MODES.includes(input.colorMode)) {
    settings.colorMode = input.colorMode as VisualizerSettings["colorMode"];
  } else if (input.colorMode !== undefined) {
    issues.push("invalid colorMode; default applied");
  }
  if (typeof input.neonPalette === "string") settings.neonPalette = input.neonPalette;

  const bg = input.background as Partial<BackgroundSettings> | undefined;
  if (bg && typeof bg === "object") {
    settings.background = { ...settings.background, ...bg } as BackgroundSettings;
  }
  const ov = input.overlay as Partial<OverlaySettings> | undefined;
  if (ov && typeof ov === "object") {
    const legacy = { ...DEFAULT_OVERLAY, ...ov } as OverlaySettings;
    // V1 projects carried one shared `position`; migrate it to the
    // per-element anchors so old layouts keep their look.
    const rawPos = (ov as unknown as Record<string, unknown>).position;
    if (typeof rawPos === "string" && ov.titlePosition === undefined) {
      const pos = rawPos as OverlayAnchor;
      legacy.titlePosition = pos;
      legacy.artistPosition = pos;
      legacy.albumPosition = pos;
      legacy.customPosition = pos;
      legacy.artworkPosition = pos;
      legacy.watermarkPosition = pos;
    }
    settings.overlay = legacy;
  }
  return { settings, issues };
}

/* --------------------------- control library --------------------------- */

const C = (
  key: keyof VisualizerSettings | string,
  label: string,
  group: ControlSpec["group"],
  min: number,
  max: number,
  step: number,
  unit?: string,
): ControlSpec => ({ key, label, group, min, max, step, unit });

export const CONTROL_LIBRARY: Record<string, ControlSpec> = {
  colorMode: {
    key: "colorMode",
    label: "Colour mode",
    group: "Colour",
    kind: "select",
    min: 0,
    max: 1,
    step: 1,
    options: [
      { value: "solid", label: "Solid" },
      { value: "gradient", label: "Gradient" },
      { value: "multi", label: "Multi-stop" },
      { value: "rainbow", label: "Rainbow" },
      { value: "mono", label: "Monochrome" },
      { value: "neon", label: "Neon palette" },
    ],
  },
  color1: { key: "color1", label: "Colour 1", group: "Colour", kind: "color", min: 0, max: 1, step: 1 },
  color2: { key: "color2", label: "Colour 2", group: "Colour", kind: "color", min: 0, max: 1, step: 1 },
  color3: { key: "color3", label: "Colour 3", group: "Colour", kind: "color", min: 0, max: 1, step: 1 },
  gradientAngle: C("gradientAngle", "Gradient angle", "Colour", 0, 360, 1, "deg"),
  neonPalette: {
    key: "neonPalette",
    label: "Neon palette",
    group: "Colour",
    kind: "select",
    min: 0,
    max: 1,
    step: 1,
    options: [
      { value: "cyber", label: "Cyber Night" },
      { value: "sunset", label: "Neon Sunset" },
      { value: "toxic", label: "Toxic" },
      { value: "vapor", label: "Vapor" },
      { value: "ember", label: "Ember" },
      { value: "ice", label: "Ice" },
    ],
  },
  glow: C("glow", "Glow intensity", "Appearance", 0, 1, 0.01),
  bloom: C("bloom", "Bloom", "Appearance", 0, 1, 0.01),
  strokeWidth: C("strokeWidth", "Stroke thickness", "Appearance", 0.5, 24, 0.5, "px"),
  barCount: C("barCount", "Bar count", "Appearance", 8, 256, 1),
  barSpacing: C("barSpacing", "Bar spacing", "Appearance", 0, 24, 0.5, "px"),
  radius: C("radius", "Radius", "Appearance", 0.05, 0.48, 0.005),
  scale: C("scale", "Scale", "Appearance", 0.25, 2.5, 0.01),
  posX: C("posX", "Position X", "Appearance", -0.5, 0.5, 0.005),
  posY: C("posY", "Position Y", "Appearance", -0.5, 0.5, 0.005),
  rotation: C("rotation", "Rotation", "Appearance", -180, 180, 1, "deg"),
  opacity: C("opacity", "Opacity", "Appearance", 0.05, 1, 0.01),
  blur: C("blur", "Blur", "Appearance", 0, 24, 0.5, "px"),
  speed: C("speed", "Animation speed", "Animation", 0, 4, 0.01),
  rotationSpeed: C("rotationSpeed", "Rotation speed", "Animation", -3, 3, 0.01),
  particleSpeed: C("particleSpeed", "Particle speed", "Animation", 0, 4, 0.01),
  particleDensity: C("particleDensity", "Particle density", "Animation", 0.1, 4, 0.05),
  motionIntensity: C("motionIntensity", "Motion intensity", "Animation", 0, 3, 0.01),
  smoothness: C("smoothness", "Smoothness", "Animation", 0, 0.95, 0.01),
  bassSensitivity: C("bassSensitivity", "Bass sensitivity", "Animation", 0, 3, 0.01),
  midSensitivity: C("midSensitivity", "Mid sensitivity", "Animation", 0, 3, 0.01),
  trebleSensitivity: C("trebleSensitivity", "Treble sensitivity", "Animation", 0, 3, 0.01),
  beatResponse: C("beatResponse", "Beat response", "Animation", 0, 3, 0.01),
};

/** Build a control list from field names (order preserved). */
export function controlsFor(keys: string[]): ControlSpec[] {
  return keys
    .map((k) => CONTROL_LIBRARY[k])
    .filter((c): c is ControlSpec => Boolean(c));
}

/** Colour controls every visualizer exposes. */
export const COLOR_CONTROLS = controlsFor([
  "colorMode",
  "color1",
  "color2",
  "color3",
  "gradientAngle",
  "neonPalette",
]);

/** Colour mode + two colours, for simpler visualizers. */
export const SIMPLE_COLOR_CONTROLS = controlsFor([
  "colorMode",
  "color1",
  "color2",
  "gradientAngle",
  "neonPalette",
]);
