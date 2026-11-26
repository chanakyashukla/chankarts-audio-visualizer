# Architecture

## Overview

ChankArts Audio Visualizer is a Tauri 2 desktop application:

- **Frontend** - React 18 + TypeScript (Vite build). Owns all rendering,
  audio analysis, UI and project logic.
- **Backend** - Rust (Tauri). Owns the filesystem, native dialogs, audio
  decoding (Symphonia), waveform peaks and the portable-path resolution.

The two sides communicate through a small, typed command surface
(`src/projects/api.ts` wraps `invoke()`).

```
ChankArts Audio Visualizer/
├── Application/                 # development project root
│   ├── src/                     # React/TypeScript frontend
│   ├── src-tauri/               # Rust backend
│   ├── tests/                   # vitest suites
│   └── tools/                   # asset generators (icon)
├── Data/                        # settings, autosave/recovery
├── Projects/                    # .cavproj project files
├── Presets/                     # saved presets & colour themes
├── MediaCache/                  # decoded WAV cache + cover art
└── Logs/                        # app.log diagnostics
```

## Frontend module map

```
src/
├── app/            AppShell: navigation, shortcuts, drag-drop, autosave
├── components/     Stage, Transport, WaveformOverview, Timeline,
│                   LeftPanel, ControlPanel, LyricsEditor, PresetBrowser
├── design-system/  styles.css (dark studio theme) + form controls
├── audio/
│   ├── analysis.ts   PURE: bands, energies, BeatDetector, smoothers
│   └── engine.ts     Web Audio graph + HTMLAudioElement playback
├── visualizers/
│   ├── engine/
│   │   ├── settings.ts    defaults, merge/sanitize, control library
│   │   ├── helpers.ts     shared drawing utilities
│   │   ├── fakeFrame.ts   synthetic analysis frames (thumbnails)
│   │   └── stage.ts       composition pipeline (background → visualizer
│   │                      → lyrics → overlays, bloom/blur, auto-quality)
│   ├── presets/      30 visualizers across 5 category modules
│   └── registry.ts   registry: lookup, categories, search
├── lyrics/
│   ├── parse.ts      LRC (enhanced), SRT, plain text, LRC export
│   ├── timing.ts     active line/word lookup, nudges, distribution
│   ├── render.ts     10 presentation styles
│   └── defaults.ts   typography defaults, style catalogue, font list
├── projects/
│   ├── api.ts            typed Tauri command + dialog wrappers
│   └── serialization.ts  .cavproj build/validate/repair
├── media/          image cache for background/logo/artwork
├── state/          zustand stores: app, player, project
├── types/          all shared type definitions
└── utils/          colour math, formatting, ids
```

## Rust backend map

```
src-tauri/src/
├── lib.rs              builder, state, command registration
├── state.rs            AppPaths + portable detection
├── commands/mod.rs     thin #[tauri::command] wrappers
├── audio/
│   ├── import.rs       Symphonia decode → WAV cache, peaks, tags, cover art
│   └── wav.rs          dependency-free 16-bit WAV writer
├── filesystem/
│   ├── ops.rs          atomic text writes, b64 IO, listing, logging
│   └── paths.rs        path helpers, cache keys
└── project/mod.rs      .cavproj save with rolling .bak backup
```

## Data flow

### Audio import
1. UI calls `importAudio(path)` (dialog picker or drag-drop).
2. Rust probes the container with Symphonia, decodes to 16-bit PCM, writes a
   WAV to `MediaCache/`, computes 2048 waveform peaks, extracts tags and any
   embedded cover art. Formats Symphonia cannot decode return
   `nativeFallback: true` and the frontend plays the original file through the
   system audio engine instead.
3. Frontend loads the WAV into one persistent `<audio>` element and connects it
   to the Web Audio analysis graph.

### Real-time analysis (`audio/engine.ts`)
`MediaElementSource → Gain → { Analyser, ChannelSplitter → L/R analysers }`.
Each render tick captures FFT magnitudes, time-domain waveforms, log-spaced
bands, bass/mid/treble/RMS energies, stereo width and a spectral-flux beat
(BPM estimated from inter-beat intervals). `audio/analysis.ts` is pure and
unit-tested; the engine adds only DOM bindings.

### Rendering (`visualizers/engine/stage.ts`)
One rAF loop composes four layers at up to 60 FPS:

1. **Background** - solid, gradient, image (cheap scale-blur), album artwork
   or transparent, with dim + vignette.
2. **Visualizer** - drawn to an offscreen layer so bloom (lighter upscale) and
   blur (offset stacking) work without `ctx.filter` (unavailable in older
   WebViews).
3. **Lyrics** - `lyrics/render.ts` draws the active style at `frame.time`
   (playback position, so lyrics stay locked to audio).
4. **Overlays** - title/artist/album/custom text, logo, artwork, watermark.

Auto-quality degrades render scale when sustained frame times exceed 30 ms.

### Visualizer contract
```ts
interface Visualizer {
  id; name; category; description;
  controls: ControlSpec[];            // drives the settings UI
  defaultSettings: Partial<Settings>; // merged over defaults
  createState?(): unknown;            // particle systems etc.
  render(ctx, frame, settings, env, state): void;
}
```
Adding a visualizer = one module in `visualizers/presets/` + one line in
`registry.ts`. Nothing else changes. The control library
(`engine/settings.ts`) guarantees every UI control writes a real setting that
renderers read - there are no decorative controls.

### Project format (`.cavproj`)
Pretty-printed JSON: audio reference (absolute + optional relative path for
collected media, metadata, peaks), visualizer id + full settings, lyrics
(lines, word timings, typography, style), timeline state, custom presets.
`parseProjectJson` validates and **repairs** damaged files, reporting each
repair as an issue; saves are atomic (temp + rename) with a rolling `.bak`.

## Extension points

- **New visualizer**: implement `Visualizer`, register it.
- **New lyric style**: add a `LyricStyleId`, a draw function in
  `lyrics/render.ts` and an entry in `LYRIC_STYLES`.
- **Video export (future)**: `drawStage` is a pure frame compositor - a future
  exporter can call it in a loop with synthetic `AnalysisFrame`s and encode
  the result, without touching the engine.

## Performance notes

- Analysis buffers are allocated once and reused per frame.
- The render loop reads stores via `getState()` (no React re-renders at 60 FPS);
  React re-renders only on discrete state changes.
- Decode and file IO run in Rust worker threads (`spawn_blocking`), never on
  the UI thread.
- Thumbnails render once per preset card and are cached by React.
