// Media image cache: loads background / logo / artwork images from local
// paths and exposes them to the stage renderer.

import type { StageMedia } from "../types";
import { readFileB64, toAssetUrl } from "../projects/api";
import { imageMimeType } from "./resolve";

type Slot = keyof StageMedia;

/** Outcome of a media-slot update - lets the caller show a customer-facing
 *  error exactly once when a configured image cannot be loaded. */
export type SetMediaResult = "loaded" | "cleared" | "unchanged" | "failed";

const media: StageMedia = { background: null, logo: null, artwork: null };
const loadedPaths: Record<Slot, string | null> = { background: null, logo: null, artwork: null };
const pendingPaths: Record<Slot, string | null> = { background: null, logo: null, artwork: null };
const lastAttemptAt: Record<Slot, number> = { background: 0, logo: 0, artwork: 0 };
const listeners = new Set<() => void>();
const inFlight = new Set<Promise<unknown>>();

/** Minimum gap between load attempts per slot: store updates fire on every
 *  slider tick, so a broken path must not be retried continuously. An
 *  explicit re-import after this gap always retries. */
const RETRY_THROTTLE_MS = 2000;

function notify(): void {
  for (const cb of listeners) cb();
}

export function getMedia(): StageMedia {
  return media;
}

export function subscribeMedia(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** True when the slot currently holds the given fully-decoded image. */
export function isMediaLoaded(slot: Slot, path: string): boolean {
  return loadedPaths[slot] === path && media[slot] !== null;
}

/** Resolves once every in-flight image decode has settled. The export awaits
 *  this so a freshly imported logo/artwork is decoded before frame 1. */
export async function whenMediaReady(): Promise<void> {
  while (inFlight.size > 0) {
    await Promise.allSettled([...inFlight]);
  }
}

function loadElement(src: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

/**
 * Load a local image as a canvas-clean element.
 *
 * Images drawn onto the export canvas must not taint it (WebKit refuses
 * canvas.toBlob on tainted canvases with "The operation is insecure"), so
 * this first tries the asset URL with CORS enabled and falls back to a data
 * URL, which is always same-origin-clean.
 */
export async function loadCleanImage(path: string): Promise<HTMLImageElement> {
  try {
    return await loadElement(toAssetUrl(path), "anonymous");
  } catch {
    /* asset URL unavailable or not CORS-clean - fall back to bytes */
  }
  const b64 = await readFileB64(path);
  return loadElement(`data:${imageMimeType(path)};base64,${b64}`);
}

/**
 * Load a local image into a media slot (null clears it).
 * Returns how the slot ended up so callers can surface load failures.
 */
export async function setMediaImage(slot: Slot, path: string | null): Promise<SetMediaResult> {
  if (!path) {
    if (loadedPaths[slot] === null && media[slot] === null) return "unchanged";
    loadedPaths[slot] = null;
    media[slot] = null;
    notify();
    return "cleared";
  }
  if (pendingPaths[slot] === path) return "unchanged"; // already loading
  if (loadedPaths[slot] === path && media[slot] !== null) return "unchanged";
  const previousFailure = loadedPaths[slot] === path && media[slot] === null;
  if (previousFailure && Date.now() - lastAttemptAt[slot] < RETRY_THROTTLE_MS) {
    return "failed";
  }
  loadedPaths[slot] = path;
  lastAttemptAt[slot] = Date.now();
  pendingPaths[slot] = path;

  const attempt = (async (): Promise<SetMediaResult> => {
    try {
      const element = await loadCleanImage(path);
      if (loadedPaths[slot] !== path) return "unchanged"; // superseded
      media[slot] = element;
      notify();
      return "loaded";
    } catch {
      if (loadedPaths[slot] === path) {
        media[slot] = null;
        notify();
      }
      return "failed";
    }
  })();
  inFlight.add(attempt);
  try {
    return await attempt;
  } finally {
    inFlight.delete(attempt);
    if (pendingPaths[slot] === path) pendingPaths[slot] = null;
  }
}

export function clearMediaSlot(slot: Slot): void {
  loadedPaths[slot] = null;
  pendingPaths[slot] = null;
  lastAttemptAt[slot] = 0;
  media[slot] = null;
  notify();
}
