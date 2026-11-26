// Typography Studio: defaults, font catalogue and validation for the
// song-title and artist text elements.

import type { Aspect, TextComposition, TextElement, TextElementLayout } from "../types";

/** Curated font families (system fonts only - licence-safe, offline). */
export const TITLE_FONTS: { value: string; label: string; css: string }[] = [
  { value: "Modern Sans", label: "Modern Sans", css: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
  { value: "Geometric", label: "Geometric", css: "'Avenir Next', 'Futura', 'Century Gothic', sans-serif" },
  { value: "Minimal", label: "Minimal", css: "'Helvetica Neue', 'Helvetica', 'Arial', sans-serif" },
  { value: "Contemporary", label: "Contemporary", css: "'Trebuchet MS', 'Segoe UI', sans-serif" },
  { value: "Bold Display", label: "Bold Display", css: "'Arial Black', 'Impact', sans-serif" },
  { value: "Cinematic", label: "Cinematic", css: "'Didot', 'Bodoni 72', 'Times New Roman', serif" },
  { value: "Elegant Serif", label: "Elegant Serif", css: "'Georgia', 'Times New Roman', serif" },
  { value: "Decorative", label: "Decorative", css: "'Baskerville', 'Palatino', 'Book Antiqua', serif" },
  { value: "Mono", label: "Mono", css: "'SF Mono', 'Consolas', 'Courier New', monospace" },
];

export function titleFontCss(value: string): string {
  return TITLE_FONTS.find((f) => f.value === value)?.css ?? TITLE_FONTS[0].css;
}

function defaultLayouts(y: number): Record<Aspect, TextElementLayout> {
  return {
    landscape: { x: 0, y, scale: 1 },
    portrait: { x: 0, y: y * 0.72, scale: 0.86 },
    square: { x: 0, y: y * 0.86, scale: 0.92 },
  };
}

export function defaultTextElement(kind: "title" | "artist"): TextElement {
  return {
    enabled: false,
    text: "",
    fontFamily: kind === "title" ? "Bold Display" : "Modern Sans",
    fontSize: kind === "title" ? 92 : 48,
    fontWeight: kind === "title" ? 800 : 500,
    italic: false,
    color: "#ffffff",
    letterSpacing: kind === "title" ? 0.02 : 0.08,
    lineHeight: 1.15,
    align: "center",
    transform: kind === "title" ? "uppercase" : "none",
    outline: 0,
    outlineColor: "#000000",
    shadow: 0.55,
    shadowColor: "#000000",
    glow: 0.18,
    glowColor: "#7a5cff",
    backgroundPanel: 0,
    backgroundColor: "#0b0e1f",
    maxWidth: 0.86,
    wrap: true,
    layouts: defaultLayouts(kind === "title" ? -0.14 : 0.1),
  };
}

export const DEFAULT_TEXT_COMPOSITION: TextComposition = {
  title: defaultTextElement("title"),
  artist: defaultTextElement("artist"),
};

function num(v: unknown, d: number, min = -Infinity, max = Infinity): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
}

function sanitizeLayout(raw: unknown, fallback: TextElementLayout): TextElementLayout {
  const o = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    x: num(o.x, fallback.x, -0.5, 0.5),
    y: num(o.y, fallback.y, -0.5, 0.5),
    scale: num(o.scale, fallback.scale, 0.15, 4),
  };
}

export function sanitizeTextElement(raw: unknown, kind: "title" | "artist"): TextElement {
  const base = defaultTextElement(kind);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const layoutsRaw = (o.layouts ?? {}) as Record<string, unknown>;
  return {
    enabled: o.enabled === true,
    text: typeof o.text === "string" ? o.text : base.text,
    fontFamily: TITLE_FONTS.some((f) => f.value === o.fontFamily)
      ? (o.fontFamily as string)
      : base.fontFamily,
    fontSize: num(o.fontSize, base.fontSize, 8, 400),
    fontWeight: num(o.fontWeight, base.fontWeight, 100, 900),
    italic: o.italic === true,
    color: typeof o.color === "string" ? o.color : base.color,
    letterSpacing: num(o.letterSpacing, base.letterSpacing, -0.2, 1),
    lineHeight: num(o.lineHeight, base.lineHeight, 0.6, 3),
    align: ["left", "center", "right"].includes(o.align as string)
      ? (o.align as TextElement["align"])
      : base.align,
    transform: ["none", "uppercase", "lowercase"].includes(o.transform as string)
      ? (o.transform as TextElement["transform"])
      : base.transform,
    outline: num(o.outline, base.outline, 0, 8),
    outlineColor: typeof o.outlineColor === "string" ? o.outlineColor : base.outlineColor,
    shadow: num(o.shadow, base.shadow, 0, 2),
    shadowColor: typeof o.shadowColor === "string" ? o.shadowColor : base.shadowColor,
    glow: num(o.glow, base.glow, 0, 2),
    glowColor: typeof o.glowColor === "string" ? o.glowColor : base.glowColor,
    backgroundPanel: num(o.backgroundPanel, base.backgroundPanel, 0, 1),
    backgroundColor: typeof o.backgroundColor === "string" ? o.backgroundColor : base.backgroundColor,
    maxWidth: num(o.maxWidth, base.maxWidth, 0.1, 1),
    wrap: o.wrap !== false,
    layouts: {
      landscape: sanitizeLayout(layoutsRaw.landscape, base.layouts.landscape),
      portrait: sanitizeLayout(layoutsRaw.portrait, base.layouts.portrait),
      square: sanitizeLayout(layoutsRaw.square, base.layouts.square),
    },
  };
}

export function sanitizeTextComposition(raw: unknown): TextComposition {
  const o = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    title: sanitizeTextElement(o.title, "title"),
    artist: sanitizeTextElement(o.artist, "artist"),
  };
}
