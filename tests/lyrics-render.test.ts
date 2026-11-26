// Lyric renderer tests: all ten styles draw without errors and produce text.

import { describe, expect, it } from "vitest";
import { drawLyrics } from "../src/lyrics/render";
import { DEFAULT_LYRIC_TYPOGRAPHY, LYRIC_STYLES } from "../src/lyrics/defaults";
import { createFakeFrame } from "../src/visualizers/engine/fakeFrame";
import { createStubContext } from "./helpers/stubContext";
import type { LyricsState, LyricStyleId, RenderEnv } from "../src/types";

function makeLyrics(style: LyricStyleId): LyricsState {
  return {
    enabled: true,
    style,
    lines: [
      {
        id: "l1",
        start: 2,
        end: 5,
        text: "hello brave new world",
        words: [
          { text: "hello ", start: 2, end: 2.7 },
          { text: "brave ", start: 2.7, end: 3.4 },
          { text: "new ", start: 3.4, end: 4.1 },
          { text: "world", start: 4.1, end: 5 },
        ],
      },
      {
        id: "l2",
        start: 5,
        end: 8,
        text: "second line arrives",
        words: [
          { text: "second ", start: 5, end: 6 },
          { text: "line ", start: 6, end: 7 },
          { text: "arrives", start: 7, end: 8 },
        ],
      },
    ],
    typography: { ...DEFAULT_LYRIC_TYPOGRAPHY },
    globalOffset: 0,
    showRomanization: false,
  };
}

function makeEnv(time: number): RenderEnv {
  return {
    width: 640,
    height: 360,
    time,
    dt: 1 / 60,
    beat: 0.5,
    quality: "high",
    media: { background: null, logo: null, artwork: null },
  };
}

describe("lyric rendering", () => {
  for (const style of LYRIC_STYLES.map((s) => s.id)) {
    it(`draws style "${style}" at several times`, () => {
      for (const t of [3.2, 6.1, 0.5]) {
        const ctx = createStubContext();
        drawLyrics(ctx, createFakeFrame(t), makeLyrics(style), makeEnv(t));
        if (t > 2) {
          expect(
            (ctx.counts.fillText ?? 0) + (ctx.counts.strokeText ?? 0),
            `${style} should draw text at t=${t}`,
          ).toBeGreaterThan(0);
        }
      }
    });
  }

  it("draws nothing before the first line and outside all lines", () => {
    const ctx = createStubContext();
    drawLyrics(ctx, createFakeFrame(0.2), makeLyrics("standard-centered"), makeEnv(0.2));
    // scrolling style always draws; standard style draws only active lines
    expect((ctx.counts.fillText ?? 0) + (ctx.counts.strokeText ?? 0)).toBe(0);
  });

  it("honours the global offset (positive delays lyrics)", () => {
    const lyrics = makeLyrics("standard-centered");
    lyrics.globalOffset = 2;
    // lyric time = t - offset: at t=5.2 the first line (2..5) is active
    const activeCtx = createStubContext();
    drawLyrics(activeCtx, createFakeFrame(5.2), lyrics, makeEnv(5.2));
    expect((activeCtx.counts.fillText ?? 0) + (activeCtx.counts.strokeText ?? 0)).toBeGreaterThan(0);
    // at t=3.2 lyric time is 1.2 - before the first line
    const earlyCtx = createStubContext();
    drawLyrics(earlyCtx, createFakeFrame(3.2), lyrics, makeEnv(3.2));
    expect((earlyCtx.counts.fillText ?? 0) + (earlyCtx.counts.strokeText ?? 0)).toBe(0);
  });

  it("honours per-line style overrides without throwing", () => {
    const lyrics = makeLyrics("karaoke-highlight");
    lyrics.lines[0].overrides = { textColor: "#ff0000", fontSize: 120, glow: 1 };
    const ctx = createStubContext();
    drawLyrics(ctx, createFakeFrame(3), lyrics, makeEnv(3));
    expect((ctx.counts.fillText ?? 0) + (ctx.counts.strokeText ?? 0)).toBeGreaterThan(0);
  });
});
