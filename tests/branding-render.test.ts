// Branding logo rendering: the logo layer must draw with the correct size,
// aspect ratio, opacity and placement at ANY output resolution, and must be
// part of the shared composition (preview, export and live all call it).

import { describe, expect, it } from "vitest";
import { drawLogoLayer } from "../src/artwork/compositions";
import { renderComposition } from "../src/visualizers/engine/stage";
import { DEFAULT_ARTWORK, DEFAULT_LOGO } from "../src/artwork/defaults";
import { DEFAULT_TEXT_COMPOSITION } from "../src/typography/defaults";
import { DEFAULT_BACKGROUND, mergeSettings } from "../src/visualizers/engine/settings";
import { createFakeFrame } from "../src/visualizers/engine/fakeFrame";
import { createStubContext } from "./helpers/stubContext";
import type { LogoSettings, RenderEnv, StageMedia } from "../src/types";

const WIDE_LOGO = { complete: true, naturalWidth: 1000, naturalHeight: 500 } as unknown as HTMLImageElement;

function env(width: number, height: number, media: StageMedia): RenderEnv {
  return { width, height, time: 0, dt: 1 / 30, beat: 0, quality: "high", media };
}

function logo(patch: Partial<LogoSettings>): LogoSettings {
  return { ...DEFAULT_LOGO, ...patch };
}

describe("branding logo layer", () => {
  it("draws the logo at the configured size with its own aspect ratio", () => {
    const ctx = createStubContext(1920, 1080);
    drawLogoLayer(
      ctx,
      logo({ enabled: true, size: 100, margin: 36, corner: "bottom-right" }),
      WIDE_LOGO,
      env(1920, 1080, { background: null, logo: WIDE_LOGO, artwork: null }),
    );
    expect(ctx.imageCalls.length).toBe(1);
    const [, x, y, w, h] = ctx.imageCalls[0] as [unknown, number, number, number, number];
    expect(h).toBe(100);
    expect(w).toBe(200); // 1000x500 -> 2:1 preserved
    expect(x).toBe(1920 - 36 - 200);
    expect(y).toBe(1080 - 36 - 100);
  });

  it("scales with the output resolution (identical look at 1080p and 480p)", () => {
    const at = (w: number, h: number): number => {
      const ctx = createStubContext(w, h);
      drawLogoLayer(
        ctx,
        logo({ enabled: true, size: 100, margin: 36, corner: "bottom-right" }),
        WIDE_LOGO,
        env(w, h, { background: null, logo: WIDE_LOGO, artwork: null }),
      );
      return (ctx.imageCalls[0] as unknown[])[4] as number;
    };
    expect(at(1920, 1080)).toBe(100);
    expect(at(854, 480)).toBeCloseTo((100 * 480) / 1080, 5);
    expect(at(1080, 1920)).toBeCloseTo((100 * 1920) / 1080, 5); // portrait
  });

  it("keeps the logo aspect ratio at every output resolution", () => {
    const ctx = createStubContext(1080, 1920);
    drawLogoLayer(
      ctx,
      logo({ enabled: true, size: 80, corner: "top-left" }),
      WIDE_LOGO,
      env(1080, 1920, { background: null, logo: WIDE_LOGO, artwork: null }),
    );
    const [, x, y, w, h] = ctx.imageCalls[0] as [unknown, number, number, number, number];
    expect(w / h).toBeCloseTo(2, 5);
    // margin scales with the output height just like size does
    const scaleRef = 1920 / 1080;
    expect(x).toBeCloseTo(36 * scaleRef, 5);
    expect(y).toBeCloseTo(36 * scaleRef, 5);
  });

  it("applies the configured opacity", () => {
    const ctx = createStubContext(1920, 1080);
    drawLogoLayer(
      ctx,
      logo({ enabled: true, opacity: 0.7 }),
      WIDE_LOGO,
      env(1920, 1080, { background: null, logo: WIDE_LOGO, artwork: null }),
    );
    expect((ctx as unknown as { globalAlpha: number }).globalAlpha).toBe(0.7);
  });

  it("draws nothing when disabled, missing, or still decoding", () => {
    const media = { background: null, logo: WIDE_LOGO, artwork: null };
    const cases: [LogoSettings, HTMLImageElement | null][] = [
      [logo({ enabled: false }), WIDE_LOGO],
      [logo({ enabled: true }), null],
      [logo({ enabled: true }), { complete: false, naturalWidth: 1000, naturalHeight: 500 } as unknown as HTMLImageElement],
      [logo({ enabled: true }), { complete: true, naturalWidth: 0, naturalHeight: 0 } as unknown as HTMLImageElement],
    ];
    for (const [settings, image] of cases) {
      const ctx = createStubContext(1920, 1080);
      drawLogoLayer(ctx, settings, image, env(1920, 1080, { ...media, logo: image }));
      expect(ctx.imageCalls.length).toBe(0);
    }
  });

  it("is part of the shared composition (export/preview path)", () => {
    const ctx = createStubContext(1920, 1080);
    const layerCtx = createStubContext(1920, 1080);
    const media: StageMedia = { background: null, logo: WIDE_LOGO, artwork: null };
    renderComposition(
      ctx,
      layerCtx,
      createFakeFrame(1),
      {
        visualizer: null,
        visState: {},
        settings: mergeSettings({ background: { ...DEFAULT_BACKGROUND, type: "none" } }),
        artwork: { ...DEFAULT_ARTWORK, enabled: false },
        logo: logo({ enabled: true, size: 120, corner: "bottom-left" }),
        text: DEFAULT_TEXT_COMPOSITION,
        lyrics: null,
        lyricRenderer: null,
        media,
      },
      env(1920, 1080, media),
    );
    const logoDraws = ctx.imageCalls.filter((args) => args[0] === WIDE_LOGO);
    expect(logoDraws.length).toBe(1);
    expect((logoDraws[0] as unknown[])[4]).toBe(120);
  });
});
