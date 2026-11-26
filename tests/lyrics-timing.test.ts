// Lyric timing tests.

import { describe, expect, it } from "vitest";
import type { LyricLine } from "../src/types";
import {
  activeLineIndex,
  distributeWordTimes,
  normalizeLineEnds,
  nudgeLine,
  setLineEnd,
  setLineStart,
  setWordStart,
  shiftLines,
  wordProgress,
} from "../src/lyrics/timing";

function line(id: string, start: number, end: number | null, text: string): LyricLine {
  return {
    id,
    start,
    end,
    text,
    words: text.split(" ").map((t) => ({ text: t, start: null, end: null })),
  };
}

describe("normalizeLineEnds", () => {
  it("fills missing ends from the following line", () => {
    const out = normalizeLineEnds([line("a", 2, null, "x"), line("b", 6, null, "y")]);
    expect(out[0].end).toBeCloseTo(6);
    expect(out[1].end).toBeCloseTo(10);
  });

  it("repairs ends that precede starts", () => {
    const out = normalizeLineEnds([line("a", 5, 1, "x")]);
    expect(out[0].end).toBeGreaterThan(out[0].start);
  });
});

describe("activeLineIndex", () => {
  const lines = [line("a", 0, 4, "x"), line("b", 4, 8, "y"), line("c", 8, 12, "z")];

  it("finds the line covering the time", () => {
    expect(activeLineIndex(lines, 2)).toBe(0);
    expect(activeLineIndex(lines, 5)).toBe(1);
    expect(activeLineIndex(lines, 11)).toBe(2);
  });

  it("returns -1 in gaps and outside", () => {
    expect(activeLineIndex(lines, -1)).toBe(-1);
    expect(activeLineIndex(lines, 20)).toBe(-1);
  });

  it("applies the global offset", () => {
    // offset of 2 means lyrics effectively start 2s later
    expect(activeLineIndex(lines, 5, 2)).toBe(0);
    expect(activeLineIndex(lines, 7.5, 2)).toBe(1);
  });
});

describe("wordProgress", () => {
  it("tracks the active word and progress", () => {
    const l = line("a", 0, 4, "one two three");
    const timed = { ...l, words: distributeWordTimes(l) };
    const prog = wordProgress(timed, 1.4);
    expect(prog.index).toBe(1);
    expect(prog.progress).toBeGreaterThan(0);
    expect(prog.progress).toBeLessThan(1);
  });
});

describe("distributeWordTimes", () => {
  it("spreads untimed words across the line duration", () => {
    const l = line("a", 10, 14, "a b c d");
    const words = distributeWordTimes(l);
    expect(words.length).toBe(4);
    expect(words[0].start).toBeCloseTo(10);
    expect(words[3].start).toBeCloseTo(13);
    for (const w of words) expect(w.end).toBeGreaterThan(w.start ?? 0);
  });

  it("keeps existing word timings", () => {
    const l = line("a", 0, 4, "a b");
    l.words[0] = { text: "a", start: 0.5, end: 1.5 };
    const words = distributeWordTimes(l);
    expect(words[0].start).toBeCloseTo(0.5);
    expect(words[0].end).toBeCloseTo(1.5);
  });
});

describe("line mutations", () => {
  it("nudgeLine shifts start, end and words", () => {
    const l = line("a", 2, 5, "a b");
    l.words = distributeWordTimes(l);
    const nudged = nudgeLine(l, 1);
    expect(nudged.start).toBeCloseTo(3);
    expect(nudged.end).toBeCloseTo(6);
    expect(nudged.words[0].start).toBeCloseTo((l.words[0].start ?? 0) + 1);
  });

  it("setLineStart preserves duration", () => {
    const moved = setLineStart(line("a", 2, 5, "x"), 8);
    expect(moved.start).toBeCloseTo(8);
    expect(moved.end).toBeCloseTo(11);
  });

  it("setLineEnd enforces a minimum duration", () => {
    const resized = setLineEnd(line("a", 4, 9, "x"), 4.05);
    expect(resized.end).toBeGreaterThanOrEqual(4.2);
  });

  it("setWordStart clamps to line start", () => {
    const l = line("a", 5, 9, "a b");
    const out = setWordStart(l, 1, 6.5);
    expect(out.words[1].start).toBeCloseTo(6.5);
    const clamped = setWordStart(l, 0, 1);
    expect(clamped.words[0].start).toBeCloseTo(5);
  });

  it("shiftLines moves everything and never goes negative", () => {
    const out = shiftLines([line("a", 1, 3, "x")], -5);
    expect(out[0].start).toBe(0);
  });
});
