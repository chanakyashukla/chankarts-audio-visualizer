// Artwork composition defaults and validation.

import type {
  ArtworkSettings,
  Composition,
  ExportSettings,
  LogoSettings,
} from "../types";
import { defaultTextElement, sanitizeTextComposition } from "../typography/defaults";

export const DEFAULT_ARTWORK: ArtworkSettings = {
  enabled: false,
  style: "blurred-center",
  imagePath: null,
  imageSource: null,
  scale: 0.42,
  posX: 0,
  posY: 0,
  rotation: 0,
  cropZoom: 1,
  cropX: 0,
  cropY: 0,
  cornerRadius: 0.04,
  circularMask: false,
  border: 0,
  borderColor: "#ffffff",
  shadow: 0.5,
  glow: 0.25,
  blur: 0,
  opacity: 1,
  parallax: 0.3,
  backgroundDim: 0.45,
  backgroundBlur: 12,
  blend: "normal",
  audioReactive: true,
  palette: [],
};

export const DEFAULT_LOGO: LogoSettings = {
  enabled: false,
  imagePath: null,
  imageSource: null,
  corner: "bottom-right",
  size: 64,
  opacity: 0.85,
  margin: 36,
  shadow: 0.4,
  glow: 0,
};

export const DEFAULT_EXPORT: ExportSettings = {
  width: 1920,
  height: 1080,
  fps: 30,
  quality: "standard",
  includeAudio: true,
  outputDirectory: null,
  outputFileName: "",
};

export const DEFAULT_COMPOSITION: Composition = {
  aspect: "landscape",
  artwork: { ...DEFAULT_ARTWORK },
  logo: { ...DEFAULT_LOGO },
  text: {
    title: { ...defaultTextElement("title"), layouts: JSON.parse(JSON.stringify(defaultTextElement("title").layouts)) },
    artist: { ...defaultTextElement("artist"), layouts: JSON.parse(JSON.stringify(defaultTextElement("artist").layouts)) },
  },
  export: { ...DEFAULT_EXPORT },
};

export const ARTWORK_STYLES: { id: ArtworkSettings["style"]; name: string; description: string }[] = [
  {
    id: "full-background",
    name: "Full Background",
    description: "Artwork fills the canvas with a dark overlay and the visualizer on top.",
  },
  {
    id: "blurred-center",
    name: "Blurred + Centre",
    description: "Blurred artwork fills the background; a sharp cover floats centre stage.",
  },
  {
    id: "circular-vinyl",
    name: "Circular Vinyl",
    description: "The artwork spins as a vinyl record with a reactive circular spectrum.",
  },
  {
    id: "reactive-frame",
    name: "Reactive Frame",
    description: "The cover sits in a frame whose glow pulses with the music.",
  },
  {
    id: "radial-spectrum",
    name: "Artwork + Radial Spectrum",
    description: "Album cover in the middle, spectrum rings all around it.",
  },
  {
    id: "floating",
    name: "Floating Artwork",
    description: "The cover floats in a cinematic space with light streaks and particles.",
  },
  {
    id: "art-landscape",
    name: "Artwork + Landscape",
    description: "Artwork hovering over a 3D-style frequency landscape.",
  },
  {
    id: "split",
    name: "Split Composition",
    description: "Artwork on one side, the visualizer on the other.",
  },
  {
    id: "audio-reactive",
    name: "Audio-Reactive Artwork",
    description: "The cover scales, splits and lights up with bass and beats.",
  },
  {
    id: "atmospheric",
    name: "Atmospheric",
    description: "Artwork blended into flowing energy, fog and colour-reactive haze.",
  },
];

export const BLEND_MODES: { value: ArtworkSettings["blend"]; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "screen", label: "Screen" },
  { value: "multiply", label: "Multiply" },
  { value: "overlay", label: "Overlay" },
  { value: "soft-light", label: "Soft Light" },
  { value: "lighter", label: "Additive" },
  { value: "lighten", label: "Lighten" },
];

/** Canvas globalCompositeOperation for each blend mode. */
export function blendComposite(mode: ArtworkSettings["blend"]): GlobalCompositeOperation {
  switch (mode) {
    case "screen":
      return "screen";
    case "multiply":
      return "multiply";
    case "overlay":
      return "overlay";
    case "soft-light":
      return "soft-light";
    case "lighter":
      return "lighter";
    case "lighten":
      return "lighten";
    default:
      return "source-over";
  }
}

