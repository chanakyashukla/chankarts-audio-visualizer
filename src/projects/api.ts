// Typed wrappers around the Tauri backend and native dialogs.

import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog, ask, message } from "@tauri-apps/plugin-dialog";
import type { AppPaths, DirEntry, ImportedAudio } from "../types";

export async function resolvePaths(): Promise<AppPaths> {
  return invoke<AppPaths>("resolve_paths");
}

export async function importAudio(sourcePath: string): Promise<ImportedAudio> {
  return invoke<ImportedAudio>("import_audio", { sourcePath });
}

export async function readTextFile(path: string): Promise<string> {
  return invoke<string>("read_text_file", { path });
}

export async function writeTextFile(path: string, contents: string): Promise<void> {
  await invoke("write_text_file", { path, contents });
}

export async function saveProjectFile(path: string, contents: string): Promise<void> {
  await invoke("save_project", { path, contents });
}

export async function readFileB64(path: string): Promise<string> {
  return invoke<string>("read_file_b64", { path });
}

export async function writeFileB64(path: string, data: string): Promise<void> {
  await invoke("write_file_b64", { path, data });
}

export async function listDir(path: string): Promise<DirEntry[]> {
  return invoke<DirEntry[]>("list_dir", { path });
}

export async function createDirAll(path: string): Promise<void> {
  await invoke("create_dir_all", { path });
}

export async function copyFile(from: string, to: string): Promise<void> {
  await invoke("copy_file", { from, to });
}

export async function deletePath(path: string): Promise<void> {
  await invoke("delete_path", { path });
}

export async function fileExists(path: string): Promise<boolean> {
  return invoke<boolean>("file_exists", { path });
}

export async function appendLog(messageText: string): Promise<void> {
  await invoke("append_log", { message: messageText });
}

export async function revealInFinder(path: string): Promise<void> {
  await invoke("reveal_in_finder", { path });
}

export function toAssetUrl(path: string): string {
  return convertFileSrc(path);
}

export function joinPath(...parts: string[]): string {
  // Windows and POSIX both accept "/" in practice; keep "/" as the portable
  // separator and normalize duplicated slashes.
  return parts
    .filter((p) => p.length > 0)
    .join("/")
    .replace(/\/{2,}/g, "/");
}

export function parentDir(path: string): string {
  const idx = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return idx > 0 ? path.slice(0, idx) : path;
}

export function fileNameOf(path: string): string {
  const idx = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return idx >= 0 ? path.slice(idx + 1) : path;
}

/* ----------------------------- dialogs ----------------------------- */

const AUDIO_FILTERS = {
  name: "Audio files",
  extensions: ["mp3", "wav", "flac", "m4a", "aac", "ogg", "oga", "aiff", "aif", "opus", "wma", "webm"],
};

export async function pickAudioFiles(): Promise<string[]> {
  const result = await openDialog({
    multiple: true,
    filters: [AUDIO_FILTERS],
    title: "Import audio",
  });
  if (!result) return [];
  return Array.isArray(result) ? result : [result];
}

export async function pickImageFile(): Promise<string | null> {
  const result = await openDialog({
    multiple: false,
    filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"] }],
    title: "Choose image",
  });
  if (!result) return null;
  return Array.isArray(result) ? result[0] : result;
}

export async function pickProjectFile(): Promise<string | null> {
  const result = await openDialog({
    multiple: false,
    filters: [{ name: "ChankArts projects", extensions: ["cavproj"] }],
    title: "Open project",
  });
  if (!result) return null;
  return Array.isArray(result) ? result[0] : result;
}

export async function pickLyricFile(): Promise<string | null> {
  const result = await openDialog({
    multiple: false,
    filters: [{ name: "Lyric files", extensions: ["lrc", "srt", "txt"] }],
    title: "Import lyrics",
  });
  if (!result) return null;
  return Array.isArray(result) ? result[0] : result;
}

export async function askSaveProjectPath(defaultName: string): Promise<string | null> {
  return saveDialog({
    title: "Save project",
    defaultPath: defaultName.endsWith(".cavproj") ? defaultName : `${defaultName}.cavproj`,
    filters: [{ name: "ChankArts projects", extensions: ["cavproj"] }],
  });
}

export async function askSaveVideoPath(defaultName: string): Promise<string | null> {
  return saveDialog({
    title: "Export video",
    defaultPath: defaultName.endsWith(".mp4") ? defaultName : `${defaultName}.mp4`,
    filters: [{ name: "MP4 video", extensions: ["mp4"] }],
  });
}

export async function askSaveLyricPath(defaultName: string): Promise<string | null> {
  return saveDialog({
    title: "Export lyrics",
    defaultPath: defaultName.endsWith(".lrc") ? defaultName : `${defaultName}.lrc`,
    filters: [{ name: "LRC lyric files", extensions: ["lrc"] }],
  });
}

export async function confirmAction(title: string, text: string): Promise<boolean> {
  return ask(text, { title, kind: "warning" });
}

export async function showInfo(title: string, text: string): Promise<void> {
  await message(text, { title, kind: "info" });
}

export async function showError(title: string, text: string): Promise<void> {
  await message(text, { title, kind: "error" });
}
