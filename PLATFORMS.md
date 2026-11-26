# Platform Compatibility Matrix — v0.4.0

Audit of every subsystem per platform. Legend: ✅ supported & tested ·
🟡 implemented, requires platform runner/device to verify · ⛔ not possible
in this build environment (documented reason).

| Subsystem | macOS Intel | macOS ARM64 | Windows x64 | iOS | Android |
|---|---|---|---|---|---|
| React/TS frontend (66 visualizers, typography, lyrics, artwork) | ✅ | 🟡 (universal) | 🟡 | 🟡 (responsive UI) | 🟡 (responsive UI) |
| Rust backend (projects, decoding, portable paths) | ✅ | 🟡 | 🟡 | 🟡 (sandbox paths) | 🟡 (sandbox paths) |
| Audio import (Symphonia decode → WAV cache) | ✅ | 🟡 | 🟡 | 🟡 | 🟡 |
| Native file pickers (dialog plugin) | ✅ | 🟡 | 🟡 | 🟡 (Files/Photos) | 🟡 (SAF) |
| MP4 export (H.264/AAC) | ✅ FFmpeg sidecar | 🟡 FFmpeg sidecar | 🟡 FFmpeg sidecar | 🟡 AVFoundation backend required | 🟡 MediaCodec backend required |
| Bundled encoder binary | ✅ (x64 + arm64) | ✅ (universal merge) | 🟡 (windows exe needed) | n/a (no process spawn) | 🟡 (jniLibs ffmpeg) |
| Entitlements / watermark | ✅ | 🟡 | 🟡 | 🟡 | 🟡 |
| Portable USB data mode | ✅ | 🟡 | 🟡 | ⛔ managed sandbox | ⛔ managed sandbox |
| Onboarding / first-run / sample project | ✅ | 🟡 | 🟡 | 🟡 | 🟡 |
| Project compatibility (.cavproj v2) | ✅ | 🟡 | 🟡 | 🟡 | 🟡 |

## Desktop-only dependencies identified in the audit

- `src-tauri/src/export/mod.rs` - spawns the FFmpeg sidecar via
  `std::process::Command` (desktop only). Mobile export selects a native
  backend through `src/platform/export.ts` (`ExportBackendId`).
- `state.rs` portable-root walk (USB layout) - desktop only; mobile always
  resolves to the app sandbox fallback, which the same code provides.
- `reveal_in_finder` (Finder/Explorer) - desktop only; `platform/sharing.ts`
  falls back to the native share sheet on mobile.

## Filesystem assumptions migrated to `src/platform/`

- `storage.ts` - workspace folders, media import copies (mobile always copies
  picked files into managed storage so security-scoped access ends cleanly).
- `media-picker.ts` - audio/artwork picking per platform.
- `export.ts` - encoder backend + resolution ladder per device class.
- `sharing.ts` - share sheet vs reveal-in-folder.

## Mobile encoder architecture (Phase 5)

The export pipeline is split exactly as required: deterministic frame
generation (shared `renderComposition`, identical on all platforms) and
encoding (pluggable backend):

- **Desktop** - JPEG frames over raw IPC into the bundled FFmpeg
  (validated end-to-end).
- **Android** - the same FFmpeg command line runs against a packaged
  `libffmpeg.so` extracted to the app's native library dir (architecture
  keeps the entire desktop pipeline; see `exportBackend()`).
- **iOS** - process spawning is prohibited; the frame source is designed to
  feed `AVAssetWriter` through a Swift Tauri plugin
  (`src-tauri/mobile/ios/VideoEncoderPlugin.swift`).

Status honesty: the mobile encoder backends are wired through the capability
layer and report their true state at runtime (`exportBackend().available`).
They are compiled only in mobile builds; no mobile build was produced on this
machine for iOS (no Xcode) and the Android build is verified only as far as
this machine allows - see HANDOVER.md for exact status.
