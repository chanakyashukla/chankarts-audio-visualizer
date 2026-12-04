// Pre-export media validation: the export must never silently render
// without images the customer configured. Pure module - no Tauri or DOM
// imports - so the engine and the unit tests share the same logic.

import type { MediaSlotName } from "../media/resolve";

export interface ExportMediaRequest {
  artwork: { enabled: boolean; imagePath: string | null };
  logo: { enabled: boolean; imagePath: string | null };
  settings: { background: { type: string; imagePath: string | null } };
}

export interface MissingMedia {
  slot: MediaSlotName;
  path: string;
}

/** Customer-facing labels for the media slots. */
export const MEDIA_LABELS: Record<MediaSlotName, string> = {
  artwork: "album artwork",
  logo: "brand logo",
  background: "background image",
};

/**
 * List the configured images the renderer does not actually hold.
 * Skips layers that are disabled or have no image configured (an artwork
 * composition without an imported image legitimately falls back to the
 * embedded cover or the neutral placeholder).
 */
export function missingExportMedia(
  request: ExportMediaRequest,
  isLoaded: (slot: MediaSlotName, path: string) => boolean,
): MissingMedia[] {
  const missing: MissingMedia[] = [];
  const check = (slot: MediaSlotName, configured: boolean, path: string | null): void => {
    if (configured && path && !isLoaded(slot, path)) missing.push({ slot, path });
  };
  check("logo", request.logo.enabled, request.logo.imagePath);
  check("artwork", request.artwork.enabled, request.artwork.imagePath);
  const bg = request.settings.background;
  check("background", bg.type === "image", bg.imagePath);
  return missing;
}

/** Customer-facing error for missing media. */
export function missingMediaMessage(missing: MissingMedia[]): string {
  const list = missing
    .map((m) => `the ${MEDIA_LABELS[m.slot]} “${m.path.split(/[\\/]/).pop() ?? m.path}”`)
    .join(", ");
  const instruction =
    missing.length > 1
      ? "Re-import them in the studio, then export again."
      : "Re-import it in the studio, then export again.";
  return `Could not load ${list}. The file may have moved or been deleted. ${instruction}`;
}
