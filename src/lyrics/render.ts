// Lyric renderer: draws synchronized lyrics over the visualizer stage.
// Ten presentation styles, all honouring LyricTypography and per-line /
// per-word style overrides.

import type {
  AnalysisFrame,
  LyricLine,
  LyricsState,
  LyricTypography,
  LyricWord,
  RenderEnv,
} from "../types";
import { clamp, parseColor, smoothstep, toCss, withAlpha } from "../utils/color";
import { hash01, roundedRectPath } from "../visualizers/engine/helpers";
import { activeLineIndex, distributeWordTimes, wordProgress } from "./timing";
import { fontCss } from "./defaults";

function applyTransform(
  text: string,
  modeOrTyp: LyricTypography["textTransform"] | LyricTypography,
): string {
  const mode = typeof modeOrTyp === "string" ? modeOrTyp : modeOrTyp.textTransform;
  if (mode === "uppercase") return text.toUpperCase();
  if (mode === "lowercase") return text.toLowerCase();
  return text;
}

function fontString(size: number, typ: LyricTypography, weight?: number): string {
  return `${weight ?? typ.fontWeight} ${size}px ${fontCss(typ.fontFamily)}`;
}

function textFill(
  ctx: CanvasRenderingContext2D,
  typ: LyricTypography,
  x: number,
  y: number,
  width: number,
): string | CanvasGradient {
  if (typ.gradientText) {
    const grad = ctx.createLinearGradient(x - width / 2, y, x + width / 2, y);
    grad.addColorStop(0, typ.textColor);
    grad.addColorStop(1, typ.gradientColor2);
    return grad;
  }
  return typ.textColor;
}

/** Draw text with manual letter spacing (Canvas letterSpacing is not
 * available on older WebViews). Returns the drawn width. */
function drawSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: "left" | "center" | "right",
  mode: "fill" | "stroke" | "both",
): number {
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - (chars.length > 0 ? spacing : 0);
  let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
  for (let i = 0; i < chars.length; i++) {
    if (mode !== "stroke") ctx.fillText(chars[i], cx, y);
    if (mode !== "fill") ctx.strokeText(chars[i], cx, y);
    cx += widths[i];
  }
  return total;
}

function measuredSpaced(ctx: CanvasRenderingContext2D, text: string, spacing: number): number {
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width + spacing);
  return widths.reduce((a, b) => a + b, 0) - (chars.length > 0 ? spacing : 0);
}

function applyTextEffects(ctx: CanvasRenderingContext2D, typ: LyricTypography): void {
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = typ.shadow > 0 ? typ.shadow * 6 : 0;
  ctx.shadowBlur = typ.shadow > 0 ? typ.shadow * 18 : 0;
  ctx.shadowColor = typ.shadow > 0 ? typ.shadowColor : "transparent";
}

function applyGlowEffect(ctx: CanvasRenderingContext2D, typ: LyricTypography, strength = 1): void {
  if (typ.glow > 0.001) {
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.shadowBlur = typ.glow * 42 * strength;
    ctx.shadowColor = typ.glowColor;
  }
}

