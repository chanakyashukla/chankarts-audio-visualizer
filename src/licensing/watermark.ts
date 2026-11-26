// Entitlement watermark: a subtle ChankArts mark on preview and export for
// free-tier users. Removal is a premium entitlement.

import type { RenderEnv } from "../types";
import { hasEntitlement } from "./entitlements";

export function drawEntitlementWatermark(
  ctx: CanvasRenderingContext2D,
  env: RenderEnv,
): void {
  if (hasEntitlement("watermarkRemoval")) return;

  const scaleRef = env.height / 1080;
  const fontSize = 24 * scaleRef;
  const margin = 26 * scaleRef;

  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const text = "ChankArts";
  const x = env.width / 2;
  const y = env.height - margin;

  // soft plate for legibility on any background
  const w = ctx.measureText(text).width;
  ctx.fillStyle = "rgba(8, 10, 18, 0.35)";
  ctx.beginPath();
  const pad = fontSize * 0.42;
  ctx.moveTo(x - w - pad, y - fontSize - pad * 0.6);
  ctx.lineTo(x + pad, y - fontSize - pad * 0.6);
  ctx.lineTo(x + pad, y + pad * 0.7);
  ctx.lineTo(x - w - pad, y + pad * 0.7);
  ctx.closePath();
  ctx.fill();

  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 6 * scaleRef;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** True when the export must include the entitlement watermark. */
export function exportWatermarkRequired(): boolean {
  return !hasEntitlement("watermarkRemoval");
}
