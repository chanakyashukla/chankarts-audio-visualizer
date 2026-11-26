// Lyric timing helpers: lookup, nudges, word timing distribution.

import type { LyricLine, LyricWord } from "../types";

/** Ensure every line has an end time (falls back to next line or +4s). */
export function normalizeLineEnds(lines: LyricLine[]): LyricLine[] {
  const out = lines.map((l) => ({ ...l, words: l.words.map((w) => ({ ...w })) }));
  out.sort((a, b) => a.start - b.start);
  for (let i = 0; i < out.length; i++) {
    const cur = out[i];
    const next = out[i + 1];
    const minEnd = cur.start + 0.2;
    if (cur.end === null || cur.end < minEnd) {
      cur.end = next ? Math.max(minEnd, next.start) : cur.start + 4;
    }
  }
  return out;
}

/**
 * Fill missing word timings by distributing words evenly across the line
 * duration. Words that already have timings are kept.
 */
export function distributeWordTimes(line: LyricLine): LyricWord[] {
  const end = line.end ?? line.start + 4;
  const duration = Math.max(0.2, end - line.start);
  const untimed = line.words.filter((w) => w.start === null).length;
  if (untimed === 0) return line.words.map((w) => ({ ...w }));
  const step = duration / Math.max(1, line.words.length);
  return line.words.map((w, i) => {
    if (w.start !== null) {
      return { ...w, end: w.end ?? w.start + step };
    }
    const start = line.start + i * step;
    return { ...w, start, end: start + step };
  });
}

/** Find the active line index at `time`, or -1. */
export function activeLineIndex(lines: LyricLine[], time: number, globalOffset = 0): number {
  const t = time - globalOffset;
  let lo = 0;
  let hi = lines.length - 1;
  let result = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const line = lines[mid];
    const end = line.end ?? line.start + 4;
    if (t >= line.start && t < end) {
      result = mid;
      break;
    }
    if (t < line.start) hi = mid - 1;
    else lo = mid + 1;
  }
  return result;
}

export interface WordProgress {
  index: number;
  /** 0..1 progress within the active word. */
  progress: number;
}

/** Word-level progress inside a line at `time`. */
export function wordProgress(line: LyricLine, time: number, globalOffset = 0): WordProgress {
  const t = time - globalOffset;
  const words = line.words;
  if (words.length === 0) return { index: -1, progress: 0 };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const start = w.start ?? line.start + (i / words.length) * ((line.end ?? line.start + 4) - line.start);
    const end = w.end ?? start + 0.5;
    if (t >= start && t < end) {
      return { index: i, progress: (t - start) / Math.max(0.01, end - start) };
    }
    if (t < start) {
      return { index: Math.max(0, i - 1), progress: 1 };
    }
  }
  return { index: words.length - 1, progress: 1 };
}

/** Apply a global offset destructively (e.g. after import). */
export function shiftLines(lines: LyricLine[], deltaSeconds: number): LyricLine[] {
  return lines.map((l) => ({
    ...l,
    start: Math.max(0, l.start + deltaSeconds),
    end: l.end === null ? null : Math.max(0, l.end + deltaSeconds),
    words: l.words.map((w) => ({
      ...w,
      start: w.start === null ? null : Math.max(0, w.start + deltaSeconds),
      end: w.end === null ? null : Math.max(0, w.end + deltaSeconds),
    })),
  }));
}

/** Nudge one line's start (and shift its words) by delta. */
export function nudgeLine(line: LyricLine, deltaSeconds: number): LyricLine {
  const shift = (t: number | null): number | null =>
    t === null ? null : Math.max(0, t + deltaSeconds);
  return {
    ...line,
    start: Math.max(0, line.start + deltaSeconds),
    end: shift(line.end),
    words: line.words.map((w) => ({ ...w, start: shift(w.start), end: shift(w.end) })),
  };
}

/** Set a line's start time, preserving its duration. */
export function setLineStart(line: LyricLine, start: number): LyricLine {
  const duration = (line.end ?? line.start + 4) - line.start;
  const delta = start - line.start;
  return {
    ...nudgeLine(line, delta),
    end: start + duration,
  };
}

/** Resize a line's duration (end time) without moving its start. */
export function setLineEnd(line: LyricLine, end: number): LyricLine {
  return { ...line, end: Math.max(line.start + 0.2, end) };
}

/** Set the start of a word at `time` (tap-sync for word timing). */
export function setWordStart(line: LyricLine, wordIndex: number, time: number): LyricLine {
  const words = line.words.map((w, i) => {
    if (i !== wordIndex) return { ...w };
    return { ...w, start: Math.max(line.start, time), end: w.end ?? Math.max(line.start, time) + 0.4 };
  });
  return { ...line, words };
}
