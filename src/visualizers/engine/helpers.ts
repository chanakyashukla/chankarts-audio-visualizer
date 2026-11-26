// Shared drawing helpers for visualizer implementations.

import type { AnalysisFrame, VisualizerSettings } from "../../types";
import { clamp, fillFor, paletteColors, parseColor, toCss, withAlpha } from "../../utils/color";

/** Active colour list for the settings' colour mode. */
export function activeColors(settings: VisualizerSettings): string[] {
  switch (settings.colorMode) {
    case "neon":
      return paletteColors(settings.neonPalette);
    case "mono":
      return [settings.color1];
    case "solid":
      return [settings.color1];
    case "multi":
    case "rainbow":
      return [settings.color1, settings.color2, settings.color3];
    default:
      return [settings.color1, settings.color2];
  }
}

/** Sample a colour string at position t (0..1) honouring the colour mode. */
export function colorAt(settings: VisualizerSettings, t: number): string {
  const colors = activeColors(settings);
  if (settings.colorMode === "rainbow") {
    return toCss({ ...parseColor(hsl(t)), a: 1 });
  }
  if (settings.colorMode === "neon" || settings.colorMode === "multi") {
    const idx = Math.round(clamp(t, 0, 1) * (colors.length - 1));
    return colors[idx];
  }
  if (colors.length === 1) return colors[0];
  return mixHex(colors[0], colors[1], clamp(t, 0, 1));
}

function hsl(t: number): string {
  const h = Math.round(t * 360) % 360;
  return `hsl(${h}, 85%, 60%)`;
}

function mixHex(a: string, b: string, t: number): string {
  const ca = parseColor(a);
  const cb = parseColor(b);
  return toCss({
    r: ca.r + (cb.r - ca.r) * t,
    g: ca.g + (cb.g - ca.g) * t,
    b: ca.b + (cb.b - ca.b) * t,
    a: 1,
  });
}

export function alpha(color: string, a: number): string {
  return toCss(withAlpha(parseColor(color), a));
}

/**
 * Resample the frequency spectrum into `count` bar values (0..1), applying
 * per-region sensitivity (bass/mid/treble) according to each bar's position.
 */
export function barValues(
  frame: AnalysisFrame,
  settings: VisualizerSettings,
  count: number,
): number[] {
  const out = new Array<number>(count);
  const n = frame.spectrum.length;
  for (let i = 0; i < count; i++) {
    // slight low-frequency bias so bars are musically distributed
    const t0 = Math.pow(i / count, 1.35);
    const t1 = Math.pow((i + 1) / count, 1.35);
    const i0 = Math.floor(t0 * n);
    const i1 = Math.max(i0 + 1, Math.floor(t1 * n));
    let sum = 0;
    for (let j = i0; j < i1 && j < n; j++) sum += frame.spectrum[j];
    const v = sum / Math.max(1, i1 - i0);
    const region = i / Math.max(1, count - 1);
    const sens =
      region < 0.33
        ? settings.bassSensitivity
        : region < 0.7
          ? settings.midSensitivity
          : settings.trebleSensitivity;
    out[i] = clamp(v * sens, 0, 1);
  }
  return out;
}

/** Resample the time-domain waveform into `count` points (-1..1). */
export function waveValues(frame: AnalysisFrame, count: number): number[] {
  const out = new Array<number>(count);
  const n = frame.waveform.length;
  for (let i = 0; i < count; i++) {
    const idx = Math.floor((i / count) * n);
    out[i] = frame.waveform[Math.min(idx, n - 1)] ?? 0;
  }
  return out;
}

/** Fill helper honouring colour mode over a rect. */
export function fillRectColor(
  ctx: CanvasRenderingContext2D,
  settings: VisualizerSettings,
  rect: { x: number; y: number; w: number; h: number },
  t: number,
): string | CanvasGradient {
  return fillFor(
    ctx,
    settings.colorMode,
    activeColors(settings),
    rect,
    settings.gradientAngle,
    t,
  );
}

/** Configure shadow-based glow and return a restore function. */
export function applyGlow(
  ctx: CanvasRenderingContext2D,
  settings: VisualizerSettings,
  color: string,
): () => void {
  const glow = settings.glow;
  if (glow <= 0.001) return () => undefined;
  const prevBlur = ctx.shadowBlur;
  const prevColor = ctx.shadowColor;
  ctx.shadowBlur = glow * 48 * settings.scale;
  ctx.shadowColor = alpha(color, Math.min(1, 0.4 + glow * 0.6));
  return () => {
    ctx.shadowBlur = prevBlur;
    ctx.shadowColor = prevColor;
  };
}

/** Rounded rectangle path. */
export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** Deterministic pseudo-random in 0..1 from an integer seed. */
export function hash01(seed: number): number {
  let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  x -= Math.floor(x);
  return x;
}

/** Apply the common transform (position offset, rotation, scale) around center. */
export function applyCommonTransform(
  ctx: CanvasRenderingContext2D,
  settings: VisualizerSettings,
  width: number,
  height: number,
): void {
  ctx.translate(width / 2 + settings.posX * width, height / 2 + settings.posY * height);
  ctx.rotate((settings.rotation * Math.PI) / 180);
  ctx.scale(settings.scale, settings.scale);
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function easeOutCubic(t: number): number {
  const k = clamp(t, 0, 1);
  return 1 - Math.pow(1 - k, 3);
}

export function easeOutBack(t: number): number {
  const k = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
}
