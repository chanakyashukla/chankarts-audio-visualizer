// Visualizer registry: the single source of truth for all visualizers.
// New visualizers are added by registering them here - the audio engine,
// UI and project format never need to change.

import type { Aspect, Visualizer, VisualizerCategory } from "../types";
import { SPECTRUM_VISUALIZERS } from "./presets/spectrum";
import { WAVEFORM_VISUALIZERS } from "./presets/waveform";
import { GEOMETRIC_VISUALIZERS } from "./presets/geometric";
import { PARTICLE_VISUALIZERS } from "./presets/particles";
import { CINEMATIC_VISUALIZERS } from "./presets/cinematic";
import { EXPERIMENTAL_A } from "./presets/experimental-a";
import { EXPERIMENTAL_B } from "./presets/experimental-b";
import { PORTRAIT_VISUALIZERS } from "./presets/portrait";
import { SQUARE_VISUALIZERS } from "./presets/square";

export const CATEGORIES: VisualizerCategory[] = [
  "Spectrum & Equalizer",
  "Waveform & Oscilloscope",
  "Geometric & Abstract",
  "Particles & Atmosphere",
  "Cinematic & Creative",
  "Portrait & Vertical",
  "Square & Social",
];

export const ALL_ASPECTS: Aspect[] = ["landscape", "portrait", "square"];

const ALL: Visualizer[] = [
  ...SPECTRUM_VISUALIZERS,
  ...WAVEFORM_VISUALIZERS,
  ...GEOMETRIC_VISUALIZERS,
  ...PARTICLE_VISUALIZERS,
  ...CINEMATIC_VISUALIZERS,
  ...EXPERIMENTAL_A,
  ...EXPERIMENTAL_B,
  ...PORTRAIT_VISUALIZERS,
  ...SQUARE_VISUALIZERS,
];

const byId = new Map<string, Visualizer>();
for (const v of ALL) {
  if (byId.has(v.id)) {
    throw new Error(`duplicate visualizer id: ${v.id}`);
  }
  byId.set(v.id, v);
}

/** Composition formats a visualizer supports (defaults to all). */
export function visualizerAspects(v: Visualizer): Aspect[] {
  return v.aspects ?? ALL_ASPECTS;
}

export function supportsAspect(v: Visualizer, aspect: Aspect | "all"): boolean {
  return aspect === "all" || visualizerAspects(v).includes(aspect);
}

export function allVisualizers(): Visualizer[] {
  return ALL;
}

export function visualizerById(id: string): Visualizer | null {
  return byId.get(id) ?? null;
}

export function visualizersByCategory(category: VisualizerCategory): Visualizer[] {
  return ALL.filter((v) => v.category === category);
}

/** Case-insensitive search across name, description and category. */
export function searchVisualizers(query: string): Visualizer[] {
  const q = query.trim().toLowerCase();
  if (!q) return ALL;
  return ALL.filter(
    (v) =>
      v.name.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q) ||
      v.id.includes(q),
  );
}

/** Combined browser query: text search + category + aspect filters. */
export function browseVisualizers(opts: {
  query?: string;
  category?: VisualizerCategory | "all";
  aspect?: Aspect | "all";
}): Visualizer[] {
  let list = searchVisualizers(opts.query ?? "");
  if (opts.category && opts.category !== "all") {
    list = list.filter((v) => v.category === opts.category);
  }
  if (opts.aspect) {
    list = list.filter((v) => supportsAspect(v, opts.aspect as Aspect | "all"));
  }
  return list;
}

export const DEFAULT_VISUALIZER_ID = "classic-spectrum-bars";

export function defaultVisualizer(): Visualizer {
  return byId.get(DEFAULT_VISUALIZER_ID) ?? ALL[0];
}
