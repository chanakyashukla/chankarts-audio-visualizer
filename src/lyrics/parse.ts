// Lyric file parsing: LRC (incl. enhanced word tags), SRT and plain text.

import type { LyricLine, LyricWord } from "../types";
import { parseTimecode, uid } from "../utils/format";

const LINE_TAG = /\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TAG = /<(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
const OFFSET_TAG = /\[offset:\s*([+-]?\d+)\s*\]/i;

function tagToSeconds(h: string, m: string, s?: string): number {
  const minutes = parseInt(h, 10);
  const seconds = parseInt(m, 10);
  let frac = 0;
  if (s) frac = parseInt(s, 10) / Math.pow(10, s.length);
  return minutes * 60 + seconds + frac;
}

function makeWords(text: string, wordTags: { time: number; text: string }[] | null): LyricWord[] {
  if (wordTags && wordTags.length > 0) {
    return wordTags.map((w) => ({ text: w.text, start: w.time, end: null }));
  }
  return text
    .split(/(\s+)/)
    .filter((t) => t.length > 0)
    .map((t) => ({ text: t, start: null, end: null }));
}

/**
 * Parse LRC content. Supports multiple timestamps per line, the [offset:]
 * tag and enhanced LRC inline word tags like <00:12.34>word.
 */
export function parseLRC(input: string): { lines: LyricLine[]; offsetMs: number } {
  const offsetMatch = OFFSET_TAG.exec(input);
  const offsetMs = offsetMatch ? parseInt(offsetMatch[1], 10) : 0;
  const out: LyricLine[] = [];

  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("[offset:") || line.startsWith("[ti:") || line.startsWith("[ar:") || line.startsWith("[al:") || line.startsWith("[by:")) {
      continue;
    }
    LINE_TAG.lastIndex = 0;
    const times: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = LINE_TAG.exec(line)) !== null) {
      times.push(tagToSeconds(m[1], m[2], m[3]));
    }
    if (times.length === 0) continue;

    const content = line.replace(LINE_TAG, "").trim();

    // enhanced LRC word tags
    WORD_TAG.lastIndex = 0;
    const hasWordTags = WORD_TAG.test(content);
    let words: LyricWord[] = [];
    let text = content;
    if (hasWordTags) {
      const tokens: { time: number; text: string }[] = [];
      const parts = content.split(/(<\d{1,2}:\d{1,2}(?:[.:]\d{1,3})?>)/);
      let current: { time: number; text: string } | null = null;
      for (const part of parts) {
        if (/^<\d{1,2}:\d{1,2}/.test(part)) {
          WORD_TAG.lastIndex = 0;
          const tm = WORD_TAG.exec(part);
          if (!tm) continue;
          if (current) tokens.push(current);
          current = { time: tagToSeconds(tm[1], tm[2], tm[3]), text: "" };
        } else if (current) {
          current.text += part;
        }
      }
      if (current) tokens.push(current);
      words = tokens
        .map((t) => ({ text: t.text, start: t.time, end: null }))
        .filter((t) => t.text.trim().length > 0);
      text = words.map((w) => w.text).join("");
    } else {
      words = makeWords(content, null);
    }

    for (const t of times) {
      out.push({
        id: uid("line"),
        start: t,
        end: null,
        text: text.trim(),
        words,
      });
    }
  }

  out.sort((a, b) => a.start - b.start);
  for (let i = 0; i < out.length; i++) {
    const next = out[i + 1];
    out[i].end = next ? Math.max(out[i].start + 0.1, next.start) : out[i].start + 4;
  }
  return { lines: out, offsetMs };
}

/** Parse SRT subtitles into lyric lines. HTML-style tags are stripped. */
export function parseSRT(input: string): LyricLine[] {
  const blocks = input.replace(/\r/g, "").split(/\n{2,}/);
  const out: LyricLine[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((l) => l.trim().length > 0);
    if (lines.length < 2) continue;
    let idx = 0;
    if (/^\d+$/.test(lines[0].trim())) idx = 1;
    const timeLine = lines[idx];
    if (!timeLine || !timeLine.includes("-->")) continue;
    const [startRaw, endRaw] = timeLine.split("-->").map((s) => s.trim());
    const start = parseTimecode(startRaw.replace(",", "."));
    const end = parseTimecode(endRaw.replace(",", "."));
    if (start === null) continue;
    const text = lines
      .slice(idx + 1)
      .join(" ")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (!text) continue;
    out.push({
      id: uid("line"),
      start,
      end: end !== null && end > start ? end : start + 3,
      text,
      words: makeWords(text, null),
    });
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

/** Parse plain text: one lyric line each, no timings. */
export function parsePlainText(input: string): LyricLine[] {
  return input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((text) => ({
      id: uid("line"),
      start: 0,
      end: null,
      text,
      words: makeWords(text, null),
    }));
}

/** Serialize lyric lines back to enhanced LRC. */
export function serializeLRC(lines: LyricLine[]): string {
  const fmt = (t: number): string => {
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
  };
  return lines
    .map((line) => {
      const timedWords = line.words.every((w) => w.start !== null);
      if (timedWords && line.words.length > 0) {
        const inner = line.words
          .map((w) => `<${fmt(w.start ?? line.start)}>${w.text}`)
          .join("");
        return `[${fmt(line.start)}]${inner}`;
      }
      return `[${fmt(line.start)}]${line.text}`;
    })
    .join("\n");
}
