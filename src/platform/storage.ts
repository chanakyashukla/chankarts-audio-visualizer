// Platform storage: one place that knows where workspace data lives.
// Desktop resolves the portable USB layout; mobile uses the app sandbox.
// Both are resolved by the Rust backend (`resolve_paths`).

import type { AppPaths } from "../types";
import { resolvePaths, joinPath, createDirAll } from "../projects/api";
import { platform } from "./capabilities";

let cached: AppPaths | null = null;

export async function workspacePaths(): Promise<AppPaths> {
  if (!cached) {
    cached = await resolvePaths();
  }
  return cached;
}

export function currentWorkspace(): AppPaths | null {
  return cached;
}

/** Ensure the standard workspace folders exist (first-run on any platform). */
export async function ensureWorkspaceFolders(): Promise<void> {
  const p = await workspacePaths();
  for (const dir of [p.projects, p.presets, p.mediaCache, p.exportCache, p.logs]) {
    await createDirAll(dir).catch(() => undefined);
  }
}

export async function projectsDir(): Promise<string> {
  return (await workspacePaths()).projects;
}

export async function mediaImportDir(): Promise<string> {
  const p = await workspacePaths();
  return joinPath(p.mediaCache, "Imported");
}

/**
 * Copy a picked file into the managed workspace so it stays available after
 * the picker session ends (required on mobile security-scoped access; also
 * used by "Collect media" on desktop).
 */
export async function importIntoWorkspace(
  sourcePath: string,
  kind: "audio" | "artwork",
): Promise<string> {
  const p = await workspacePaths();
  const dir =
    kind === "audio"
      ? joinPath(p.mediaCache, "Imported")
      : joinPath(p.mediaCache, "Artwork");
  await createDirAll(dir);
  const name = sourcePath.split(/[\\/]/).pop() ?? "imported.bin";
  const target = joinPath(dir, name);
  const { copyFile, fileExists } = await import("../projects/api");
  if (target !== sourcePath) {
    await copyFile(sourcePath, target);
  }
  void fileExists;
  return target;
}

/** Portable USB mode is a desktop concept only (documented honestly). */
export function portableModeAvailable(): boolean {
  return platform.portableMode;
}
