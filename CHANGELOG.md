# Changelog

All notable changes to ChankArts Audio Visualizer.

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
