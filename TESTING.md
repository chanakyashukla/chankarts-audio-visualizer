# Testing

## Automated tests

### Frontend (vitest)

```bash
npm test           # run all suites
npm run test:watch # watch mode
```

| Suite | Coverage |
|-------|----------|
| `tests/registry.test.ts` | 66 visualizers (nine families), unique ids, complete controls, exact **premium/standard classification (10/56)**, aspect filtering, **behavioural distinctness** (stub-2D render fingerprints must differ), determinism |
| `tests/licensing.test.ts` | entitlement defaults, licensed unlocks, watermark policy, future feature keys, subscribers, reset |
| `tests/typography.test.ts` | text-element validation/sanitizing, per-aspect layouts, measurement, **clipping detection**, **fit-to-frame keeps text in frame for all three aspects**, rendering on/off |
| `tests/lyrics-parse.test.ts` | LRC (basic, multi-timestamp, offset, enhanced word tags), SRT (markup stripping, tolerating bad blocks), plain text, LRC round-trip |
| `tests/lyrics-timing.test.ts` | line ends, active-line lookup, global offset, word progress, word time distribution, nudges/resize/tap mutations |
| `tests/lyrics-render.test.ts` | all 10 presentation styles draw text at the right times, global offset, per-line overrides |
| `tests/settings-analysis.test.ts` | settings merge/sanitize/repair, FFT band mapping, band energies, smoothing, **beat detection on synthetic pulse trains** |
| `tests/projects.test.ts` | `.cavproj` v2 round trip (composition/artwork/logo/**title & artist text**/export settings), v1→v2 migration, damaged-file repair with issue reporting, app-settings sanitization |

Renderer tests use a recording stub of `CanvasRenderingContext2D`
(`tests/helpers/stubContext.ts`) so they run headless in the node
environment.

### Rust (cargo)

```bash
cd src-tauri && cargo test
```

Covers: WAV header correctness, waveform peak computation, atomic text
writes, base64 IO, timestamp conversion, rolling project backups,
portable-root layout detection and **FFmpeg argument construction**
(x264/CRF/faststart/AAC wiring).

### Export pipeline (end-to-end, automated)

```bash
CAV_SELFTEST_EXPORT=1 "/path/to/ChankArts Audio Visualizer.app/Contents/MacOS/chankarts-audio-visualizer"
# then inspect Data/selftest-result.json and ExportCache/selftest.mp4
```

The self-test renders a real composition (visualizer + artwork) from a
generated tone, streams frames through raw IPC, encodes with the bundled
encoder and validates the MP4 with the bundled ffprobe. `status: ok`
includes the measured duration/streams.

### Static checks

```bash
npm run typecheck   # strict TypeScript
npm run lint        # ESLint (typescript-eslint)
npm run build:ui    # typecheck + production bundle
```

## Manual QA checklist

Audio import & playback
- [ ] Import MP3, WAV, FLAC, M4A, OGG via file picker
- [ ] Import the same via drag & drop onto the window
- [ ] Play/pause/seek (waveform click, keyboard, transport)
- [ ] Volume and playback speed respond immediately
- [ ] Metadata (title/artist) appears; cover art shows in Album artwork mode
- [ ] A corrupt/unsupported file produces a clear error, app stays usable

Analysis & visualizers
- [ ] Visuals react to bass/mid/treble; beats trigger reactive styles
- [ ] All 66 presets render distinctly and animate (30 original + 20 new +
      8 portrait + 8 square)
- [ ] Portrait and square designs look intentionally composed at 9:16 / 1:1
- [ ] Aspect switching re-frames the preview; aspect badges/filters work
- [ ] Every slider in the right panel visibly changes the preview
- [ ] Colour modes (solid/gradient/multi/rainbow/mono/neon) all work
- [ ] Background image/artwork/vignette/blur work; missing image warns
- [ ] Overlays (title/artist/album/custom/logo/artwork/watermark) render
- [ ] Reset-to-default and Save preset work; saved preset restores state
- [ ] Favorites, recents, search and category filters work
- [ ] Fullscreen preview (⛶) works and re-renders at the right size
- [ ] Collapsible panels, hide-controls (H) and zoom/fit enlarge the preview

