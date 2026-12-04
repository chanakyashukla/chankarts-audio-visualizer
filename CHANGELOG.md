# Changelog

All notable changes to ChankArts Audio Visualizer.

## [0.5.3] - 2026-12-04

### Fixed - album artwork quality in exported video
- The preview media sync loaded the artwork slot from the audio's embedded
  cover (`audio.coverPath`) instead of the artwork the user imported
  (`composition.artwork.imagePath`), so exports rendered the embedded cover
  (often a small JPEG) or the neutral placeholder instead of the imported
  high-resolution file - acceptable at preview size, visibly soft at 1080p.
  The sync now resolves from the current composition state with the embedded
  cover kept as a fallback (`src/media/resolve.ts`).
- Artwork, logo and background draws now request high-quality image
  resampling (`imageSmoothingQuality = "high"`).

### Fixed - Branding logo not appearing
- The media sync read the V1 legacy field `settings.overlay.logoPath`,
  which the Branding panel never writes (it writes
  `composition.logo.imagePath`), so imported logos never reached the
  renderer in preview, export or Live Performance. The logo now resolves
  from the composition state with the legacy field as a fallback.
- The export now waits for in-flight image decodes and fails with a
  customer-facing message if a configured artwork/logo/background image
  cannot be loaded, instead of silently exporting without it.
- The Live projector output window now loads the images from the
  composition broadcast (it has its own module context) and receives a
  rebroadcast when it opens.

### Added
- SVG images selectable in the image picker; data-URL fallback loader now
  uses correct MIME types (notably `image/svg+xml`).
- Export self-test now drives the REAL customer path (project-store
  imports instead of poking media slots), generates a deterministic
  2048px reference artwork and a transparent PNG logo, and records which
  images actually reached the renderer.
- 31 new tests (145 total): media path resolution, export media
  validation, branding logo rendering, artwork export-resolution
  rendering, artwork/logo persistence through save/reopen.

## [0.5.2] - 2026-12-01

### Changed - commercial UI polish
- Settings reorganised into Storage / Project & Backup / Audio analysis /
  Help & Licensing / About with customer-friendly wording. Absolute paths
  and technical diagnostics moved into a collapsed Advanced/Diagnostics
  section. "Create backup" replaces internal jargon.
- Premium dialog simplified: shared features presented once, Premium framed
  as what it actually adds (premium-preset export + priority support). The
  real price (\u20b9499) is shown before checkout. No entitlements changed,
  no benefits invented.
- "Legal Notices & Third-Party Licences" renamed to "Open-source
  acknowledgements" - clean in-app list; full licence texts still ship in
  the release package Legal folder.
- About shows the real build version from the manifests (version display is
  now covered by tests).
- The song transport appears only where audio playback is relevant (Visualizer
  Studio, Lyrics Studio, Home when audio is loaded); Settings, My Projects and
  My Presets no longer show an empty transport. Live Performance keeps its
  dedicated status strip.
- My Presets and My Projects: designed empty states with clear actions and
  accurate save-status wording.

## [0.5.1] - 2026-11-30

### Added
- **Fullscreen on This Screen** - turn the current display into the live
  performance screen with no projector required: visuals only, a minimal
  floating overlay (previous / next / blackout / freeze / exit) that
  auto-hides, and keyboard shortcuts (Esc, Space, B, N, P) that never fire
  while typing. External projector mode is preserved as an option and
  disables gracefully when no second display is connected.
- Compact **live status strip** replaces the song transport while in Live
  Performance (input device, signal, clipping, blackout/freeze state).

### Fixed
- Live workspace is now genuinely responsive: three columns ≥1280px, two
  columns (with a full-width Display row) 768-1279px, single column below -
  no horizontal overflow at 1440x900 or any tested size, with minmax(0,..)
  sizing and wrap-safe controls.
- All Live controls remain reachable vertically (viewport-aware 100dvh shell,
  scrollable content, transport strip reserved in layout).
- N / P preset shortcuts now actually switch visualizers (events were
  dispatched but unhandled).
- Display panel clearly labels "This Screen" vs external displays with names
  and resolutions; switching display modes never resets audio input or scenes.

## [0.5.0] - 2026-11-29

### Added
- **LIVE PERFORMANCE MODE** - turn live music into real-time visuals with no
  song file, no export and no internet:
  - Native audio capture (CPAL / CoreAudio / WASAPI) with dynamic device
    enumeration, mono/stereo selection, 44.1/48 kHz negotiation and
    honest device-disconnect warnings (never silent switching).
  - Real-time DSP outside the audio callback: RT-safe ring buffer, windowed
    FFT (2048), 64 log-spaced bands, RMS/peak, spectral centroid/flux,
    transient + beat detection with BPM, clipping and noise-floor tracking.
  - Live visual response controls: sensitivity, gain, bass/mid/treble
    response, beat sensitivity, smoothing, attack/release, motion, noise
    gate + threshold with one-click calibration, and reduced-flash visual
    safety mode.
  - All 66 visualizers run from live input through the shared composition
    renderer (premium gating respected).
  - **Projector output**: a separate chrome-less window that can be opened
    fullscreen on any detected display (laptop keeps the control panel),
    with instant **Blackout**, **Freeze/Resume**, Esc/B/Space/N/P shortcuts,
    cursor auto-hide and graceful disconnection handling.
  - **Live Scenes**: save and hot-swap prepared looks (visualizer, colours,
    response profile) mid-show, stored as reusable content.
  - 5-step **Live Setup Wizard** (input, signal test, display, visualizer,
    go live) with skip and reopen from the studio.
  - Performance presets (Performance / Balanced / High Quality).
  - Live Performance entry on Home with dedicated Live Studio.
  - Privacy: live audio is analysed on-device only - never recorded, saved
    or uploaded. Microphone access is requested only when live mode starts
    (macOS usage description configured).
  - Export is disabled while live mode is active (predictable resources).

