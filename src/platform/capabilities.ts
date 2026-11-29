// Platform capability detection - the single source of truth for
// platform-specific behaviour. UI code asks capabilities, never user agents.

export type PlatformId =
  | "macos"
  | "windows"
  | "linux"
  | "ios"
  | "android"
  | "unknown";

export interface PlatformCapabilities {
  id: PlatformId;
  isDesktop: boolean;
  isMobile: boolean;
  /** Encoded video export is available on this platform. */
  videoExport: boolean;
  /** The bundled FFmpeg sidecar backend is used (desktop). */
  ffmpegSidecar: boolean;
  /** Native platform encoder backend is used (mobile). */
  nativeEncoder: boolean;
  /** USB portable data mode makes sense on this platform. */
  portableMode: boolean;
  /** Files are picked through OS dialogs / document pickers. */
  nativeFilePickers: boolean;
  /** Native share sheet is available. */
  shareSheet: boolean;
  /** Export can save into the system photo library. */
  photoLibraryExport: boolean;
  /** Touch-first interaction model. */
  touch: boolean;
}

function detectPlatform(): PlatformId {
  const tauriPlatform =
    (globalThis as unknown as { __TAURI_OS_PLUGIN_INTERNALS__?: { platform: string } })
      .__TAURI_OS_PLUGIN_INTERNALS__?.platform;
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  const raw = (tauriPlatform ?? nav?.platform ?? "").toLowerCase();
  const ua = nav?.userAgent.toLowerCase() ?? "";
  if (raw.includes("mac") || ua.includes("mac os")) return "macos";
  if (raw.includes("win") || ua.includes("windows")) return "windows";
  if (ua.includes("android")) return "android";
  if (ua.includes("iphone") || ua.includes("ipad") || ua.includes("ios")) return "ios";
  if (raw.includes("linux") || ua.includes("linux")) return "linux";
  return "unknown";
}

const PLATFORM: PlatformId = detectPlatform();

export const platform: PlatformCapabilities = {
  id: PLATFORM,
  isDesktop: PLATFORM === "macos" || PLATFORM === "windows" || PLATFORM === "linux",
  isMobile: PLATFORM === "ios" || PLATFORM === "android",
  videoExport: true,
  ffmpegSidecar: PLATFORM === "macos" || PLATFORM === "windows" || PLATFORM === "linux",
  nativeEncoder: PLATFORM === "ios" || PLATFORM === "android",
  portableMode: PLATFORM === "macos" || PLATFORM === "windows",
  nativeFilePickers: true,
  shareSheet: PLATFORM === "ios" || PLATFORM === "android",
  photoLibraryExport: PLATFORM === "ios" || PLATFORM === "android",
  touch: PLATFORM === "ios" || PLATFORM === "android" || (typeof navigator !== "undefined" && navigator.maxTouchPoints > 1),
};

export function isMobileUI(): boolean {
  return platform.isMobile || (typeof window !== "undefined" && window.innerWidth < 760);
}

/** Human-readable platform name for the About screen. */
export function platformLabel(): string {
  switch (platform.id) {
    case "macos":
      return "macOS";
    case "windows":
      return "Windows";
    case "ios":
      return "iOS";
    case "android":
      return "Android";
    case "linux":
      return "Linux";
    default:
      return "Desktop";
  }
}