Artwork studio
- [ ] Artwork import (JPG/PNG/WebP) + embedded artwork extraction
- [ ] All 10 composition styles render and differ clearly
- [ ] Crop/scale/rotate/position, masks, border/shadow/glow/blur/opacity work
- [ ] Blend modes change the look; parallax + audio-reactive options work
- [ ] Palette extraction lists colours; "Use as visualizer colours" themes
- [ ] Logo: corner placement, size, margins, opacity, shadow/glow
- [ ] Logo appears identically in preview and exported video

Typography studio (title & artist)
- [ ] Title and artist toggle independently and take separate styling
- [ ] Font families, size, weight, italic, spacing, alignment, transform
- [ ] Outline/shadow/glow/background panel all render in preview and export
- [ ] Drag-to-position on preview works; X/Y/scale sliders stay in sync
- [ ] Centre / Reset / Fit All Text to Frame keep text inside the frame
- [ ] Switching 16:9 → 9:16 → 1:1 preserves per-aspect layouts (no clipping)
- [ ] Clipping warning appears when a layout overflows; disappears after Fit
- [ ] Safe-area guides show only in edit mode and never appear in exports

Licensing & watermark
- [ ] Premium badges + locks visible; premium presets previewable
- [ ] Exporting a premium visualizer without licence is blocked with a
      clear message (enforced even if UI state is manipulated)
- [ ] Free exports contain the subtle ChankArts watermark (bottom centre)
- [ ] With `CAV_DEV_ENTITLEMENTS=watermarkRemoval` the watermark is gone
- [ ] Without the env variable no override can be enabled from the UI
- [ ] No payment/purchase UI exists anywhere

UI / window sizes (test 1440×900, 1280×800, 1024×700)
- [ ] No overlapping or clipped controls in Lyrics Studio
- [ ] Timeline toolbar, blocks, transport all reachable and readable
- [ ] Panels scroll independently; inspector collapses with Hide-controls
- [ ] Export dialog fits without clipped buttons

Lyrics Studio
- [ ] Paste lyrics creates lines; typing edits them
- [ ] LRC import (incl. enhanced word tags) and SRT import
- [ ] Timeline: drag blocks, resize, zoom, snap, scrub, follow playback
- [ ] Tap-sync (T) while playing sets line starts and advances selection
- [ ] Word-level timing (set word start/end at playhead) works
- [ ] All 10 styles preview live; typography controls all apply
- [ ] Per-line and per-word overrides apply
- [ ] Global offset shifts all lyrics
- [ ] Export LRC writes a readable file

Projects
- [ ] Save / Save As / Open / Recent
- [ ] Reopen restores audio, visualizer, settings, artwork, logo, export
      settings, lyrics and timeline
- [ ] v1 projects open with composition defaults (migration)
- [ ] Collect media copies audio (and artwork/logo) into `<name>.assets/`
      and survives moving the project folder
- [ ] Missing audio produces a recoverable warning, not a crash
- [ ] A damaged .cavproj opens with warnings (repair) or a clear error
- [ ] Autosave/recovery: force-quit during editing, relaunch offers recovery

Video export
- [ ] Export begins only after playback auto-pauses; preview loop stands down
- [ ] Export a 3-5 minute track at 1080p, 720p and 480p
- [ ] Landscape, portrait and square exports use correct dimensions
- [ ] Full audio duration included; no A/V drift after the full duration
- [ ] No black frames; visualizer + artwork + logo + text composed as preview
- [ ] MP4 plays in QuickTime, VLC, browsers (faststart)
- [ ] Export window shows only ChankArts-branded information (no encoder
      banners, versions or third-party URLs)
- [ ] Quality profiles differ in size/quality as documented
- [ ] Cancel mid-export: process stops, partial file removed, app responsive
- [ ] Playback does not auto-resume after export completes or is cancelled
- [ ] Disk-space warning appears when space is low
- [ ] Encoder missing → clear, actionable error
- [ ] Open Output Folder reveals the file

Portability & platform
- [ ] App runs with networking disabled
- [ ] Settings show "Portable (this drive)" when run from the drive layout
- [ ] Moving the drive to another computer preserves projects and presets
- [ ] Windows build runs on Windows 10/11; macOS builds on Intel + Apple
      Silicon (separate binaries)
- [ ] Sustained playback stays smooth (watch FPS on a long track)

## Performance testing

- Short (<1 min) and long (10+ min) tracks: import time linear, no UI freeze.
- Particle-heavy presets (Particle Explosion, Starfield) at 1080p render
  scale 1.0: auto-quality should engage gracefully on weak hardware.
- Visualizer and audio must never glitch simultaneously - audio takes
  priority; quality scaling protects it.
