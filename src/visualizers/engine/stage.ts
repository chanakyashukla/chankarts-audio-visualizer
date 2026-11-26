// Stage renderer: composes background, visualizer, lyric and overlay layers.
// Visualizers render into an offscreen layer so bloom/blur can be applied
// without `ctx.filter` (unavailable in older WebViews).

import type {
  AnalysisFrame,
  ArtworkSettings,
  LogoSettings,
  LyricsState,
  RenderEnv,
  StageMedia,
  TextComposition,
  Visualizer,
  VisualizerSettings,
} from "../../types";
import { parseColor, toCss } from "../../utils/color";
import { alpha, roundedRectPath } from "./helpers";
import { artworkComposition, drawLogoLayer } from "../../artwork/compositions";
import { drawEntitlementWatermark } from "../../licensing/watermark";
import { drawTitleArtist } from "../../typography/render";

export type LyricDrawFn = (
  ctx: CanvasRenderingContext2D,
  frame: AnalysisFrame,
  lyrics: LyricsState,
  env: RenderEnv,
) => void;

export type { StageMedia };

export interface StageContent {
  visualizer: Visualizer | null;
  visState: unknown;
  settings: VisualizerSettings;
  artwork: ArtworkSettings;
  logo: LogoSettings;
  text: TextComposition;
  lyrics: LyricsState | null;
  lyricRenderer: LyricDrawFn | null;
  media: StageMedia;
}

