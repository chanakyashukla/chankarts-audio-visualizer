# ChankArts Audio Visualizer

**Feel the Sound. See the Music.**

A premium, offline-first desktop studio for audio-reactive visualizations and
synchronized lyric presentations. Built by ChankArts with Tauri 2, React,
TypeScript and Rust.

---

## What it does

- **Import virtually any audio file** - MP3, WAV, FLAC, AAC, M4A, OGG/Vorbis,
  AIFF and more (see [AUDIO_FORMAT_SUPPORT.md](AUDIO_FORMAT_SUPPORT.md)).
- **66 genuinely distinct visualizers** across nine families: spectrum,
  waveform, geometric, particles, cinematic, ambient, experimental, plus
  dedicated **portrait 9:16** and **square 1:1** compositions - each with its
  own algorithm, motion and response behaviour.
- **Album Artwork Composition Studio**: import or extract embedded cover art
  and combine it with the visualizer using 10 artistic composition styles,
  blend modes, crop/scale/rotate, masks, glow/shadow/parallax and
  palette-based theming.
- **Whole-song video export** (MP4, H.264, AAC, up to Full HD 1080p):
  landscape, portrait and square presets, three quality profiles, live
  progress and clean cancellation. See [VIDEO_EXPORT.md](VIDEO_EXPORT.md).
- **Logo & branding overlay** - an independent layer, consistent in preview
  and exported video.
- **Deep customization**: colour modes (solid, gradient, multi-stop, rainbow,
  monochrome, neon palettes), glow, bloom, blur, geometry, particle behaviour,
  per-band sensitivity, beat response, backgrounds and overlays.
- **Lyrics Studio**: timeline editing, word-level timing, tap-sync,
  LRC/SRT import, ten presentation styles.
- **Projects** (`.cavproj`) that keep audio references, visual settings,
  artwork/logo composition, export settings, lyrics and timeline state -
  with autosave, crash recovery and format migration.
- **Portable mode**: the application, projects, presets, caches and bundled
  encoder travel together (see [PORTABILITY.md](PORTABILITY.md)).
- **Live Performance Mode**: connect a microphone or audio interface and
  project real-time audio-reactive visuals onto any screen - with a clean
  projector output window, blackout/freeze controls and live scenes
  (see [LIVE_PERFORMANCE.md](LIVE_PERFORMANCE.md)).
- **Fully offline**: no accounts, no cloud, no telemetry, no network calls.

## The interface

| Area | Contents |
|------|----------|
| Home | Quick actions, recovery, recent projects |
| Visualizer Studio | Media/preset panel (collapsible) · large preview with aspect switching, zoom, hide-controls, fullscreen · tabbed inspector (Visualizer / Artwork / Branding) · export dialog |
| Live Performance | Live input setup, meters, live visual response, projector output, blackout/freeze, live scenes |
| Lyrics Studio | Live combined preview + timeline + lyric editor |
| My Presets | Saved visualizer presets and colour themes |
| My Projects | Open, save, collect media, project folder browser |
| Settings | Analysis, performance, storage/portability, about |

Bottom transport: waveform overview with scrubbing, play/pause, skip, volume
and playback speed.

### Keyboard shortcuts

| Key | Action |
|-----|--------|
| `Space` | Play / pause |
| `T` | Tap-sync current lyric line at playhead |
| `H` | Hide/show the inspector (bigger preview) |
| `←` / `→` | Seek 5 s (`Shift` for 1 s) |
| `Cmd/Ctrl + S` | Save project |

## Building from source

Requirements: Node.js 20+, Rust stable, platform toolchain (see
[DEVELOPMENT.md](DEVELOPMENT.md)).

```bash
cd Application
npm install
npm run dev          # development with hot reload
npm test             # frontend test suite
npm run typecheck    # strict TypeScript check
npm run build        # production build + platform bundle
```

Rust tests: `cd src-tauri && cargo test`.

## Editions

| | Free | Licensed (one-time purchase, coming soon) |
|---|---|---|
| Visualizers | All standard presets | Standard + Premium presets |
| Export | MP4 with a small ChankArts watermark | Watermark-free export |
| Artwork / typography / lyrics / projects | ✓ | ✓ |

Premium presets appear in the library with a Premium badge and can be
previewed without a licence; exporting them (and removing the watermark)
requires the licence. See [LICENSING.md](LICENSING.md).

## Documentation

**For users**

| File | Contents |
|------|----------|
| [AUDIO_FORMAT_SUPPORT.md](AUDIO_FORMAT_SUPPORT.md) | Supported audio formats |
| [VIDEO_EXPORT.md](VIDEO_EXPORT.md) | Export formats, quality, usage |
| [PORTABILITY.md](PORTABILITY.md) | Portable USB usage |
| [LICENSING.md](LICENSING.md) | Free vs licensed features |

**For developers**

| File | Contents |
|------|----------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Module layout, data flow, extension points |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Toolchain, workflow, coding conventions |
| [TESTING.md](TESTING.md) | Automated tests and manual QA checklist |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Bundled component licenses |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## Privacy

ChankArts Audio Visualizer performs **no network access** during normal use.
All imported audio, lyrics, presets and projects remain on the user's machine.
There is no login, no analytics and no telemetry.

## About

**ChankArts Audio Visualizer** — Feel the Sound. See the Music.
Developed by ChankArts Digital Labs.
Website: https://www.chankarts.com · Contact: chankarts.official@gmail.com
Made in India 🇮🇳

## License

© 2026 Chanakya Shukla. All Rights Reserved.
Third-party components remain under their own licenses - see
THIRD_PARTY_NOTICES.md and the in-app "Legal Notices & Third-Party Licences"
section.