function num(v: unknown, d: number, min = -Infinity, max = Infinity): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
}

export function sanitizeArtwork(raw: unknown): ArtworkSettings {
  const base = { ...DEFAULT_ARTWORK };
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const styles = ARTWORK_STYLES.map((s) => s.id);
  return {
    enabled: o.enabled === true,
    style: typeof o.style === "string" && (styles as string[]).includes(o.style)
      ? (o.style as ArtworkSettings["style"])
      : base.style,
    imagePath: typeof o.imagePath === "string" ? o.imagePath : null,
    imageSource: null,
    scale: num(o.scale, base.scale, 0.05, 3),
    posX: num(o.posX, base.posX, -0.5, 0.5),
    posY: num(o.posY, base.posY, -0.5, 0.5),
    rotation: num(o.rotation, base.rotation, -180, 180),
    cropZoom: num(o.cropZoom, base.cropZoom, 1, 4),
    cropX: num(o.cropX, base.cropX, -1, 1),
    cropY: num(o.cropY, base.cropY, -1, 1),
    cornerRadius: num(o.cornerRadius, base.cornerRadius, 0, 0.5),
    circularMask: o.circularMask === true,
    border: num(o.border, base.border, 0, 40),
    borderColor: typeof o.borderColor === "string" ? o.borderColor : base.borderColor,
    shadow: num(o.shadow, base.shadow, 0, 2),
    glow: num(o.glow, base.glow, 0, 2),
    blur: num(o.blur, base.blur, 0, 30),
    opacity: num(o.opacity, base.opacity, 0, 1),
    parallax: num(o.parallax, base.parallax, 0, 1),
    backgroundDim: num(o.backgroundDim, base.backgroundDim, 0, 1),
    backgroundBlur: num(o.backgroundBlur, base.backgroundBlur, 0, 40),
    blend: BLEND_MODES.some((b) => b.value === o.blend)
      ? (o.blend as ArtworkSettings["blend"])
      : base.blend,
    audioReactive: o.audioReactive !== false,
    palette: Array.isArray(o.palette)
      ? o.palette.filter((c): c is string => typeof c === "string").slice(0, 8)
      : [],
  };
}

export function sanitizeLogo(raw: unknown): LogoSettings {
  const base = { ...DEFAULT_LOGO };
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const corners = ["top-left", "top-right", "bottom-left", "bottom-right"];
  return {
    enabled: o.enabled === true,
    imagePath: typeof o.imagePath === "string" ? o.imagePath : null,
    imageSource: null,
    corner: corners.includes(o.corner as string)
      ? (o.corner as LogoSettings["corner"])
      : base.corner,
    size: num(o.size, base.size, 12, 400),
    opacity: num(o.opacity, base.opacity, 0, 1),
    margin: num(o.margin, base.margin, 0, 200),
    shadow: num(o.shadow, base.shadow, 0, 2),
    glow: num(o.glow, base.glow, 0, 2),
  };
}

export function sanitizeExportSettings(raw: unknown): ExportSettings {
  const base = { ...DEFAULT_EXPORT };
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const qualities = ["smaller", "standard", "high"];
  return {
    width: num(o.width, base.width, 160, 1920),
    height: num(o.height, base.height, 160, 1920),
    fps: [24, 25, 30, 60].includes(o.fps as number) ? (o.fps as number) : base.fps,
    quality: qualities.includes(o.quality as string)
      ? (o.quality as ExportSettings["quality"])
      : base.quality,
    includeAudio: o.includeAudio !== false,
    outputDirectory: typeof o.outputDirectory === "string" ? o.outputDirectory : null,
    outputFileName: typeof o.outputFileName === "string" ? o.outputFileName : "",
  };
}

export function sanitizeComposition(raw: unknown): Composition {
  const o = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const aspects = ["landscape", "portrait", "square"];
  return {
    aspect: aspects.includes(o.aspect as string)
      ? (o.aspect as Composition["aspect"])
      : "landscape",
    artwork: sanitizeArtwork(o.artwork),
    logo: sanitizeLogo(o.logo),
    text: sanitizeTextComposition(o.text),
    export: sanitizeExportSettings(o.export),
  };
}
