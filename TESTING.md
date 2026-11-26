# Testing

## Automated tests

### Frontend (vitest)

```bash
npm test           # run all suites
npm run test:watch # watch mode
```

| Suite | Coverage |
|-------|----------|
| `tests/registry.test.ts` | 30 visualizers registered, unique ids, complete controls, **behavioural distinctness** (stub-2D render fingerprints must differ), determinism |
| `tests/lyrics-parse.test.ts` | LRC (basic, multi-timestamp, offset, enhanced word tags), SRT (markup stripping, tolerating bad blocks), plain text, LRC round-trip |
| `tests/lyrics-timing.test.ts` | line ends, active-line lookup, global offset, word progress, word time distribution, nudges/resize/tap mutations |
| `tests/lyrics-render.test.ts` | all 10 presentation styles draw text at the right times, global offset, per-line overrides |
| `tests/settings-analysis.test.ts` | settings merge/sanitize/repair, FFT band mapping, band energies, smoothing, **beat detection on synthetic pulse trains** |
| `tests/projects.test.ts` | `.cavproj` round trip, damaged-file repair with issue reporting, version handling, app-settings sanitization |

Renderer tests use a recording stub of `CanvasRenderingContext2D`
(`tests/helpers/stubContext.ts`) so they run headless in the node
environment.

### Rust (cargo)

```bash
cd src-tauri && cargo test
```

Covers: WAV header correctness, waveform peak computation, atomic text
writes, base64 IO, timestamp conversion, rolling project backups and
portable-root layout detection.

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
- [ ] All 30 presets render distinctly and animate
- [ ] Every slider in the right panel visibly changes the preview
- [ ] Colour modes (solid/gradient/multi/rainbow/mono/neon) all work
- [ ] Background image/artwork/vignette/blur work; missing image warns
- [ ] Overlays (title/artist/album/custom/logo/artwork/watermark) render
- [ ] Reset-to-default and Save preset work; saved preset restores state
- [ ] Favorites, recents, search and category filters work
- [ ] Fullscreen preview (⛶) works and re-renders at the right size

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
- [ ] Reopen restores audio, visualizer, settings, lyrics and timeline
- [ ] Collect media copies audio into `<name>.assets/` and survives moving
      the project folder
- [ ] Missing audio produces a recoverable warning, not a crash
- [ ] A damaged .cavproj opens with warnings (repair) or a clear error
- [ ] Autosave/recovery: force-quit during editing, relaunch offers recovery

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