function clearEffects(ctx: CanvasRenderingContext2D): void {
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function drawBackgroundBox(
  ctx: CanvasRenderingContext2D,
  typ: LyricTypography,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (typ.backgroundBox <= 0.001) return;
  ctx.fillStyle = toCss(withAlpha(parseColor(typ.backgroundColor), typ.backgroundBox * 0.85));
  roundedRectPath(ctx, x - w / 2 - h * 0.28, y - h * 0.82, w + h * 0.56, h * 1.28, h * 0.22);
  ctx.fill();
}

/** Wrap text to a max width using the current font. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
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
  return lines;
}

interface LineTiming {
  lineT: number;
  duration: number;
  fadeIn: number;
  fadeOut: number;
  alpha: number;
}

function lineTiming(line: LyricLine, t: number, typ: LyricTypography): LineTiming {
  const start = line.start;
  const end = line.end ?? line.start + 4;
  const duration = Math.max(0.2, end - start);
  const lineT = t - start;
  const trans = Math.max(0.05, typ.transitionDuration);
  const fadeIn = smoothstep(0, trans, lineT);
  const fadeOut = 1 - smoothstep(duration - trans, duration, lineT);
  return { lineT, duration, fadeIn, fadeOut, alpha: clamp(fadeIn * fadeOut, 0, 1) };
}

type WordView = { text: string; start: number; end: number; overrides?: Partial<LyricTypography> };

function timedWords(line: LyricLine): WordView[] {
  const words = distributeWordTimes(line);
  return words.map((w: LyricWord) => ({
    text: w.text,
    start: w.start ?? line.start,
    end: w.end ?? (w.start ?? line.start) + 0.4,
    overrides: w.overrides,
  }));
}

/** Core text-drawing routine used by most styles. */
function drawStyledText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  typ: LyricTypography,
  alphaMul: number,
  weight?: number,
): void {
  ctx.font = fontString(size, typ, weight);
  const spacing = typ.letterSpacing * size;
  applyTextEffects(ctx, typ);
  const w = measuredSpaced(ctx, text, spacing);
  if (typ.backgroundBox > 0.001) {
    drawBackgroundBox(ctx, typ, x, y, w, size);
  }
  if (typ.outline > 0.001) {
    ctx.lineWidth = typ.outline * size * 0.045;
    ctx.strokeStyle = typ.outlineColor;
    ctx.lineJoin = "round";
    drawSpaced(ctx, text, x, y, spacing, typ.align, "stroke");
    clearEffects(ctx);
    applyGlowEffect(ctx, typ);
    ctx.globalAlpha = alphaMul;
    ctx.fillStyle = textFill(ctx, typ, x, y, w);
    drawSpaced(ctx, text, x, y, spacing, typ.align, "fill");
    ctx.globalAlpha = 1;
    clearEffects(ctx);
    return;
  }
  clearEffects(ctx);
  applyGlowEffect(ctx, typ);
  ctx.globalAlpha = alphaMul;
  ctx.fillStyle = textFill(ctx, typ, x, y, w);
  drawSpaced(ctx, text, x, y, spacing, typ.align, "fill");
  ctx.globalAlpha = 1;
  clearEffects(ctx);
}

/** Highlight a word range with the configured highlight mode. */
function drawWordHighlight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  size: number,
  typ: LyricTypography,
  progress: number,
): void {
  const color = typ.highlightColor;
  switch (typ.highlightMode) {
    case "underline": {
      ctx.fillStyle = toCss(withAlpha(parseColor(color), 0.9));
      ctx.fillRect(x, y + size * 0.14, w * clamp(progress, 0, 1), Math.max(2, size * 0.05));
      break;
    }
    case "glow": {
      applyGlowEffect(ctx, typ, 1.6);
      ctx.fillStyle = toCss(withAlpha(parseColor(color), 0.55));
      roundedRectPath(ctx, x - size * 0.12, y - size * 0.86, w + size * 0.24, size * 1.12, size * 0.16);
      ctx.fill();
      clearEffects(ctx);
      break;
    }
    case "box": {
      ctx.fillStyle = toCss(withAlpha(parseColor(color), 0.28));
      roundedRectPath(ctx, x - size * 0.12, y - size * 0.86, w + size * 0.24, size * 1.12, size * 0.16);
      ctx.fill();
      break;
    }
    case "fill":
    default: {
      ctx.fillStyle = toCss(withAlpha(parseColor(color), 0.35 + 0.35 * progress));
      roundedRectPath(ctx, x - size * 0.1, y - size * 0.85, w + size * 0.2, size * 1.1, size * 0.14);
      ctx.fill();
      break;
    }
  }
}

/* =============================== styles =============================== */