### Testing
- 7 Rust DSP tests (sine RMS/peak accuracy, bass/treble placement, spectral
  centroid, clipping, 120 BPM pulse-train detection, silence) + 9 live
  engine/scene tests; all previous suites intact (102 frontend + 22 Rust).

## [0.4.0] - 2026-11-26

### Added
- **Cross-platform foundation**: platform abstraction layer
  (`src/platform/` - capabilities, storage, media picker, export backend,
  sharing) with honest per-platform capability reporting (PLATFORMS.md).
- **Universal macOS build** (x86_64 + arm64 in one .app) with merged encoder
  sidecars for both architectures.
- **Windows / iOS / Android build automation** (`.github/workflows/build.yml`)
  with native runners, signing via repository secrets, and an automated
  factory-sealed packaging audit step.
- **Mobile-ready interface**: responsive layout for phones/tablets (single
  column workspace, scrollable nav, full-width panels and dialogs) while the
  desktop studio layout is preserved.
- **First-run unboxing experience**: 5-screen animated welcome, interactive
  studio map, workflow walkthrough, visualizer showcase and export
  introduction - with Skip/Back/Continue, completion state stored separately
  from project data, and replay from Settings.
- **Interactive guided tour** with real-UI spotlights over navigation,
  import, presets, preview, aspect selector, artwork/text/branding tabs,
  export, lyrics, projects and settings (skip/back/exit/replay).
- **ChankArts Showcase sample project** - fully generated original content
  (synthesized chord-pad audio + generated artwork), optional, deletable,
  never the default project.
- **Customer-first empty states** for Projects, Media Library and Presets.
- **Factory-sealed release packaging** (`tools/package_release.py`): strict
  allowlist staging into `ChankArts Audio Visualizer v0.4.0/`, checksums, and
  an audit that fails the release on any leaked project, media, logs, dev
  entitlement override or developer-machine path.

### Changed
- About screen shows the running platform; user documentation split from
  developer documentation (USER_GUIDE.md added).
- Rust tooling note: distribution targets installed for
  `aarch64-apple-darwin`, `aarch64-linux-android`, `x86_64-linux-android`.

## [0.3.0] - 2026-11-26

### Added
- **Song Title & Artist Typography Studio**: independent text elements with
  font families, size/weight/italic, colours, letter/line spacing, alignment,
  transform, outline/shadow/glow, background panel, max width and wrapping -
  plus drag-to-position on the preview, X/Y/scale controls, centre/reset/fit
  actions, safe-area guides, clipping warnings and **independent layouts per
  aspect ratio** (16:9 / 9:16 / 1:1) with one-click "Fit All Text to Frame".
- **Premium collection**: 10 high-value visualizers classified as Premium
  with clear badges and lock indicators; preview is free, export honours the
  entitlement system.
- **Entitlement architecture** (`src/licensing/`): centralised free/licensed
  gating for premium visualizers and watermark removal, enforced in engine
  logic. Development-only override via `CAV_DEV_ENTITLEMENTS` (inert in
  production). No payment processing or licence keys in this build.
- **Free-tier export watermark**: subtle ChankArts mark (visible in preview
  exactly as exported), removable only with the watermark entitlement.
- **Export priority**: starting an export pauses audio playback and stands
  the preview render loop down; studio state is fully restored after export
  or cancellation without auto-resuming playback.
- About & Legal: © 2026 Chanakya Shukla. All Rights Reserved., ChankArts
  Digital Labs, website/contact, "Made in India 🇮🇳", and a dedicated
  Legal Notices & Third-Party Licences section (plus LICENSING.md).

### Changed
- Visualizer library reorganised into nine families (Spectrum & Equalizer,
  Waveform, Geometric, Particles, Cinematic, Ambient & Atmospheric,
  Experimental, Portrait & Vertical, Square & Social) - 66 presets total.
- All preset counts in the interface now come dynamically from the registry
  (no hardcoded numbers).
- Export dialog shows a ChankArts-branded technical panel (format, codecs,
  resolution, FPS, quality, progress) - no third-party encoder banners or
  URLs anywhere in the user interface; encoder diagnostics go to logs only.
- Lyrics Studio layout repaired: consistent panel widths and spacing,
  independently scrollable panels, collapsible inspector, responsive rules
  for 1280×800 and 1024×700 windows.
- Home screen rewritten around the actual release feature set.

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
