// Artwork palette extraction: derive a matching colour theme from an image.
// Loads through base64 so the canvas is never tainted (asset-protocol images
// can be cross-origin for getImageData).

import { readFileB64 } from "../projects/api";

function toHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

/**
 * Extract dominant colours from an image file.
 * Returns up to 5 hex colours, most dominant first.
 */
export async function extractPalette(imagePath: string): Promise<string[]> {
  const b64 = await readFileB64(imagePath);
  const ext = imagePath.toLowerCase().split(".").pop() ?? "png";
  const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
  const img = await loadImage(`data:${mime};base64,${b64}`);

  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  // 4-bits-per-channel histogram
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 64) continue;
    // skip near-black and near-white (they dominate but make poor themes)
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum < 18 || lum > 246) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const entry = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    entry.n += 1;
    entry.r += r;
    entry.g += g;
    entry.b += b;
    buckets.set(key, entry);
  }

  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n);
  const picked: string[] = [];
  for (const entry of sorted) {
    const r = entry.r / entry.n;
    const g = entry.g / entry.n;
    const b = entry.b / entry.n;
    const hex = toHex(r, g, b);
    // keep colours visually distinct
    const distinct = picked.every((p) => {
      const pr = parseInt(p.slice(1, 3), 16);
      const pg = parseInt(p.slice(3, 5), 16);
      const pb = parseInt(p.slice(5, 7), 16);
      return Math.abs(pr - r) + Math.abs(pg - g) + Math.abs(pb - b) > 80;
    });
    if (distinct) picked.push(hex);
    if (picked.length >= 5) break;
  }
  return picked;
}
