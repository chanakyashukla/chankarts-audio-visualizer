// Media path resolution: the single source of truth for which file each
// media slot (background / logo / artwork) must render.
//
// Pure module - no Tauri, DOM or store imports - so the preview sync, the
// export validator and the unit tests all share exactly the same logic.
// (Historically AppShell read legacy fields here, which is how imported
// artwork and branding logos stopped reaching the renderer.)

export interface MediaSyncState {
  settings: {
    background: { type: string; imagePath: string | null };
    /** V1 logo field - kept only as a fallback for unmigrated projects. */
    overlay: { logoPath: string | null };
  };
  composition: {
    artwork: { imagePath: string | null };
    logo: { imagePath: string | null };
  };
  audio?: { coverPath: string | null } | null;
}

export interface MediaPaths {
  background: string | null;
  logo: string | null;
  artwork: string | null;
}

export type MediaSlotName = keyof MediaPaths;

/**
 * Resolve the file each media slot should render:
 * - background: only image backgrounds use a file;
 * - logo: the Branding panel's `composition.logo.imagePath` is current;
 *   the V1 `overlay.logoPath` remains a fallback for old projects;
 * - artwork: the user's imported artwork wins; the audio's embedded cover
 *   is the fallback when no artwork was imported.
 */
export function resolveMediaPaths(state: MediaSyncState): MediaPaths {
  const bg = state.settings.background;
  return {
    background: bg.type === "image" ? bg.imagePath : null,
    logo: state.composition.logo.imagePath ?? state.settings.overlay.logoPath ?? null,
    artwork: state.composition.artwork.imagePath ?? state.audio?.coverPath ?? null,
  };
}

/** Correct MIME type for the data-URL fallback loader (SVG needs a real
 *  `image/svg+xml`; a wrong type makes the browser refuse the image). */
export function imageMimeType(path: string): string {
  const ext = path.toLowerCase().split(".").pop() ?? "png";
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "svg":
      return "image/svg+xml";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "bmp":
      return "image/bmp";
    case "png":
      return "image/png";
    default:
      return `image/${ext}`;
  }
}
