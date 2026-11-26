// Lyric defaults and the style catalogue.

import type { LyricStyleId, LyricsState, LyricTypography } from "../types";

export const DEFAULT_LYRIC_TYPOGRAPHY: LyricTypography = {
  fontFamily: "System Sans",
  fontSize: 64,
  fontWeight: 700,
  letterSpacing: 0,
  lineHeight: 1.25,
  align: "center",
  posX: 0,
  posY: 0.22,
  textColor: "#ffffff",
  gradientText: false,
  gradientColor2: "#00e5ff",
  outline: 0,
  outlineColor: "#000000",
  shadow: 0.5,
  shadowColor: "#000000",
  glow: 0.35,
  glowColor: "#00e5ff",
  backgroundBox: 0,
  backgroundColor: "#0b0e1f",
  textTransform: "none",
  animationSpeed: 1,
  transitionDuration: 0.35,
  highlightColor: "#00e5ff",
  highlightMode: "fill",
  inactiveOpacity: 0.4,
};

export const DEFAULT_LYRICS_STATE: LyricsState = {
  enabled: true,
  style: "standard-centered",
  lines: [],
  typography: { ...DEFAULT_LYRIC_TYPOGRAPHY },
  globalOffset: 0,
  showRomanization: false,
};

export interface LyricStyleInfo {
  id: LyricStyleId;
  name: string;
  description: string;
}

export const LYRIC_STYLES: LyricStyleInfo[] = [
  {
    id: "standard-centered",
    name: "Standard Centered",
    description: "Clean centred lyrics with gentle fade transitions.",
  },
  {
    id: "karaoke-highlight",
    name: "Karaoke Highlight",
    description: "Words light up one by one as they are sung.",
  },
  {
    id: "one-word",
    name: "One Word at a Time",
    description: "A single, bold word at the centre of attention.",
  },
  {
    id: "scrolling",
    name: "Scrolling Lyrics",
    description: "The whole song scrolls smoothly past the playhead.",
  },
  {
    id: "fade-in-out",
    name: "Fade In / Out",
    description: "Long soft fades with a slow upward drift.",
  },
  {
    id: "typewriter",
    name: "Typewriter",
    description: "Text types itself out character by character.",
  },
  {
    id: "cinematic",
    name: "Cinematic Typography",
    description: "Wide-tracked uppercase type with a slow camera push.",
  },
  {
    id: "kinetic-words",
    name: "Kinetic Words",
    description: "Words pop and swing into place as they land.",
  },
  {
    id: "current-and-next",
    name: "Current + Next Line",
    description: "The active line with the next line previewed below.",
  },
  {
    id: "audio-reactive",
    name: "Audio Reactive",
    description: "Type that breathes and glows with the music.",
  },
];

/** Local font families only - no remote font dependencies. */
export const FONT_FAMILIES: { value: string; label: string; css: string }[] = [
  { value: "System Sans", label: "System Sans", css: "system-ui, -apple-system, sans-serif" },
  { value: "Rounded", label: "Rounded", css: "ui-rounded, 'Trebuchet MS', sans-serif" },
  { value: "Serif", label: "Serif", css: "Georgia, 'Times New Roman', serif" },
  { value: "Mono", label: "Mono", css: "ui-monospace, 'Courier New', monospace" },
  { value: "Condensed", label: "Condensed", css: "'Arial Narrow', 'Helvetica Neue', sans-serif" },
  { value: "Display", label: "Display", css: "'Arial Black', 'Helvetica Neue', sans-serif" },
];

export function fontCss(familyValue: string): string {
  return FONT_FAMILIES.find((f) => f.value === familyValue)?.css ?? FONT_FAMILIES[0].css;
}
