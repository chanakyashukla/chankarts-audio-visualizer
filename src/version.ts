// Single source of truth for the displayed application version.
// The value is verified against package.json by tests/version.test.ts and
// the runtime version comes from the built manifests via Tauri.

export const APP_VERSION = "0.5.3";

/** Real build version from the Tauri manifest, with a safe fallback. */
export async function displayVersion(): Promise<string> {
  try {
    const { getVersion } = await import("@tauri-apps/api/app");
    return await getVersion();
  } catch {
    return APP_VERSION;
  }
}
