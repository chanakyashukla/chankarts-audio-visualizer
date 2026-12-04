// Artwork Composition Studio: ten artistic ways to combine album artwork
// with the audio visualizer, plus the independent logo overlay layer.

import type {
  AnalysisFrame,
  ArtworkSettings,
  ArtworkStyleId,
  LogoSettings,
  RenderEnv,
} from "../types";
import { clamp, parseColor, toCss } from "../utils/color";
import { blendComposite } from "./defaults";
import { alpha, barValues, hash01, roundedRectPath } from "../visualizers/engine/helpers";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ArtworkComposition {
  id: ArtworkStyleId;
  name: string;
  description: string;
  /** Drawn after the background, before the visualizer layer. */
  before?(
    ctx: CanvasRenderingContext2D,
    frame: AnalysisFrame,
    art: ArtworkSettings,
    image: HTMLImageElement | null,
    env: RenderEnv,
  ): void;
  /** Optional clip region for the visualizer layer (centred coords). */
  region?(env: RenderEnv): Rect | null;
  /** Drawn after the visualizer layer. */
  after?(
    ctx: CanvasRenderingContext2D,
    frame: AnalysisFrame,
    art: ArtworkSettings,
    image: HTMLImageElement | null,
    env: RenderEnv,
  ): void;
}

/* ----------------------------- helpers ----------------------------- */

/** Neutral sensitivity settings for barValues inside artwork compositions. */
const NEUTRAL_SENS = {
  bassSensitivity: 1,
  midSensitivity: 1,
  trebleSensitivity: 1,
} as unknown as Parameters<typeof barValues>[1];

/** Cover-fit source rect with crop zoom + offset. */
function sourceRect(
  img: HTMLImageElement,
  destW: number,
  destH: number,
  art: ArtworkSettings,
): { sx: number; sy: number; sw: number; sh: number } {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const cover = Math.max(destW / iw, destH / ih);
  const sw = (destW / cover) / art.cropZoom;
  const sh = (destH / cover) / art.cropZoom;
  const sx = clamp((iw - sw) / 2 + (art.cropX * (iw - sw)) / 2, 0, Math.max(0, iw - sw));
  const sy = clamp((ih - sh) / 2 + (art.cropY * (ih - sh)) / 2, 0, Math.max(0, ih - sh));
  return { sx, sy, sw, sh };
}

let scratch: HTMLCanvasElement | null = null;
function scratchCanvas(w: number, h: number): HTMLCanvasElement {
  if (!scratch) scratch = document.createElement("canvas");
  scratch.width = Math.max(2, w);
  scratch.height = Math.max(2, h);
  return scratch;
}

/** Draw an image covering the full canvas with a cheap scale-down blur. */
export function drawCoverFull(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  env: RenderEnv,
  art: ArtworkSettings,
  blur: number,
  overdraw = 1.06,
): void {
  const w = env.width * overdraw;
  const h = env.height * overdraw;
  const src = sourceRect(img, w, h, art);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (blur > 0.5) {
    const sw = Math.max(8, Math.round(96 / (1 + blur / 6)));
    const sh = Math.max(8, Math.round((sw * h) / w));
    const off = scratchCanvas(sw, sh);
    const octx = off.getContext("2d");
    if (octx) {
      octx.drawImage(img, src.sx, src.sy, src.sw, src.sh, 0, 0, sw, sh);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, sw, sh, -w / 2, -h / 2, w, h);
      return;
    }
  }
  ctx.drawImage(img, src.sx, src.sy, src.sw, src.sh, -w / 2, -h / 2, w, h);
}

interface CardOptions {
  /** Apply mask + border + effects (default true). */
  effects?: boolean;
  scalePulse?: number;
}

