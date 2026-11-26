# Changelog

All notable changes to ChankArts Audio Visualizer.

## [0.2.0] - 2026-11-26

### Added
- **Whole-song video export** (MP4 / H.264 / AAC, `+faststart`): renders the
  complete track with the shared composition renderer at deterministic
  timestamps and streams frames over raw binary IPC into a bundled FFmpeg
  sidecar. See VIDEO_EXPORT.md.
  - Resolution presets: 1920×1080/1280×720/854×480 (16:9),
    1080×1920/720×1280/480×854 (9:16), 1080×1080/720×720/480×480 (1:1).
  - Quality profiles (Smaller File / Standard / High) with CRF-based x264
    settings and AAC 128–256 kbps stereo.
  - Export dialog: aspect, resolution, quality, FPS, filename/destination,
    audio inclusion, logo status, duration, estimated size (marked as
    estimate), disk-space check, live progress, cancel with full cleanup,
    success notification and Open Output Folder.
- **Bundled FFmpeg encoder** (macOS Intel + Apple Silicon binaries via Tauri
  `externalBin`; hardware-safe resolution in portable and installed modes),
  with GPLv3 compliance notices and bundled license texts
  (THIRD_PARTY_NOTICES.md).
- **Artwork Composition Studio**: artwork import (JPG/PNG/WebP), embedded
  cover extraction, crop/scale/rotate/position, rounded/circular masks,
  border/shadow/glow/blur/opacity/parallax, seven blend modes, 10 artistic
  composition styles (full background, blurred+centre, circular vinyl,
  reactive frame, radial spectrum, floating, artwork+landscape, split,
  audio-reactive, atmospheric) and artwork colour-palette extraction with
  one-click visualizer theming.
- **Logo & branding overlay** as an independent composition layer: corner
  placement, size, safe margins, opacity, shadow/glow - consistent between
  preview and export.
- **20 new general visualizers** (3D frequency landscape, oscillating
  structures, molecular motion, reactive architecture, layered radial
  spectrum, organic rings, spectrum tunnel 3D, frequency typography,
  prismatic shards, hex pulse grid, liquid particle sim, fluid surfaces,
  cascading ribbons, energy constellation, cinematic pulse field, digital
  installation, waveform weave, waveform curtain, waveform orbit, spectrum
  mirror lake) - 66 presets total.
- **8 dedicated portrait (9:16) compositions** and **8 dedicated square
  (1:1) compositions** - intentional vertical/square designs, not crops -
  with aspect filtering and per-preset composition badges in the browser.
- **Larger workspace**: bigger canvas, collapsible left/right panels,
  hide-controls mode (`H`), aspect-ratio switching (16:9 / 9:16 / 1:1),
  preview zoom with fit-to-window, fullscreen.
- **Project format v2** (`.cavproj`): aspect, composition layout, artwork and
  logo references/effects, export settings; automatic migration of v1
  projects with defaults.
- `ExportCache/` portable folder; automated export self-test harness
  (`CAV_SELFTEST_EXPORT=1`) exercising render → transport → encode → validate.

### Changed
- Shared `renderComposition` now powers both preview and export (single
  composition pipeline).
- Preset browser: category + aspect filters, composition badges, per-aspect
  thumbnails.

## [0.1.0] - 2026-11-26

### Added
- Tauri 2 desktop shell (Windows x64, macOS Intel, macOS Apple Silicon targets).
- Audio import with content-based format detection and bundled Symphonia
  decoding (MP3, WAV, FLAC, AAC, M4A/ALAC, OGG/Vorbis) plus native-engine
  fallback (AIFF, Opus, and friends). Metadata and embedded cover art
  extraction.
- Real-time audio analysis: FFT spectrum, log-spaced bands, time-domain and
  per-channel waveforms, bass/mid/treble/RMS energies, stereo width,
  spectral-flux beat detection with BPM estimation.
- 30 visualizer presets across five families (spectrum, waveform, geometric,
  particles, cinematic), each with distinct algorithms and per-preset control
  sets, generated thumbnails, search, categories, favorites and recents.
- Visual customization studio: colour modes (solid, gradient, multi-stop,
  rainbow, monochrome, neon palettes), saved colour themes, glow/bloom/blur,
  geometry and animation controls, backgrounds (solid, gradient, image, album
  artwork) and overlays (title, artist, album, custom text, logo, artwork,
  watermark).
- Lyrics Studio: LRC (incl. enhanced word tags) / SRT / plain-text import,
  LRC export, timeline editor (drag, resize, zoom, snap, scrub, follow),
  tap-sync, word-level timing, per-line and per-word style overrides, ten
  presentation styles, full typography controls.
- Project system (`.cavproj`): full-state save/open, atomic writes with
  rolling backups, validation with repair-on-load, autosave and recovery,
  media collection into portable `.assets` folders, recent projects.
- Portable mode with automatic detection and OS fallback, fully offline.
- Waveform overview with scrubbing transport, playback speed and volume.
- Keyboard shortcuts (Space, T, arrows, Cmd/Ctrl+S) and global drag-drop
  import (audio and background images).
- Automated test suites (vitest + cargo test), documentation set, generated
  application icon.

### Known limitations
- Video/file export intentionally postponed (architecture keeps the frame
  compositor export-ready).
- Opus and AIFF rely on the system audio engine (see AUDIO_FORMAT_SUPPORT.md).
- macOS and Windows builds are unsigned; macOS Gatekeeper requires
  right-click → Open on first launch.
