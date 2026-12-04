// Artwork composition rendering at EXPORT resolution: the artwork must be
// drawn from its full-resolution source at a size derived from the output
// dimensions (never from preview/CSS dimensions), with cover-crop staying
// inside the source bounds. Regression guard for the export quality bug.

import { describe, expect, it } from "vitest";
import { renderComposition } from "../src/visualizers/engine/stage";
import { DEFAULT_ARTWORK, DEFAULT_LOGO } from "../src/artwork/defaults";
import { DEFAULT_TEXT_COMPOSITION } from "../src/typography/defaults";
import { DEFAULT_BACKGROUND, mergeSettings } from "../src/visualizers/engine/settings";
import { createFakeFrame } from "../src/visualizers/engine/fakeFrame";
import { createStubContext } from "./helpers/stubContext";
import type { ArtworkSettings, RenderEnv, StageMedia, TextComposition } from "../src/types";

// The default "blurred-center" style draws its background through a tiny
// offscreen canvas; the node test environment has no DOM, so provide the
// minimal document these helpers touch.
const globals = globalThis as { document?: unknown };
if (!globals.document) {
  globals.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => createStubContext(2, 2),
    }),
  };
}

function image(w: number, h: number): HTMLImageElement {
  return { complete: true, naturalWidth: w, naturalHeight: h } as unknown as HTMLImageElement;
}

function artwork(patch: Partial<ArtworkSettings> = {}): ArtworkSettings {
  // Deterministic static card: no beat pulse, no parallax drift.
  return {
    ...DEFAULT_ARTWORK,
    enabled: true,
    style: "blurred-center",
    imagePath: "/art/HighRes.png",
    audioReactive: false,
    parallax: 0,
    posX: 0,
    posY: 0,
    cropZoom: 1,
    cropX: 0,
    cropY: 0,
    scale: 0.42,
    ...patch,
  };
}

const noText: TextComposition = {
  ...DEFAULT_TEXT_COMPOSITION,
  title: { ...DEFAULT_TEXT_COMPOSITION.title, enabled: false },
  artist: { ...DEFAULT_TEXT_COMPOSITION.artist, enabled: false },
};

function render(
  width: number,
  height: number,
  art: ArtworkSettings,
  source: HTMLImageElement,
): { ctx: ReturnType<typeof createStubContext>; artDraws: unknown[][] } {
  const ctx = createStubContext(width, height);
  const layerCtx = createStubContext(width, height);
  const media: StageMedia = { background: null, logo: null, artwork: source };
  const env: RenderEnv = { width, height, time: 1, dt: 1 / 30, beat: 0, quality: "high", media };
  renderComposition(
    ctx,
    layerCtx,
    createFakeFrame(1),
    {
      visualizer: null,
      visState: {},
      settings: mergeSettings({ background: { ...DEFAULT_BACKGROUND, type: "none" } }),
      artwork: art,
      logo: { ...DEFAULT_LOGO, enabled: false },
      text: noText,
      lyrics: null,
      lyricRenderer: null,
      media,
    },
    env,
  );
  return { ctx, artDraws: ctx.imageCalls.filter((args) => args[0] === source) };
}

describe("artwork rendering at export resolution", () => {
  it("draws the card at a size derived from the output resolution", () => {
    const source = image(2048, 2048);
    const { artDraws } = render(1920, 1080, artwork(), source);
    expect(artDraws.length).toBeGreaterThan(0);
    const [, , , , , , , dw, dh] = artDraws[0] as unknown[] as number[];
    // minDim(1080) * sizeFactor(0.52) * scale(0.42)
    expect(dw).toBeCloseTo(1080 * 0.52 * 0.42, 3);
    expect(dh).toBeCloseTo(dw, 5); // square card, aspect preserved
  });

  it("scales proportionally with the output size (never a fixed preview size)", () => {
    const source = image(2048, 2048);
    const big = render(1920, 1080, artwork(), source).artDraws[0] as unknown[] as number[];
    const small = render(640, 360, artwork(), source).artDraws[0] as unknown[] as number[];
    const portrait = render(1080, 1920, artwork(), source).artDraws[0] as unknown[] as number[];
    expect(big[7] / small[7]).toBeCloseTo(1080 / 360, 5);
    expect(portrait[7]).toBeCloseTo(1080 * 0.52 * 0.42, 3); // minDim is the short side
  });

  it("uses the full original source resolution (no pre-downscale)", () => {
    const source = image(2048, 2048);
    const draws = render(1920, 1080, artwork(), source).artDraws;
    for (const args of draws) {
      const [, sx, sy, sw, sh] = args as unknown[] as number[];
      // Square source into a square card samples the entire image.
      expect(sw).toBeLessThanOrEqual(2048);
      expect(sh).toBeLessThanOrEqual(2048);
      expect(sx).toBeGreaterThanOrEqual(0);
      expect(sy).toBeGreaterThanOrEqual(0);
      expect(sx + sw).toBeLessThanOrEqual(2048);
      expect(sy + sh).toBeLessThanOrEqual(2048);
    }
    const [, , , sw] = draws[0] as unknown[] as number[];
    expect(sw).toBe(2048);
  });

  it("cover-crops portrait artwork inside the source bounds", () => {
    const source = image(1024, 2048);
    const draws = render(1920, 1080, artwork(), source).artDraws;
    expect(draws.length).toBeGreaterThan(0);
    const [, sx, sy, sw, sh] = draws[0] as unknown[] as number[];
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sx + sw).toBeLessThanOrEqual(1024);
    expect(sy + sh).toBeLessThanOrEqual(2048);
    expect(sw).toBeCloseTo(sh, 3); // square destination samples a square region
  });

  it("cover-crops landscape artwork inside the source bounds", () => {
    const source = image(2048, 1024);
    const draws = render(1920, 1080, artwork(), source).artDraws;
    expect(draws.length).toBeGreaterThan(0);
    const [, sx, sy, sw, sh] = draws[0] as unknown[] as number[];
    expect(sx + sw).toBeLessThanOrEqual(2048);
    expect(sy + sh).toBeLessThanOrEqual(1024);
    expect(sw).toBeCloseTo(sh, 3);
  });

  it("honours crop zoom without leaving the source", () => {
    const source = image(2048, 2048);
    const draws = render(1920, 1080, artwork({ cropZoom: 2.5 }), source).artDraws;
    const [, sx, sy, sw, sh] = draws[0] as unknown[] as number[];
    expect(sw).toBeCloseTo(2048 / 2.5, 2);
    expect(sh).toBeCloseTo(2048 / 2.5, 2);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sx + sw).toBeLessThanOrEqual(2048);
    expect(sy + sh).toBeLessThanOrEqual(2048);
  });

  it("requests high-quality resampling for artwork draws", () => {
    const source = image(2048, 2048);
    const { ctx } = render(1920, 1080, artwork(), source);
    expect((ctx as unknown as { imageSmoothingQuality: string }).imageSmoothingQuality).toBe("high");
    expect((ctx as unknown as { imageSmoothingEnabled: boolean }).imageSmoothingEnabled).toBe(true);
  });
});