/** Draw the cover as a centred card with crop, mask, border, glow, shadow. */
export function drawArtworkCard(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  art: ArtworkSettings,
  _env: RenderEnv,
  rect: Rect,
  options: CardOptions = {},
): void {
  const effects = options.effects !== false;
  const pulse = options.scalePulse ?? 1;
  const w = rect.w * pulse;
  const h = rect.h * pulse;
  const x = rect.x - w / 2;
  const y = rect.y - h / 2;

  ctx.save();
  ctx.globalAlpha = art.opacity;
  ctx.globalCompositeOperation = blendComposite(art.blend);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (effects && (art.shadow > 0.001 || art.glow > 0.001)) {
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = art.shadow * 14;
    ctx.shadowBlur = Math.max(art.shadow * 42, art.glow * 56);
    ctx.shadowColor =
      art.glow > 0.001
        ? toCss({ ...parseColor(art.borderColor), a: 0.55 })
        : "rgba(0,0,0,0.6)";
  }

  // mask path
  ctx.beginPath();
  if (art.circularMask) {
    ctx.arc(rect.x, rect.y, Math.min(w, h) / 2, 0, Math.PI * 2);
    ctx.closePath();
  } else {
    roundedRectPath(ctx, x, y, w, h, art.cornerRadius * Math.min(w, h));
  }
  ctx.save();
  ctx.clip();
  const src = sourceRect(img, w, h, art);
  if (art.blur > 0.5) {
    const off = scratchCanvas(Math.max(8, Math.round(w / (2 + art.blur / 4))), Math.max(8, Math.round(h / (2 + art.blur / 4))));
    const octx = off.getContext("2d");
    if (octx) {
      octx.drawImage(img, src.sx, src.sy, src.sw, src.sh, 0, 0, off.width, off.height);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, off.width, off.height, x, y, w, h);
    }
  } else {
    ctx.drawImage(img, src.sx, src.sy, src.sw, src.sh, x, y, w, h);
  }
  ctx.restore();

  if (effects && art.border > 0.01) {
    ctx.shadowColor = "transparent";
    ctx.lineWidth = art.border;
    ctx.strokeStyle = art.borderColor;
    if (art.circularMask) {
      ctx.beginPath();
      ctx.arc(rect.x, rect.y, Math.min(w, h) / 2 - art.border / 2, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      roundedRectPath(ctx, x + art.border / 2, y + art.border / 2, w - art.border, h - art.border, art.cornerRadius * Math.min(w, h));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function imageRect(art: ArtworkSettings, env: RenderEnv, sizeFactor: number): Rect {
  const minDim = Math.min(env.width, env.height);
  const size = minDim * sizeFactor * art.scale;
  return {
    x: art.posX * env.width + Math.sin(env.time * 0.4) * art.parallax * minDim * 0.012,
    y: art.posY * env.height + Math.cos(env.time * 0.32) * art.parallax * minDim * 0.01,
    w: size,
    h: size,
  };
}

function placeholderCard(ctx: CanvasRenderingContext2D, _env: RenderEnv, rect: Rect): void {
  const grad = ctx.createLinearGradient(rect.x - rect.w / 2, rect.y - rect.h / 2, rect.x + rect.w / 2, rect.y + rect.h / 2);
  grad.addColorStop(0, "rgba(122,92,255,0.35)");
  grad.addColorStop(1, "rgba(0,229,255,0.2)");
  ctx.fillStyle = grad;
  roundedRectPath(ctx, rect.x - rect.w / 2, rect.y - rect.h / 2, rect.w, rect.h, rect.w * 0.04);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `${rect.w * 0.14}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("♪", rect.x, rect.y);
}

/* --------------------------- compositions --------------------------- */

const fullBackground: ArtworkComposition = {
  id: "full-background",
  name: "Full Background",
  description: "Artwork fills the canvas with a dark overlay and the visualizer on top.",
  before(ctx, frame, art, image, env) {
    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    if (image && image.complete && image.naturalWidth > 0) {
      ctx.globalAlpha = art.opacity;
      drawCoverFull(ctx, image, env, art, art.backgroundBlur * 0.5);
    } else {
      ctx.fillStyle = "#12152a";
      ctx.fillRect(-env.width / 2, -env.height / 2, env.width, env.height);
    }
    ctx.restore();
    ctx.fillStyle = `rgba(0,0,0,${art.backgroundDim})`;
    ctx.fillRect(0, 0, env.width, env.height);
    void frame;
  },
};

const blurredCenter: ArtworkComposition = {
  id: "blurred-center",
  name: "Blurred + Centre",
  description: "Blurred artwork fills the background; a sharp cover floats centre stage.",
  before(ctx, frame, art, image, env) {
    if (image && image.complete && image.naturalWidth > 0) {
      ctx.save();
      ctx.translate(env.width / 2, env.height / 2);
      ctx.globalAlpha = clamp(0.85 - art.backgroundDim * 0.5, 0.2, 1);
      drawCoverFull(ctx, image, env, art, Math.max(6, art.backgroundBlur), 1.15);
      ctx.restore();
    }
    ctx.fillStyle = `rgba(5,6,14,${clamp(0.25 + art.backgroundDim * 0.6, 0, 0.95)})`;
    ctx.fillRect(0, 0, env.width, env.height);
    void frame;
  },
  after(ctx, frame, art, image, env) {
    const rect = imageRect(art, env, 0.52);
    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    const pulse = art.audioReactive ? 1 + frame.beat.pulse * 0.025 + frame.bass * 0.015 : 1;
    if (image && image.complete && image.naturalWidth > 0) {
      drawArtworkCard(ctx, image, art, env, rect, { scalePulse: pulse });
    } else {
      placeholderCard(ctx, env, rect);
    }
    ctx.restore();
  },
};

const circularVinyl: ArtworkComposition = {
  id: "circular-vinyl",
  name: "Circular Vinyl",
  description: "The artwork spins as a vinyl record with a reactive circular spectrum.",
  after(ctx, frame, art, image, env) {
    const minDim = Math.min(env.width, env.height);
    const R = minDim * 0.3 * art.scale * (art.audioReactive ? 1 + frame.beat.pulse * 0.02 : 1);
    const cx = art.posX * env.width;
    const cy = art.posY * env.height;
    const spin = env.time * 0.45;

    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    // disc base
    ctx.fillStyle = "#0a0b10";
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.04, 0, Math.PI * 2);
    ctx.fill();

    if (image && image.complete && image.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = art.opacity;
      ctx.rotate(spin * 0.25);
      const src = sourceRect(image, R * 2, R * 2, art);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, src.sx, src.sy, src.sw, src.sh, cx - R, cy - R, R * 2, R * 2);
      ctx.restore();
    } else {
      placeholderCard(ctx, env, { x: cx, y: cy, w: R * 1.8, h: R * 1.8 });
    }

    // grooves
    for (let i = 0; i < 14; i++) {
      const r = R * (0.42 + (i / 14) * 0.55);
      ctx.strokeStyle = `rgba(255,255,255,${0.04 + 0.04 * Math.sin(spin * 2 + i)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // spindle
    ctx.fillStyle = "rgba(240,240,255,0.85)";
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.06, 0, Math.PI * 2);
    ctx.fill();

    // reactive spectrum ring
    const n = 72;
    const values = barValues(frame, NEUTRAL_SENS, n);
    ctx.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - spin * 0.4;
      const v = values[i];
      const r0 = R * 1.12;
      const r1 = r0 + v * minDim * 0.14;
      ctx.strokeStyle = `hsla(${(i / n) * 200 + 190}, 85%, 62%, ${0.35 + v * 0.6})`;
      ctx.lineWidth = minDim * 0.005;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  },
};

const reactiveFrame: ArtworkComposition = {
  id: "reactive-frame",
  name: "Reactive Frame",
  description: "The cover sits in a frame whose glow pulses with the music.",
  after(ctx, frame, art, image, env) {
    const rect = imageRect(art, env, 0.55);
    const pulse = art.audioReactive ? 1 + frame.beat.pulse * 0.03 : 1;
    const w = rect.w * pulse;
    const h = rect.h * pulse;
    const x = rect.x - w / 2;
    const y = rect.y - h / 2;

    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    if (image && image.complete && image.naturalWidth > 0) {
      drawArtworkCard(ctx, image, art, env, rect, { scalePulse: pulse });
    } else {
      placeholderCard(ctx, env, rect);
    }

    // reactive frame with corner brackets
    const energy = frame.energy * (art.audioReactive ? 1 : 0.3);
    ctx.strokeStyle = alpha(art.borderColor, 0.6 + energy * 0.4);
    ctx.lineWidth = Math.max(2, w * 0.008);
    ctx.shadowColor = art.borderColor;
    ctx.shadowBlur = (art.glow * 40 + energy * 55) * 1.2;
    roundedRectPath(ctx, x - w * 0.055, y - h * 0.055, w * 1.11, h * 1.11, w * 0.05);
    ctx.stroke();
    const b = w * 0.16;
    ctx.lineWidth = Math.max(3, w * 0.014);
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const bx = rect.x + (sx * (w * 1.11)) / 2;
      const by = rect.y + (sy * (h * 1.11)) / 2;
      ctx.beginPath();
      ctx.moveTo(bx - sx * b, by);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx, by - sy * b);
      ctx.stroke();
    }
    ctx.restore();
  },
};

const radialSpectrum: ArtworkComposition = {
  id: "radial-spectrum",
  name: "Artwork + Radial Spectrum",
  description: "Album cover in the middle, spectrum rings all around it.",
  after(ctx, frame, art, image, env) {
    const rect = imageRect(art, env, 0.42);
    const R = Math.min(rect.w, rect.h) / 2;
    const cx = rect.x;
    const cy = rect.y;
    const n = 96;
    const values = barValues(frame, NEUTRAL_SENS, n);

    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    // rings of bars outside the cover
    for (let ring = 0; ring < 2; ring++) {
      const offset = ring * 0.06;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + env.time * (ring === 0 ? 0.08 : -0.05);
        const v = ring === 0 ? values[i] : values[(i + 24) % n];
        const r0 = R * (1.12 + offset);
        const r1 = r0 + v * Math.min(env.width, env.height) * (ring === 0 ? 0.16 : 0.09);
        ctx.strokeStyle = `hsla(${(i / n) * 160 + 200}, 80%, ${ring === 0 ? 62 : 48}%, ${0.3 + v * 0.55})`;
        ctx.lineWidth = ring === 0 ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    const pulse = art.audioReactive ? 1 + frame.beat.pulse * 0.025 : 1;
    if (image && image.complete && image.naturalWidth > 0) {
      const art2 = { ...art, circularMask: true, border: Math.max(art.border, 3), glow: Math.max(art.glow, 0.5) };
      drawArtworkCard(ctx, image, art2, env, rect, { scalePulse: pulse });
    } else {
      placeholderCard(ctx, env, rect);
    }
    ctx.restore();
  },
};

const floatingArtwork: ArtworkComposition = {
  id: "floating",
  name: "Floating Artwork",
  description: "The cover floats in a cinematic space with light streaks and particles.",
  before(ctx, frame, art, image, env) {
    void frame;
    void art;
    void image;
    // cinematic haze band
    const grad = ctx.createLinearGradient(0, 0, 0, env.height);
    grad.addColorStop(0, "rgba(10,12,28,0)");
    grad.addColorStop(0.5, "rgba(30,26,72,0.22)");
    grad.addColorStop(1, "rgba(10,12,28,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, env.width, env.height);
  },
  after(ctx, frame, art, image, env) {
    const minDim = Math.min(env.width, env.height);
    const rect = imageRect(art, env, 0.5);
    const bob = Math.sin(env.time * 0.8) * minDim * 0.012 * (0.4 + art.parallax);
    rect.y += bob;
    const pulse = art.audioReactive ? 1 + frame.beat.pulse * 0.03 + frame.bass * 0.012 : 1;

    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    // rotating light streaks
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 6; i++) {
      const a = env.time * 0.12 + (i / 6) * Math.PI * 2;
      const len = minDim * (0.5 + 0.14 * Math.sin(env.time * 0.6 + i));
      const g2 = ctx.createLinearGradient(rect.x, rect.y, rect.x + Math.cos(a) * len, rect.y + Math.sin(a) * len);
      g2.addColorStop(0, "rgba(122,92,255,0.16)");
      g2.addColorStop(1, "rgba(122,92,255,0)");
      ctx.fillStyle = g2;
      ctx.save();
      ctx.translate(rect.x, rect.y);
      ctx.rotate(a);
      ctx.fillRect(0, -minDim * 0.012, len, minDim * 0.024);
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";

    if (image && image.complete && image.naturalWidth > 0) {
      drawArtworkCard(ctx, image, art, env, rect, { scalePulse: pulse });
    } else {
      placeholderCard(ctx, env, rect);
    }

    // floating particles
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 46; i++) {
      const t = (env.time * 0.05 * (0.5 + art.parallax) + hash01(i * 3)) % 1;
      const x = (hash01(i * 5 + 2) - 0.5) * env.width * 0.95;
      const y = env.height / 2 - t * env.height * 0.95;
      const tw = (1 - t) * (0.25 + 0.75 * hash01(i * 7)) * (0.5 + frame.energy * 0.8);
      ctx.fillStyle = `rgba(180,200,255,${tw * art.opacity})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + hash01(i * 11) * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // waveform strip beneath
    const wave = frame.waveform;
    ctx.strokeStyle = "rgba(0,229,255,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const wy = rect.y + rect.h * 0.72;
    for (let i = 0; i < 128; i++) {
      const x = rect.x - rect.w / 2 + (i / 127) * rect.w;
      const v = wave[Math.floor((i / 128) * wave.length)] ?? 0;
      const y = wy + v * minDim * 0.045;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  },
};

const artLandscape: ArtworkComposition = {
  id: "art-landscape",
  name: "Artwork + Landscape",
  description: "Artwork hovering over a 3D-style frequency landscape.",
  after(ctx, frame, art, image, env) {
    const minDim = Math.min(env.width, env.height);
    const rect = imageRect(art, env, 0.38);
    rect.y -= env.height * 0.12;

    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);

    // perspective frequency landscape along the bottom
    const rows = 12;
    const cols = 34;
    const values = barValues(frame, NEUTRAL_SENS, cols);
    for (let r = 0; r < rows; r++) {
      const depth = r / rows;
      const persp = Math.pow(depth, 1.6);
      const spread = 0.5 + persp * 1.15;
      const baseY = env.height * 0.42 - persp * env.height * 0.34;
      ctx.strokeStyle = `rgba(0,229,255,${0.08 + (1 - depth) * 0.3})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const x = ((c / cols) - 0.5) * env.width * spread;
        const lift = values[c % cols] * minDim * 0.1 * (1 - persp * 0.6);
        const y = baseY - lift;
        if (c === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const pulse = art.audioReactive ? 1 + frame.beat.pulse * 0.02 : 1;
    if (image && image.complete && image.naturalWidth > 0) {
      drawArtworkCard(ctx, image, art, env, rect, { scalePulse: pulse });
      // reflection
      ctx.save();
      ctx.globalAlpha = 0.16 * art.opacity;
      ctx.scale(1, -0.42);
      const src = sourceRect(image, rect.w, rect.h, art);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, src.sx, src.sy, src.sw, src.sh, rect.x - rect.w / 2, -(rect.y + rect.h * 0.95), rect.w, rect.h);
      ctx.restore();
    } else {
      placeholderCard(ctx, env, rect);
    }
    ctx.restore();
  },
};

const splitComposition: ArtworkComposition = {
  id: "split",
  name: "Split Composition",
  description: "Artwork on one side, the visualizer on the other.",
  before(ctx, frame, art, image, env) {
    void frame;
    const vertical = env.height > env.width;
    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    if (image && image.complete && image.naturalWidth > 0) {
      const bandW = vertical ? env.width : env.width * 0.46;
      const bandH = vertical ? env.height * 0.46 : env.height;
      const x = vertical ? -env.width / 2 : -env.width / 2;
      const y = vertical ? -env.height / 2 : -env.height / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, bandW, bandH);
      ctx.clip();
      ctx.globalAlpha = art.opacity;
      const src = sourceRect(image, bandW, bandH, art);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, src.sx, src.sy, src.sw, src.sh, x, y, bandW, bandH);
      ctx.restore();
      // soft fade edge
      const grad = vertical
        ? ctx.createLinearGradient(0, y + bandH * 0.72, 0, y + bandH)
        : ctx.createLinearGradient(x + bandW * 0.72, 0, x + bandW, 0);
      grad.addColorStop(0, "rgba(5,6,14,0)");
      grad.addColorStop(1, "rgba(5,6,14,0.92)");
      ctx.fillStyle = grad;
      if (vertical) ctx.fillRect(x, y + bandH * 0.72, bandW, bandH * 0.28);
      else ctx.fillRect(x + bandW * 0.72, y, bandW * 0.28, bandH);
    } else {
      ctx.fillStyle = "rgba(122,92,255,0.12)";
      const bandW = vertical ? env.width : env.width * 0.46;
      const bandH = vertical ? env.height * 0.46 : env.height;
      ctx.fillRect(-env.width / 2, -env.height / 2, bandW, bandH);
    }
    ctx.restore();
    // dim for readability
    ctx.fillStyle = `rgba(5,6,14,${art.backgroundDim * 0.5})`;
    ctx.fillRect(0, 0, env.width, env.height);
  },
  region(env) {
    const vertical = env.height > env.width;
    // region in centred coords
    return vertical
      ? { x: -env.width / 2, y: -env.height * 0.04, w: env.width, h: env.height * 0.54 }
      : { x: -env.width * 0.02, y: -env.height / 2, w: env.width * 0.52, h: env.height };
  },
};

const audioReactiveArt: ArtworkComposition = {
  id: "audio-reactive",
  name: "Audio-Reactive Artwork",
  description: "The cover scales, splits and lights up with bass and beats.",
  after(ctx, frame, art, image, env) {
    const rect = imageRect(art, env, 0.5);
    const pulse = art.audioReactive
      ? 1 + frame.beat.pulse * 0.06 + frame.bass * 0.045 * (0.5 + frame.rms)
      : 1;
    const split = art.audioReactive ? frame.energy * 9 + frame.beat.pulse * 6 : 0;

    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    if (image && image.complete && image.naturalWidth > 0) {
      if (split > 0.5) {
        ctx.globalCompositeOperation = "lighter";
        for (const [dx, color] of [
          [-split, "rgba(255,40,90,0.55)"],
          [split, "rgba(40,220,255,0.55)"],
        ] as [number, string][]) {
          ctx.save();
          ctx.translate(dx, 0);
          ctx.globalAlpha = art.opacity;
          const r2 = { ...rect, x: rect.x };
          drawArtworkCard(ctx, image, { ...art, borderColor: color, border: 0 }, env, r2, { scalePulse: pulse });
          ctx.restore();
        }
        ctx.globalCompositeOperation = "source-over";
      }
      drawArtworkCard(ctx, image, art, env, rect, { scalePulse: pulse });
    } else {
      placeholderCard(ctx, env, rect);
    }

    // light pulse overlay
    if (art.audioReactive && frame.beat.pulse > 0.01) {
      const w = rect.w * pulse;
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(rect.x, rect.y, 0, rect.x, rect.y, w);
      g.addColorStop(0, `rgba(255,255,255,${frame.beat.pulse * 0.16})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(rect.x - w, rect.y - w, w * 2, w * 2);
    }
    ctx.restore();
  },
};

const atmosphericArt: ArtworkComposition = {
  id: "atmospheric",
  name: "Atmospheric",
  description: "Artwork blended into flowing energy, fog and colour-reactive haze.",
  before(ctx, frame, art, image, env) {
    if (image && image.complete && image.naturalWidth > 0) {
      ctx.save();
      ctx.translate(env.width / 2, env.height / 2);
      ctx.globalAlpha = clamp(0.55 + frame.energy * 0.3, 0, 1) * art.opacity;
      ctx.globalCompositeOperation = blendComposite(art.blend === "normal" ? "soft-light" : art.blend);
      drawCoverFull(ctx, image, env, art, Math.max(10, art.backgroundBlur), 1.1);
      ctx.restore();
    }
    // colour fog using palette or fallbacks
    const colors = art.palette.length >= 2 ? art.palette : ["#7a5cff", "#00e5ff", "#ff2d95"];
    for (let i = 0; i < 3; i++) {
      const t = env.time * 0.12 + i * 2.1;
      const cx = (Math.sin(t) * 0.3 + (i - 1) * 0.22) * env.width;
      const cy = (Math.cos(t * 0.8) * 0.24) * env.height;
      const r = Math.min(env.width, env.height) * (0.45 + 0.12 * Math.sin(t * 1.3));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, alpha(colors[i % colors.length], 0.1 + frame.energy * 0.12));
      g.addColorStop(1, alpha(colors[i % colors.length], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, env.width, env.height);
    }
  },
  after(ctx, frame, art, image, env) {
    const rect = imageRect(art, env, 0.34);
    const pulse = art.audioReactive ? 1 + frame.beat.pulse * 0.03 : 1;

    ctx.save();
    ctx.translate(env.width / 2, env.height / 2);
    // flowing energy ribbons
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 4; i++) {
      const t = env.time * 0.5 + i * 1.7;
      ctx.strokeStyle = `rgba(122,92,255,${0.1 + 0.1 * Math.sin(t)})`;
      ctx.lineWidth = 2 + 3 * (0.5 + 0.5 * Math.sin(t * 1.2));
      ctx.beginPath();
      for (let k = 0; k <= 40; k++) {
        const x = -env.width / 2 + (k / 40) * env.width;
        const y =
          Math.sin(k * 0.22 + t) * env.height * 0.13 +
          Math.cos(k * 0.11 - t * 0.7) * env.height * 0.07 +
          (i - 1.5) * env.height * 0.1;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";

    if (image && image.complete && image.naturalWidth > 0) {
      drawArtworkCard(ctx, image, { ...art, glow: Math.max(art.glow, 0.6) }, env, rect, { scalePulse: pulse });
    } else {
      placeholderCard(ctx, env, rect);
    }
    ctx.restore();
  },
};

const COMPOSITIONS: ArtworkComposition[] = [
  fullBackground,
  blurredCenter,
  circularVinyl,
  reactiveFrame,
  radialSpectrum,
  floatingArtwork,
  artLandscape,
  splitComposition,
  audioReactiveArt,
  atmosphericArt,
];

const byId = new Map(COMPOSITIONS.map((c) => [c.id, c]));

export function artworkComposition(id: ArtworkStyleId): ArtworkComposition {
  return byId.get(id) ?? blurredCenter;
}

export function allArtworkCompositions(): ArtworkComposition[] {
  return COMPOSITIONS;
}

/* ------------------------------ logo ------------------------------- */

/** Draw the independent logo/branding overlay layer. */
export function drawLogoLayer(
  ctx: CanvasRenderingContext2D,
  logo: LogoSettings,
  image: HTMLImageElement | null,
  env: RenderEnv,
): void {
  if (!logo.enabled || !image || !image.complete || image.naturalWidth === 0) return;
  const scaleRef = env.height / 1080;
  const h = logo.size * scaleRef;
  const w = (image.naturalWidth / image.naturalHeight) * h;
  const margin = logo.margin * scaleRef;
  const x =
    logo.corner.endsWith("left")
      ? margin
      : logo.corner.endsWith("right")
        ? env.width - margin - w
        : (env.width - w) / 2;
  const y = logo.corner.startsWith("top") ? margin : env.height - margin - h;

  ctx.save();
  ctx.globalAlpha = logo.opacity;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (logo.shadow > 0.001 || logo.glow > 0.001) {
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = logo.shadow * 6;
    ctx.shadowBlur = Math.max(logo.shadow * 22, logo.glow * 34);
    ctx.shadowColor = logo.glow > 0.001 ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.6)";
  }
  ctx.drawImage(image, x, y, w, h);
  ctx.restore();
}
