// Song-title / artist typography renderer with per-aspect layouts,
// safe-area clamping and bounds reporting for drag-to-position.

import type { Aspect, RenderEnv, TextComposition, TextElement, TextElementLayout } from "../types";
import { clamp, parseColor, toCss, withAlpha } from "../utils/color";
import { titleFontCss } from "./defaults";

export type TextKind = "title" | "artist";

export interface TextRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SAFE = 0.055; // safe margin as a fraction of the canvas

const lastRects: Record<TextKind, TextRect | null> = { title: null, artist: null };

export function aspectOf(width: number, height: number): Aspect {
  if (width === height) return "square";
  return height > width ? "portrait" : "landscape";
}

export function getTextRects(): Record<TextKind, TextRect | null> {
  return lastRects;
}

function scratchCtx(): CanvasRenderingContext2D {
  let c = (scratchCtx as unknown as { _c?: HTMLCanvasElement })._c;
  if (!c) {
    c = document.createElement("canvas");
    (scratchCtx as unknown as { _c?: HTMLCanvasElement })._c = c;
  }
  return c.getContext("2d") as CanvasRenderingContext2D;
}

function fontString(el: TextElement, size: number): string {
  return `${el.italic ? "italic " : ""}${el.fontWeight} ${size}px ${titleFontCss(el.fontFamily)}`;
}

