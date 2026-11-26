# ChankArts Audio Visualizer

**Feel the Sound. See the Music.**

A premium, offline-first desktop studio for audio-reactive visualizations and
synchronized lyric presentations. Built by ChankArts with Tauri 2, React,
TypeScript and Rust.

---

## What it does

- **Import virtually any audio file** - MP3, WAV, FLAC, AAC, M4A, OGG/Vorbis,
  AIFF and more (see [AUDIO_FORMAT_SUPPORT.md](AUDIO_FORMAT_SUPPORT.md)).
- **30 genuinely distinct visualizers** across five families: spectrum,
  waveform, geometric, particles and cinematic - each with its own algorithm,
  motion and response behaviour.
- **Deep customization**: colour modes (solid, gradient, multi-stop, rainbow,
  monochrome, neon palettes), glow, bloom, blur, geometry, particle behaviour,
  per-band sensitivity, beat response, backgrounds (solid, gradient, image,
  album artwork) and overlays (title, artist, album, custom text, logo,
  artwork, watermark).
- **Lyrics Studio**: a real timeline editor with draggable/resizable blocks,
  zoom, scrubbing, tap-sync, word-level timing, LRC/SRT import, LRC export and
  ten presentation styles (karaoke, one-word, scrolling, typewriter, cinematic,
  kinetic, audio-reactive and more).
- **Projects** (`.cavproj`) that keep audio references, all visual settings,
  lyrics, timings and timeline state - with autosave and crash recovery.
- **Portable mode**: the whole application, projects, presets and caches live
  beside each other on the drive (see [PORTABILITY.md](PORTABILITY.md)).
- **Fully offline**: no accounts, no cloud, no telemetry, no network calls.

## The interface

| Area | Contents |
|------|----------|
| Home | Quick actions, recovery, recent projects |
| Visualizer Studio | Media library + preset browser / live preview / customization panel |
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

## Documentation

| File | Contents |
|------|----------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Module layout, data flow, extension points |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Toolchain, workflow, coding conventions |
| [PORTABILITY.md](PORTABILITY.md) | USB layout, portable mode, fallbacks |
| [AUDIO_FORMAT_SUPPORT.md](AUDIO_FORMAT_SUPPORT.md) | Format matrix and platform notes |
| [TESTING.md](TESTING.md) | Automated tests and manual QA checklist |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## Privacy

ChankArts Audio Visualizer performs **no network access** during normal use.
All imported audio, lyrics, presets and projects remain on the user's machine.
There is no login, no analytics and no telemetry.

## License

Copyright (c) ChankArts. All rights reserved.
Third-party dependency licenses are documented in DEVELOPMENT.md.
