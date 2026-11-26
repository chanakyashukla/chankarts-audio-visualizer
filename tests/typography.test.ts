// Typography Studio tests: validation, measurement, clipping and fitting.

import { beforeAll, describe, expect, it } from "vitest";
import { createStubContext, type StubContext } from "./helpers/stubContext";

// The typography renderer measures text through a scratch canvas; shim a
// minimal DOM so it runs headless.
beforeAll(() => {
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ getContext: () => createStubContext() }),
  };
});

import {
  defaultTextElement,
  sanitizeTextComposition,
  sanitizeTextElement,
} from "../src/typography/defaults";
import {
  drawTitleArtist,
  fitElementToFrame,
  isElementClipped,
  measureElementRect,
  aspectOf,
} from "../src/typography/render";
import type { RenderEnv, TextElement } from "../src/types";

const envFor = (w: number, h: number): RenderEnv => ({
  width: w,
  height: h,
  time: 0,
  dt: 1 / 60,
  beat: 0,
  quality: "high",
  media: { background: null, logo: null, artwork: null },
});

describe("text element validation", () => {
  it("defaults are complete and disabled until the user opts in", () => {
    const el = defaultTextElement("title");
    expect(el.enabled).toBe(false);
    expect(el.layouts.landscape).toBeDefined();
    expect(el.layouts.portrait).toBeDefined();
    expect(el.layouts.square).toBeDefined();
  });

  it("sanitizes invalid values and keeps per-aspect layouts", () => {
    const el = sanitizeTextElement(
      {
        enabled: true,
        fontSize: "huge",
        fontWeight: 5000,
        align: "sideways",
        layouts: { portrait: { x: 9, y: 0.2, scale: -5 } },
      },
      "title",
    );
    expect(el.fontSize).toBe(defaultTextElement("title").fontSize);
    expect(el.fontWeight).toBeLessThanOrEqual(900);
    expect(el.align).toBe("center");
    expect(el.layouts.portrait.x).toBeLessThanOrEqual(0.5);
    expect(el.layouts.portrait.scale).toBeGreaterThanOrEqual(0.15);
  });

  it("sanitizeTextComposition produces both elements", () => {
    const comp = sanitizeTextComposition({});
    expect(comp.title).toBeDefined();
    expect(comp.artist).toBeDefined();
  });

  it("aspectOf detects formats", () => {
    expect(aspectOf(1920, 1080)).toBe("landscape");
    expect(aspectOf(1080, 1920)).toBe("portrait");
    expect(aspectOf(1080, 1080)).toBe("square");
  });
});

describe("measurement, clipping and fitting", () => {
  const makeText = (kind: "title" | "artist", patch: Partial<TextElement> = {}): TextElement => ({
    ...defaultTextElement(kind),
    enabled: true,
    text: kind === "title" ? "Bohemian Rhapsody" : "Queen",
    ...patch,
  });

  it("measures a real rectangle for enabled text", () => {
    const rect = measureElementRect(makeText("title"), 1920, 1080, "landscape");
    expect(rect).not.toBeNull();
    expect(rect!.w).toBeGreaterThan(10);
    expect(rect!.h).toBeGreaterThan(10);
  });

  it("detects clipping when text is pushed outside the frame", () => {
    const el = makeText("title", {
      maxWidth: 0.95,
      wrap: false,
      layouts: {
        landscape: { x: 0.5, y: 0, scale: 1 },
        portrait: { x: 0.5, y: 0, scale: 1 },
        square: { x: 0.5, y: 0, scale: 1 },
      },
    });
    expect(isElementClipped(el, 1920, 1080, "landscape")).toBe(true);
  });

  it("fitElementToFrame always returns an in-frame layout", () => {
    const el = makeText("title", {
      text: "An Extremely Long Song Title That Would Overflow Any Frame",
      maxWidth: 0.9,
      wrap: false,
    });
    for (const [aspect, [w, h]] of [
      ["landscape", [1920, 1080]],
      ["portrait", [1080, 1920]],
      ["square", [1080, 1080]],
    ] as const) {
      const layout = fitElementToFrame(el, "title", w, h, aspect);
      const fitted: TextElement = {
        ...el,
        layouts: { ...el.layouts, [aspect]: layout },
      };
      expect(isElementClipped(fitted, w, h, aspect)).toBe(false);
    }
  });

  it("drawTitleArtist renders both elements without errors", () => {
    const ctx = createStubContext() as StubContext;
    drawTitleArtist(
      ctx as unknown as CanvasRenderingContext2D,
      {
        title: makeText("title"),
        artist: makeText("artist"),
      },
      envFor(1920, 1080),
    );
    expect((ctx.counts.fillText ?? 0) + (ctx.counts.strokeText ?? 0)).toBeGreaterThan(1);
  });

  it("draws nothing when both elements are disabled", () => {
    const ctx = createStubContext() as StubContext;
    drawTitleArtist(
      ctx as unknown as CanvasRenderingContext2D,
      {
        title: defaultTextElement("title"),
        artist: defaultTextElement("artist"),
      },
      envFor(1920, 1080),
    );
    expect((ctx.counts.fillText ?? 0) + (ctx.counts.strokeText ?? 0)).toBe(0);
  });
});