function drawStandard(
  ctx: CanvasRenderingContext2D,
  lines: LyricLine[],
  idx: number,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
  drift = 0,
): void {
  const line = lines[idx];
  const lt = lineTiming(line, t, typ);
  const size = typ.fontSize * (env.height / 900);
  const cx = env.width / 2 + typ.posX * env.width;
  const cy = env.height / 2 + typ.posY * env.height - (1 - lt.fadeIn) * size * 0.6 * drift;
  const text = applyTransform(line.text, typ);
  drawStyledText(ctx, text, cx, cy, size, typ, lt.alpha);
}

function drawKaraoke(
  ctx: CanvasRenderingContext2D,
  line: LyricLine,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
): void {
  const lt = lineTiming(line, t, typ);
  if (lt.alpha <= 0.01) return;
  const words = timedWords(line);
  const baseSize = typ.fontSize * (env.height / 900);
  let size = baseSize;
  const spacing = typ.letterSpacing * size;
  const cx = env.width / 2 + typ.posX * env.width;
  const cy = env.height / 2 + typ.posY * env.height;

  ctx.font = fontString(size, typ);
  const texts = words.map((w) => applyTransform(w.text.trim(), typ));
  const widths = texts.map((w) => measuredSpaced(ctx, w, spacing));
  const gaps = words.map(() => ctx.measureText(" ").width);
  let total = widths.reduce((a, b) => a + b, 0) + gaps.slice(0, -1).reduce((a, b) => a + b, 0);
  const maxWidth = env.width * 0.86;
  if (total > maxWidth) {
    size = size * (maxWidth / total);
    ctx.font = fontString(size, typ);
    for (let i = 0; i < words.length; i++) {
      widths[i] = measuredSpaced(ctx, texts[i], typ.letterSpacing * size);
      gaps[i] = ctx.measureText(" ").width;
    }
    total = widths.reduce((a, b) => a + b, 0) + gaps.slice(0, -1).reduce((a, b) => a + b, 0);
  }

  const active = wordProgress(line, t);
  let x = cx - total / 2;
  const baseline = cy;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const wt = texts[i];
    const ww = widths[i];
    const isActive = i === active.index;
    const isPast = w.end <= t;
    const merged: LyricTypography = { ...typ, ...(w.overrides ?? {}) };

    if (isActive) {
      drawWordHighlight(ctx, x, baseline, ww, size, merged, active.progress);
    }
    ctx.font = fontString(size, merged);
    applyGlowEffect(ctx, merged, isActive ? 1.4 : 0.6);
    const wordAlpha = isPast || isActive ? lt.alpha : lt.alpha * merged.inactiveOpacity;
    ctx.globalAlpha = wordAlpha;
    ctx.fillStyle = isActive
      ? merged.highlightColor
      : textFill(ctx, merged, x + ww / 2, baseline, ww);
    drawSpaced(ctx, wt, x, baseline, typ.letterSpacing * size, "left", "fill");
    if (isActive && active.progress > 0 && active.progress < 1) {
      // progressive fill inside the active word
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, baseline - size, ww * active.progress, size * 1.4);
      ctx.clip();
      ctx.fillStyle = merged.highlightColor;
      drawSpaced(ctx, wt, x, baseline, typ.letterSpacing * size, "left", "fill");
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    clearEffects(ctx);
    x += ww + gaps[i];
  }
}

function drawOneWord(
  ctx: CanvasRenderingContext2D,
  line: LyricLine,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
): void {
  const words = timedWords(line);
  if (words.length === 0) return;
  const prog = wordProgress(line, t);
  const w = words[Math.max(0, prog.index)];
  const wordT = clamp(prog.progress, 0, 1);
  const pop = 0.86 + 0.14 * smoothstep(0, 0.22, wordT);
  const size = typ.fontSize * 2.1 * (env.height / 900) * pop;
  const cx = env.width / 2 + typ.posX * env.width;
  const cy = env.height / 2 + typ.posY * env.height;
  const text = applyTransform(w.text.trim(), typ);
  const merged: LyricTypography = { ...typ, ...(w.overrides ?? {}) };
  ctx.font = fontString(size, merged, 800);
  drawStyledText(ctx, text, cx, cy, size, merged, 1, 800);
}

