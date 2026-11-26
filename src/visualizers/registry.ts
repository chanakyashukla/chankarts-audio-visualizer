// Visualizer registry: the single source of truth for all visualizers.
// New visualizers are added by registering them here - the audio engine,
// UI and project format never need to change.

import type { Visualizer, VisualizerCategory } from "../types";
import { SPECTRUM_VISUALIZERS } from "./presets/spectrum";
import { WAVEFORM_VISUALIZERS } from "./presets/waveform";
import { GEOMETRIC_VISUALIZERS } from "./presets/geometric";
import { PARTICLE_VISUALIZERS } from "./presets/particles";
import { CINEMATIC_VISUALIZERS } from "./presets/cinematic";

export const CATEGORIES: VisualizerCategory[] = [
  "Spectrum & Equalizer",
  "Waveform & Oscilloscope",
  "Geometric & Abstract",
  "Particles & Atmosphere",
  "Cinematic & Creative",
];

const ALL: Visualizer[] = [
  ...SPECTRUM_VISUALIZERS,
  ...WAVEFORM_VISUALIZERS,
  ...GEOMETRIC_VISUALIZERS,
  ...PARTICLE_VISUALIZERS,
  ...CINEMATIC_VISUALIZERS,
];

const byId = new Map<string, Visualizer>();
for (const v of ALL) {
  if (byId.has(v.id)) {
    throw new Error(`duplicate visualizer id: ${v.id}`);
  }
  byId.set(v.id, v);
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

export const DEFAULT_VISUALIZER_ID = "classic-spectrum-bars";

export function defaultVisualizer(): Visualizer {
  return byId.get(DEFAULT_VISUALIZER_ID) ?? ALL[0];
}