/* --------------------------- background --------------------------- */

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  settings: VisualizerSettings,
  media: StageMedia,
  width: number,
  height: number,
): void {
  const bg = settings.background;
  switch (bg.type) {
    case "none":
      break;
    case "solid": {
      ctx.fillStyle = bg.color;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "gradient": {
      const angle = (bg.gradientAngle * Math.PI) / 180;
      const cx = width / 2;
      const cy = height / 2;
      const len = (Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * height) / 2;
      const grad = ctx.createLinearGradient(
        cx - Math.cos(angle) * len,
        cy - Math.sin(angle) * len,
        cx + Math.cos(angle) * len,
        cy + Math.sin(angle) * len,
      );
      grad.addColorStop(0, bg.color);
      grad.addColorStop(1, bg.color2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "image":
    case "artwork": {
      const img = bg.type === "artwork" ? media.artwork ?? media.background : media.background;
      if (img && img.complete && img.naturalWidth > 0) {
        drawImageCover(ctx, img, width, height, bg.blur);
      } else {
        // Graceful fallback when the image is missing (recoverable warning).
        ctx.fillStyle = bg.color;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = alpha(bg.color2, 0.6);
        ctx.font = `${Math.max(12, height * 0.022)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("Background image unavailable", width / 2, height / 2);
      }
      break;
    }
  }

  if (bg.dim > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${bg.dim})`;
    ctx.fillRect(0, 0, width, height);
  }
  if (bg.vignette > 0) {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.32,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72,
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${bg.vignette * 0.85})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
}

/** Draw an image covering the canvas, optionally blurred by downscaling. */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  blur: number,
): void {
  const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  const x = (width - w) / 2;
  const y = (height - h) / 2;
  if (blur > 0.5) {
    // Cheap blur: draw small, then upscale smoothly.
    const small = Math.max(8, Math.round(64 / (1 + blur / 4)));
    const off = getScratch(Math.max(2, Math.round((small * width) / height)), small);
    const octx = off.getContext("2d");
    if (octx) {
      octx.drawImage(img, 0, 0, off.width, off.height);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, off.width, off.height, x - blur, y - blur, w + blur * 2, h + blur * 2);
      return;
    }
  }
  ctx.drawImage(img, x, y, w, h);
}

let scratch: HTMLCanvasElement | null = null;
function getScratch(w: number, h: number): HTMLCanvasElement {
  if (!scratch) scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;
  return scratch;
}

/* ---------------------------- overlays ---------------------------- */

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  settings: VisualizerSettings,
  media: StageMedia,
  width: number,
  height: number,
  suppress: { title?: boolean; artist?: boolean } = {},
): void {
  const ov = settings.overlay;
  const pad = Math.max(16, Math.min(width, height) * 0.035);
  const fs = ov.fontSize * (height / 900);
  const x =
    ov.position === "top-left" || ov.position === "bottom-left"
      ? pad
      : ov.position === "top-center" || ov.position === "bottom-center"
        ? width / 2
        : width - pad;
  const y = ov.position.startsWith("top") ? pad + fs : height - pad;
  const align =
    ov.position.endsWith("left") ? "left" : ov.position.endsWith("right") ? "right" : "center";

  ctx.save();
  ctx.globalAlpha = ov.opacity;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(0,0,0,0.7)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;

  const lines: { text: string; weight: number; size: number; color: string }[] = [];
  if (ov.showTitle && !suppress.title && ov.titleText.trim())
    lines.push({ text: ov.titleText, weight: 700, size: fs * 1.25, color: ov.textColor });
  if (ov.showArtist && !suppress.artist && ov.artistText.trim())
    lines.push({ text: ov.artistText, weight: 500, size: fs, color: ov.textColor });
  if (ov.showAlbum && ov.albumText.trim())
    lines.push({ text: ov.albumText, weight: 400, size: fs * 0.85, color: ov.textColor });
  if (ov.showCustomText && ov.customText.trim())
    lines.push({ text: ov.customText, weight: 400, size: fs * 0.9, color: ov.textColor });

  const blockHeight = lines.length * fs * 1.35;
  let ty = ov.position.startsWith("top") ? y : y - blockHeight + fs;
  for (const line of lines) {
    ctx.font = `${line.weight} ${line.size}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, x, ty);
    ty += fs * 1.35;
  }

  if (ov.showWatermark && ov.watermarkText.trim()) {
    ctx.font = `500 ${fs * 0.72}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    const wx = width - pad;
    const wy = height - pad * 0.45;
    ctx.textAlign = "right";
    ctx.fillText(ov.watermarkText, wx, wy);
  }

  if (ov.showArtwork && media.artwork && media.artwork.complete && media.artwork.naturalWidth > 0) {
    const s = fs * 4.2;
    const ax = align === "right" ? x - s : align === "center" ? x - s / 2 : x;
    const ay = ov.position.startsWith("top") ? pad : height - pad - s;
    ctx.save();
    roundedRectPath(ctx, ax, ay, s, s, s * 0.08);
    ctx.clip();
    ctx.drawImage(media.artwork, ax, ay, s, s);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 2;
    roundedRectPath(ctx, ax, ay, s, s, s * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

/* ----------------------------- stage ------------------------------ */

/**
 * Shared composition renderer. The live preview and the video export both
 * call this with deterministic inputs (frame + env) - there is no separate
 * export renderer.
 */
export function renderComposition(
  ctx: CanvasRenderingContext2D,
  layerCtx: CanvasRenderingContext2D,
  frame: AnalysisFrame,
  content: StageContent,
  env: RenderEnv,
): void {
  const { width, height } = env;
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  drawBackground(ctx, content.settings, content.media, width, height);

  const art = content.artwork;
  const comp = art.enabled ? artworkComposition(art.style) : null;
  const artImage = content.media.artwork;

  if (comp?.before) {
    ctx.save();
    comp.before(ctx, frame, art, artImage, env);
    ctx.restore();
  }

  const vis = content.visualizer;
  if (vis) {
    layerCtx.save();
    layerCtx.clearRect(0, 0, width, height);
    const region = comp?.region ? comp.region(env) : null;
    if (region) {
      layerCtx.beginPath();
      layerCtx.rect(region.x + width / 2, region.y + height / 2, region.w, region.h);
      layerCtx.clip();
    }
    layerCtx.globalAlpha = content.settings.opacity;
    vis.render(layerCtx, frame, content.settings, env, content.visState);
    layerCtx.restore();

    const s = content.settings;
    const useBlur = s.blur > 0.5 && env.quality !== "low";
    const useBloom = s.bloom > 0.01 && env.quality !== "low";

    if (useBlur) {
      // Offset copies simulate a soft blur cheaply.
      const steps = Math.min(8, Math.round(2 + s.blur / 3));
      const radius = s.blur * 0.55;
      ctx.save();
      ctx.globalAlpha = (1 / steps) * s.opacity;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        ctx.drawImage(
          layerCtx.canvas,
          Math.cos(a) * radius,
          Math.sin(a) * radius,
        );
      }
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = s.opacity;
    ctx.drawImage(layerCtx.canvas, 0, 0);
    ctx.restore();

    if (useBloom) {
      const bloom = s.bloom * (s.glow * 0.6 + 0.4);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = bloom * 0.32;
      const shrink = 8 + s.bloom * 12;
      // Upscaled, reduced copies accumulate into a bloom-like glow.
      for (let k = 1; k <= 3; k++) {
        const grow = shrink * k;
        ctx.drawImage(
          layerCtx.canvas,
          -grow,
          -grow,
          width + grow * 2,
          height + grow * 2,
        );
      }
      ctx.restore();
    }
  }

  if (comp?.after) {
    ctx.save();
    comp.after(ctx, frame, art, artImage, env);
    ctx.restore();
  }

  if (content.lyrics && content.lyricRenderer && content.lyrics.enabled) {
    content.lyricRenderer(ctx, frame, content.lyrics, env);
  }
  drawLogoLayer(ctx, content.logo, content.media.logo, env);
  drawOverlay(ctx, content.settings, content.media, width, height, {
    title: content.text.title.enabled,
    artist: content.text.artist.enabled,
  });
  drawTitleArtist(ctx, content.text, env);
  drawEntitlementWatermark(ctx, env);
  ctx.restore();
}

/** Backwards-compatible alias used by the preview loop. */
export const drawStage = renderComposition;

/** Convenience for thumbnails: draw a static composition on a small canvas. */
export function renderThumbnail(
  canvas: HTMLCanvasElement,
  content: StageContent,
  frame: AnalysisFrame,
  time: number,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const layer = document.createElement("canvas");
  layer.width = canvas.width;
  layer.height = canvas.height;
  const layerCtx = layer.getContext("2d");
  if (!layerCtx) return;
  const env: RenderEnv = {
    width: canvas.width,
    height: canvas.height,
    time,
    dt: 0,
    beat: frame.beat.pulse,
    quality: "medium",
    media: content.media,
  };
  renderComposition(ctx, layerCtx, frame, content, env);
}

export { alpha, parseColor, toCss };