function transformText(text: string, mode: TextElement["transform"]): string {
  if (mode === "uppercase") return text.toUpperCase();
  if (mode === "lowercase") return text.toLowerCase();
  return text;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  wrap: boolean,
): string[] {
  if (!wrap) return [text];
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

interface Measured {
  lines: string[];
  lineWidths: number[];
  size: number;
  lineHeight: number;
  boxW: number;
  boxH: number;
  x: number;
  y: number;
  rect: TextRect;
}

function measure(el: TextElement, width: number, height: number, aspect: Aspect): Measured | null {
  if (!el.text.trim()) return null;
  const layout = el.layouts[aspect] ?? el.layouts.landscape;
  const size = el.fontSize * (height / 1080) * layout.scale;
  const lineHeight = size * el.lineHeight;
  const boxW = el.maxWidth * width;

  const ctx = scratchCtx();
  ctx.font = fontString(el, size);
  const text = transformText(el.text, el.transform);
  const lines = wrapLines(ctx, text, boxW, el.wrap);
  const lineWidths = lines.map((l) => ctx.measureText(l).width + el.letterSpacing * size * l.length);

  const boxH = lines.length * lineHeight;
  const cx = width / 2 + layout.x * width;
  const cy = height / 2 + layout.y * height;

  // safe-area clamp so text can never leave the composition
  const marginX = width * SAFE;
  const marginY = height * SAFE;
  const halfW = Math.min(boxW, Math.max(...lineWidths, 1)) / 2;
  const x = clamp(cx, marginX + halfW, width - marginX - halfW);
  const y = clamp(cy, marginY + boxH / 2, height - marginY - boxH / 2);

  return {
    lines,
    lineWidths,
    size,
    lineHeight,
    boxW,
    boxH,
    x,
    y,
    rect: { x: x - halfW, y: y - boxH / 2, w: halfW * 2, h: boxH },
  };
}

export function measureElementRect(
  el: TextElement,
  width: number,
  height: number,
  aspect: Aspect,
): TextRect | null {
  return measure(el, width, height, aspect)?.rect ?? null;
}

/** True when the element would be clipped outside the safe area. */
export function isElementClipped(
  el: TextElement,
  width: number,
  height: number,
  aspect: Aspect,
): boolean {
  const m = measure(el, width, height, aspect);
  if (!m) return false;
  const layout = el.layouts[aspect] ?? el.layouts.landscape;
  const cx = width / 2 + layout.x * width;
  const cy = height / 2 + layout.y * height;
  const halfW = m.rect.w / 2;
  return (
    cx - halfW < width * SAFE * 0.5 ||
    cx + halfW > width * (1 - SAFE * 0.5) ||
    cy - m.boxH / 2 < height * SAFE * 0.5 ||
    cy + m.boxH / 2 > height * (1 - SAFE * 0.5)
  );
}

/** Compute a layout that centres the element and fits it inside the frame. */
export function fitElementToFrame(
  el: TextElement,
  kind: TextKind,
  width: number,
  height: number,
  aspect: Aspect,
): TextElementLayout {
  const targetY = kind === "title" ? -0.13 : 0.1;
  let scale = 1;
  const probe: TextElement = {
    ...el,
    layouts: { ...el.layouts, [aspect]: { x: 0, y: targetY, scale: 1 } },
  };
  let m = measure(probe, width, height, aspect);
  let guard = 0;
  while (m && (m.rect.w > width * 0.86 || m.rect.h > height * 0.3) && guard < 12) {
    scale *= 0.88;
    probe.layouts[aspect] = { x: 0, y: targetY, scale };
    m = measure(probe, width, height, aspect);
    guard += 1;
  }
  return { x: 0, y: targetY, scale: clamp(scale, 0.15, 2) };
}

function drawElement(
  ctx: CanvasRenderingContext2D,
  el: TextElement,
  width: number,
  height: number,
  aspect: Aspect,
  kind: TextKind,
): void {
  const m = measure(el, width, height, aspect);
  lastRects[kind] = m ? m.rect : null;
  if (!m) return;

  const { lines, lineWidths, size, lineHeight, x, y, boxW, boxH } = m;
  const spacing = el.letterSpacing * size;
  const startY = y - boxH / 2 + lineHeight * 0.78;

  ctx.save();
  ctx.font = fontString(el, size);
  ctx.textBaseline = "alphabetic";

  // background panel
  if (el.backgroundPanel > 0.001) {
    ctx.fillStyle = toCss(withAlpha(parseColor(el.backgroundColor), el.backgroundPanel * 0.88));
    const pad = size * 0.34;
    const r = size * 0.16;
    const panelW = Math.max(...lineWidths, size) + pad * 2;
    const panelH = boxH + pad * 1.1;
    const px = el.align === "left" ? x - pad : el.align === "right" ? x - panelW + pad : x - panelW / 2;
    ctx.beginPath();
    ctx.moveTo(px + r, y - panelH / 2);
    ctx.lineTo(px + panelW - r, y - panelH / 2);
    ctx.quadraticCurveTo(px + panelW, y - panelH / 2, px + panelW, y - panelH / 2 + r);
    ctx.lineTo(px + panelW, y + panelH / 2 - r);
    ctx.quadraticCurveTo(px + panelW, y + panelH / 2, px + panelW - r, y + panelH / 2);
    ctx.lineTo(px + r, y + panelH / 2);
    ctx.quadraticCurveTo(px, y + panelH / 2, px, y + panelH / 2 - r);
    ctx.lineTo(px, y - panelH / 2 + r);
    ctx.quadraticCurveTo(px, y - panelH / 2, px + r, y - panelH / 2);
    ctx.closePath();
    ctx.fill();
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const ly = startY + i * lineHeight;
    const lx =
      el.align === "left"
        ? x - boxW / 2
        : el.align === "right"
          ? x + boxW / 2
          : x;
    ctx.textAlign = el.align;

    // shadow
    if (el.shadow > 0.001) {
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = el.shadow * 7;
      ctx.shadowBlur = el.shadow * 20;
      ctx.shadowColor = el.shadowColor;
    }
    // outline
    if (el.outline > 0.001) {
      ctx.lineWidth = el.outline * size * 0.035;
      ctx.strokeStyle = el.outlineColor;
      ctx.lineJoin = "round";
      drawSpaced(ctx, line, lx, ly, spacing, el.align, "stroke");
    }
    // glow + fill
    ctx.shadowOffsetY = el.shadow > 0.001 ? el.shadow * 7 : 0;
    ctx.shadowBlur = Math.max(el.shadow * 20, el.glow * 34);
    ctx.shadowColor = el.glow > 0.001 ? el.glowColor : el.shadowColor;
    ctx.fillStyle = el.color;
    drawSpaced(ctx, line, lx, ly, spacing, el.align, "fill");
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.shadowOffsetY = 0;
  }
  ctx.restore();
}

function drawSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: TextElement["align"],
  mode: "fill" | "stroke",
): void {
  if (Math.abs(spacing) < 0.01) {
    if (mode === "fill") ctx.fillText(text, x, y);
    else ctx.strokeText(text, x, y);
    return;
  }
  // manual letter spacing with per-character placement
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i++) {
    if (mode === "fill") ctx.fillText(chars[i], cx, y);
    else ctx.strokeText(chars[i], cx, y);
    cx += widths[i];
  }
  ctx.textAlign = prevAlign;
}

/** Draw both title and artist elements (shared by preview and export). */
export function drawTitleArtist(
  ctx: CanvasRenderingContext2D,
  text: TextComposition,
  env: RenderEnv,
): void {
  const aspect = aspectOf(env.width, env.height);
  if (text.title.enabled) {
    drawElement(ctx, text.title, env.width, env.height, aspect, "title");
  } else {
    lastRects.title = null;
  }
  if (text.artist.enabled) {
    drawElement(ctx, text.artist, env.width, env.height, aspect, "artist");
  } else {
    lastRects.artist = null;
  }
}