function drawScrolling(
  ctx: CanvasRenderingContext2D,
  lines: LyricLine[],
  idx: number,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
): void {
  const size = typ.fontSize * 0.82 * (env.height / 900);
  const cx = env.width / 2 + typ.posX * env.width;
  const anchorY = env.height / 2 + typ.posY * env.height;
  const pxPerSec = 62 * (env.height / 900) * clamp(typ.animationSpeed, 0.25, 4);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const rel = line.start - t;
    const y = anchorY + rel * pxPerSec;
    if (y < -size * 3 || y > env.height + size * 3) continue;
    const dist = Math.abs(rel);
    const isCurrent = i === idx;
    const fade = clamp(1 - dist / 6, 0, 1);
    const alphaMul = (isCurrent ? 1 : typ.inactiveOpacity) * fade;
    if (alphaMul <= 0.02) continue;
    const scale = isCurrent ? 1.12 : 1;
    const text = applyTransform(line.text, typ);
    drawStyledText(ctx, text, cx, y, size * scale, typ, alphaMul);
  }
}

function drawFadeInOut(
  ctx: CanvasRenderingContext2D,
  lines: LyricLine[],
  idx: number,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
): void {
  const slow: LyricTypography = {
    ...typ,
    transitionDuration: Math.max(typ.transitionDuration * 2, 1.1),
  };
  drawStandard(ctx, lines, idx, t, slow, env, 1.6);
}

function drawTypewriter(
  ctx: CanvasRenderingContext2D,
  line: LyricLine,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
): void {
  const lt = lineTiming(line, t, typ);
  if (lt.alpha <= 0.01 || lt.lineT < 0) return;
  const text = applyTransform(line.text, typ);
  const chars = [...text];
  const revealDuration = Math.min(
    lt.duration * 0.72,
    chars.length * 0.055 * clamp(1 / Math.max(0.1, typ.animationSpeed), 0.2, 5),
  );
  const reveal = clamp(lt.lineT / Math.max(0.15, revealDuration), 0, 1);
  const shown = chars.slice(0, Math.max(1, Math.floor(reveal * chars.length))).join("");

  const size = typ.fontSize * (env.height / 900);
  const cx = env.width / 2 + typ.posX * env.width;
  const cy = env.height / 2 + typ.posY * env.height;
  ctx.textAlign = typ.align;
  drawStyledText(ctx, shown, cx, cy, size, typ, lt.alpha);

  if (reveal < 1) {
    ctx.font = fontString(size, typ);
    const w = ctx.measureText(shown).width;
    const caretX = typ.align === "center" ? cx + w / 2 + size * 0.12 : cx + w + size * 0.12;
    const blink = Math.sin(env.time * 9) > -0.2 ? 1 : 0.15;
    ctx.fillStyle = toCss(withAlpha(parseColor(typ.textColor), blink * lt.alpha));
    ctx.fillRect(caretX, cy - size * 0.78, size * 0.07, size * 0.9);
  }
}

function drawCinematic(
  ctx: CanvasRenderingContext2D,
  line: LyricLine,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
): void {
  const lt = lineTiming(line, t, typ);
  if (lt.alpha <= 0.01) return;
  const slow: LyricTypography = {
    ...typ,
    textTransform: "uppercase",
    letterSpacing: Math.max(typ.letterSpacing, 0.16),
    fontWeight: 600,
  };
  const size = typ.fontSize * 1.18 * (env.height / 900);
  const zoom = 1 + clamp(lt.lineT / Math.max(0.3, lt.duration), 0, 1) * 0.06;
  const cx = env.width / 2 + typ.posX * env.width;
  const cy = env.height / 2 + typ.posY * env.height;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);
  ctx.textAlign = slow.align;
  const text = applyTransform(line.text, "uppercase");
  ctx.font = fontString(size, slow);
  const maxWidth = env.width * 0.82;
  const wrapped = ctx.measureText(text).width > maxWidth ? wrapText(ctx, text, maxWidth) : [text];
  const lineH = size * slow.lineHeight;
  const startY = cy - ((wrapped.length - 1) * lineH) / 2;
  wrapped.forEach((w, i) => {
    drawStyledText(ctx, w, cx, startY + i * lineH, size, slow, lt.alpha);
  });
  ctx.restore();
}

