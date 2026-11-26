// Media image cache: loads background / logo / artwork images from local
// paths and exposes them to the stage renderer.

import type { StageMedia } from "../types";
import { readFileB64, toAssetUrl } from "../projects/api";

type Slot = keyof StageMedia;

const media: StageMedia = { background: null, logo: null, artwork: null };
const loadedPaths: Record<Slot, string | null> = { background: null, logo: null, artwork: null };
const listeners = new Set<() => void>();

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

function loadElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

/** Load a local image file into a media slot (null clears it). */
export async function setMediaImage(slot: Slot, path: string | null): Promise<void> {
  if (loadedPaths[slot] === path) return;
  loadedPaths[slot] = path;
  if (!path) {
    media[slot] = null;
    notify();
    return;
  }
  try {
    let element: HTMLImageElement;
    try {
      element = await loadElement(toAssetUrl(path));
    } catch {
      // Fallback: load bytes through the backend as a data URL.
      const b64 = await readFileB64(path);
      const ext = path.toLowerCase().split(".").pop() ?? "png";
      const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
      element = await loadElement(`data:${mime};base64,${b64}`);
    }
    if (loadedPaths[slot] !== path) return; // superseded
    media[slot] = element;
    notify();
  } catch {
    if (loadedPaths[slot] === path) {
      media[slot] = null;
      notify();
    }
  }
}

export function clearMediaSlot(slot: Slot): void {
  loadedPaths[slot] = null;
  media[slot] = null;
  notify();
}
