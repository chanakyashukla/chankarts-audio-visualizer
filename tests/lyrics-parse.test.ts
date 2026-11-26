// Lyric parsing tests: LRC (incl. enhanced word tags), SRT, plain text.

import { describe, expect, it } from "vitest";
import { parseLRC, parsePlainText, parseSRT, serializeLRC } from "../src/lyrics/parse";

describe("LRC parsing", () => {
  it("parses basic timestamps and sorts lines", () => {
    const { lines, offsetMs } = parseLRC(
      "[ti:Song]\n[00:12.50]second line\n[00:03.25]first line\n",
    );
    expect(offsetMs).toBe(0);
    expect(lines.length).toBe(2);
    expect(lines[0].text).toBe("first line");
    expect(lines[0].start).toBeCloseTo(3.25);
    expect(lines[1].text).toBe("second line");
    expect(lines[1].end).toBeCloseTo(lines[1].start + 4, 1);
  });

  it("supports multiple timestamps per line", () => {
    const { lines } = parseLRC("[00:10.00][00:50.00]chorus line");
    expect(lines.length).toBe(2);
    expect(lines[0].text).toBe(lines[1].text);
    expect(lines[0].start).toBeCloseTo(10);
    expect(lines[1].start).toBeCloseTo(50);
  });

  it("reads the offset tag", () => {
    const { offsetMs } = parseLRC("[offset:+500]\n[00:01.00]hello");
    expect(offsetMs).toBe(500);
  });

  it("parses enhanced LRC word tags with timings", () => {
    const { lines } = parseLRC("[00:05.00]<00:05.00>Hello <00:05.60>world");
    expect(lines.length).toBe(1);
    const words = lines[0].words.filter((w) => w.text.trim().length > 0);
    expect(words.length).toBe(2);
    expect(words[0].text.trim()).toBe("Hello");
    expect(words[0].start).toBeCloseTo(5.0);
    expect(words[1].text.trim()).toBe("world");
    expect(words[1].start).toBeCloseTo(5.6);
  });

  it("assigns line ends from the next line start", () => {
    const { lines } = parseLRC("[00:01.00]a\n[00:04.00]b");
    expect(lines[0].end).toBeCloseTo(4.0);
    expect(lines[1].end).toBeCloseTo(8.0);
  });

  it("round-trips through serializeLRC", () => {
    const { lines } = parseLRC("[00:01.50]hello world\n[00:09.25]bye");
    const text = serializeLRC(lines);
    const reparsed = parseLRC(text);
    expect(reparsed.lines.length).toBe(2);
    expect(reparsed.lines[0].text.replace(/\s+/g, " ").trim()).toBe("hello world");
    expect(reparsed.lines[1].start).toBeCloseTo(9.25);
  });
});

describe("SRT parsing", () => {
  it("parses blocks with timestamps and strips markup", () => {
    const srt = `1
00:00:01,000 --> 00:00:04,500
Hello <i>there</i>

2
00:00:05,000 --> 00:00:07,000
Second line
across two rows
`;
    const lines = parseSRT(srt);
    expect(lines.length).toBe(2);
    expect(lines[0].text).toBe("Hello there");
    expect(lines[0].start).toBeCloseTo(1.0);
    expect(lines[0].end).toBeCloseTo(4.5);
    expect(lines[1].text).toBe("Second line across two rows");
    expect(lines[1].start).toBeCloseTo(5.0);
  });

  it("tolerates missing sequence numbers and bad blocks", () => {
    const srt = `00:00:02,000 --> 00:00:03,000
no index here

garbage block without times
`;
    const lines = parseSRT(srt);
    expect(lines.length).toBe(1);
    expect(lines[0].text).toBe("no index here");
  });
});

describe("plain text parsing", () => {
  it("creates one line per non-empty row without timings", () => {
    const lines = parsePlainText("one\n\n  two  \nthree");
    expect(lines.length).toBe(3);
    expect(lines[1].text).toBe("two");
    expect(lines[0].start).toBe(0);
    expect(lines[0].words.length).toBeGreaterThan(0);
  });
});