function drawKinetic(
  ctx: CanvasRenderingContext2D,
  line: LyricLine,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
): void {
  const lt = lineTiming(line, t, typ);
  if (lt.alpha <= 0.01) return;
  const words = timedWords(line);
  const size = typ.fontSize * (env.height / 900);
  const cx = env.width / 2 + typ.posX * env.width;
  const cy = env.height / 2 + typ.posY * env.height;
  const spacing = typ.letterSpacing * size;

  ctx.font = fontString(size, typ);
  const gap = ctx.measureText(" ").width;
  const texts = words.map((w) => applyTransform(w.text.trim(), typ));
  const widths = texts.map((w) => measuredSpaced(ctx, w, spacing));
  const total = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  let x = cx - total / 2;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const appear = smoothstep(0, Math.max(0.12, typ.transitionDuration * 0.6), t - w.start);
    if (appear <= 0.001) {
      x += widths[i] + gap;
      continue;
    }
    const bounce = 0.72 + 0.28 * appear;
    const rot = (1 - appear) * (i % 2 === 0 ? -0.14 : 0.14);
    const merged: LyricTypography = { ...typ, ...(w.overrides ?? {}) };
    ctx.save();
    const wordCx = x + widths[i] / 2;
    const wordCy = cy - size * 0.36;
    ctx.translate(wordCx, wordCy);
    ctx.rotate(rot * clamp(typ.animationSpeed, 0.25, 3));
    ctx.scale(bounce, bounce);
    ctx.translate(-wordCx, -wordCy);
    ctx.globalAlpha = lt.alpha;
    ctx.font = fontString(size, merged);
    const isActive = t >= w.start && t <= w.end;
    applyGlowEffect(ctx, merged, isActive ? 1.6 : 0.5);
    ctx.fillStyle = isActive ? merged.highlightColor : textFill(ctx, merged, wordCx, cy, widths[i]);
    drawSpaced(ctx, texts[i], x, cy, spacing, "left", "fill");
    clearEffects(ctx);
    ctx.globalAlpha = 1;
    ctx.restore();
    x += widths[i] + gap;
  }
}

function drawCurrentAndNext(
  ctx: CanvasRenderingContext2D,
  lines: LyricLine[],
  idx: number,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
): void {
  const current = lines[idx];
  const lt = lineTiming(current, t, typ);
  const size = typ.fontSize * (env.height / 900);
  const cx = env.width / 2 + typ.posX * env.width;
  const cy = env.height / 2 + typ.posY * env.height;

  const prev = lines[idx - 1];
  if (prev) {
    drawStyledText(
      ctx,
      applyTransform(prev.text, typ),
      cx,
      cy - size * 1.28,
      size * 0.62,
      { ...typ, align: "center" },
      lt.alpha * typ.inactiveOpacity * 0.7,
    );
  }
  drawStyledText(ctx, applyTransform(current.text, typ), cx, cy, size, typ, lt.alpha);

  const next = lines[idx + 1];
  if (next) {
    drawStyledText(
      ctx,
      applyTransform(next.text, typ),
      cx,
      cy + size * 1.32,
      size * 0.72,
      { ...typ, align: "center" },
      lt.alpha * typ.inactiveOpacity,
    );
  }
}

