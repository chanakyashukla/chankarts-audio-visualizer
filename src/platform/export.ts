// Platform export backend selection.
//
// Desktop: the bundled FFmpeg sidecar pipeline (validated end-to-end).
// Mobile: the same shared frame renderer feeds a platform-native encoder
// (AVFoundation on iOS, MediaCodec/MediaMuxer on Android) through a Tauri
// mobile plugin. The native plugin is compiled only in mobile builds; until
// it is present the capability reports honestly instead of pretending.

import { platform } from "./capabilities";

export type ExportBackendId = "ffmpeg-sidecar" | "native-encoder" | "unavailable";

export interface ExportBackendInfo {
  id: ExportBackendId;
  label: string;
  available: boolean;
  detail: string;
}

export function exportBackend(): ExportBackendInfo {
  if (platform.ffmpegSidecar) {
    return {
      id: "ffmpeg-sidecar",
      label: "ChankArts encoder",
      available: true,
      detail: "Bundled H.264/AAC encoder",
    };
  }
  if (platform.nativeEncoder) {
    // The native mobile encoder plugin registers itself at runtime when the
    // platform build includes it (see src-tauri/mobile/).
    const registered =
      (globalThis as unknown as { __CHANKARTS_NATIVE_ENCODER__?: boolean })
        .__CHANKARTS_NATIVE_ENCODER__ === true;
    return registered
      ? {
          id: "native-encoder",
          label: "Native encoder",
          available: true,
          detail: platform.id === "ios" ? "AVFoundation" : "MediaCodec",
        }
      : {
          id: "unavailable",
          label: "Encoder unavailable",
          available: false,
          detail: "This build does not include the native encoder module.",
        };
  }
  return {
    id: "unavailable",
    label: "Encoder unavailable",
    available: false,
    detail: "No encoder backend for this platform.",
  };
}

/** Export quality options appropriate to the device class. */
export function availableExportResolutions(): {
  width: number;
  height: number;
  label: string;
}[] {
  if (platform.isMobile) {
    return [
      { width: 854, height: 480, label: "480p" },
      { width: 1280, height: 720, label: "720p" },
      { width: 1920, height: 1080, label: "1080p" },
    ];
  }
  return [
    { width: 1920, height: 1080, label: "1080p" },
    { width: 1280, height: 720, label: "720p" },
    { width: 854, height: 480, label: "480p" },
  ];
}
