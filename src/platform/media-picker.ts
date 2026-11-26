// Platform media picking. Wraps the native dialogs (Finder/Explorer on
// desktop, document picker / SAF on iOS and Android via the same plugin).

import {
  pickAudioFiles as pickAudio,
  pickImageFile as pickImage,
} from "../projects/api";
import { importIntoWorkspace } from "./storage";
import { platform } from "./capabilities";

export interface PickedMedia {
  /** Workspace path (mobile always copies; desktop keeps the source path). */
  path: string;
  originalPath: string;
  copied: boolean;
}

export async function importAudioFiles(): Promise<PickedMedia[]> {
  const picked = await pickAudio();
  const out: PickedMedia[] = [];
  for (const path of picked) {
    if (platform.isMobile) {
      const target = await importIntoWorkspace(path, "audio");
      out.push({ path: target, originalPath: path, copied: true });
    } else {
      out.push({ path, originalPath: path, copied: false });
    }
  }
  return out;
}

export async function importArtworkImage(): Promise<PickedMedia | null> {
  const picked = await pickImage();
  if (!picked) return null;
  if (platform.isMobile) {
    const target = await importIntoWorkspace(picked, "artwork");
    return { path: target, originalPath: picked, copied: true };
  }
  return { path: picked, originalPath: picked, copied: false };
}