function drawAudioReactive(
  ctx: CanvasRenderingContext2D,
  line: LyricLine,
  t: number,
  typ: LyricTypography,
  env: RenderEnv,
  frame: AnalysisFrame,
): void {
  const lt = lineTiming(line, t, typ);
  if (lt.alpha <= 0.01) return;
  const reactive: LyricTypography = {
    ...typ,
    glow: Math.min(1, typ.glow + frame.energy * 0.4),
  };
  const pulse = 1 + frame.bass * 0.05 + env.beat * 0.045;
  const size = typ.fontSize * (env.height / 900) * pulse;
  const cx = env.width / 2 + typ.posX * env.width;
  const cy = env.height / 2 + typ.posY * env.height;

  const words = timedWords(line);
  const prog = wordProgress(line, t);
  ctx.font = fontString(size, reactive);
  const spacing = reactive.letterSpacing * size;
  const texts = words.map((w) => applyTransform(w.text.trim(), reactive));
  const widths = texts.map((w) => measuredSpaced(ctx, w, spacing));
  const gap = ctx.measureText(" ").width;
  const total = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  let x = cx - total / 2;
  for (let i = 0; i < words.length; i++) {
    const isActive = i === prog.index;
    const merged: LyricTypography = { ...reactive, ...(words[i].overrides ?? {}) };
    ctx.font = fontString(size, merged);
    applyGlowEffect(ctx, merged, isActive ? 2.2 : 0.7);
    ctx.globalAlpha = isActive ? lt.alpha : lt.alpha * merged.inactiveOpacity;
    ctx.fillStyle = isActive
      ? merged.highlightColor
      : textFill(ctx, merged, x + widths[i] / 2, cy, widths[i]);
    drawSpaced(ctx, texts[i], x, cy, spacing, "left", "fill");
    ctx.globalAlpha = 1;
    clearEffects(ctx);
    x += widths[i] + gap;
  }

  // sparkles around the text driven by treble
  const sparkCount = Math.round(10 + frame.treble * 32);
  for (let i = 0; i < sparkCount; i++) {
    const sx = cx + (hash01(i * 3 + Math.floor(env.time * 6)) - 0.5) * total * 1.15;
    const sy = cy + (hash01(i * 7 + Math.floor(env.time * 6)) - 0.5) * size * 2.1;
    const tw = 0.25 + 0.75 * hash01(i * 11 + Math.floor(env.time * 10));
    ctx.fillStyle = toCss(withAlpha(parseColor(reactive.highlightColor), tw * lt.alpha));
    ctx.beginPath();
    ctx.arc(sx, sy, 1 + hash01(i * 13) * 2.6 * (1 + frame.treble), 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ============================== entry =============================== */

/** Draw the lyric layer for the current playback time. */
export function drawLyrics(
  ctx: CanvasRenderingContext2D,
  frame: AnalysisFrame,
  lyrics: LyricsState,
  env: RenderEnv,
): void {
  const lines = lyrics.lines;
  if (lines.length === 0) return;
  const t = frame.time;
  const idx = activeLineIndex(lines, t, lyrics.globalOffset);
  const baseTyp = lyrics.typography;

  ctx.save();
  ctx.textAlign = baseTyp.align;
  ctx.textBaseline = "alphabetic";

  if (lyrics.style === "scrolling") {
    drawScrolling(ctx, lines, Math.max(0, idx), t, baseTyp, env);
    ctx.restore();
    return;
  }

  if (idx < 0) {
    ctx.restore();
    return;
  }
  const line = lines[idx];
  const typ: LyricTypography = { ...baseTyp, ...(line.overrides ?? {}) };

  switch (lyrics.style) {
    case "karaoke-highlight":
      drawKaraoke(ctx, line, t, typ, env);
      break;
    case "one-word":
      drawOneWord(ctx, line, t, typ, env);
      break;
    case "fade-in-out":
      drawFadeInOut(ctx, lines, idx, t, typ, env);
      break;
    case "typewriter":
      drawTypewriter(ctx, line, t, typ, env);
      break;
    case "cinematic":
      drawCinematic(ctx, line, t, typ, env);
      break;
    case "kinetic-words":
      drawKinetic(ctx, line, t, typ, env);
      break;
    case "current-and-next":
      drawCurrentAndNext(ctx, lines, idx, t, typ, env);
      break;
    case "audio-reactive":
      drawAudioReactive(ctx, line, t, typ, env, frame);
      break;
    case "standard-centered":
    default:
      drawStandard(ctx, lines, idx, t, typ, env);
      break;
  }
  ctx.restore();
}
