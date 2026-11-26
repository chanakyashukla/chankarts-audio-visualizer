# Audio Format Support

## How decoding works

Import uses a two-tier strategy:

1. **Bundled Symphonia decoder (primary).** The Rust backend probes the
   container by content (not file extension), decodes to 16-bit PCM and
   writes a WAV cache to `MediaCache/`. This gives uniform behaviour across
   platforms and enables waveform peaks and metadata extraction.
2. **System engine fallback (secondary).** Formats the bundled decoder cannot
   handle are played through the WebView's native audio engine, which
   supports most common formats. The app reports `nativeFallback` in the
   track info; waveform peaks are then derived through Web Audio.

Format detection is content-based (Symphonia probe + file signature), so
mislabeled extensions still import correctly.

## Format matrix

| Format | Extension | Primary path | Fallback | Notes |
|--------|-----------|--------------|----------|-------|
| MP3 | .mp3 | ✅ Symphonia | ✅ native | ID3 tags + cover art |
| WAV / PCM | .wav | ✅ Symphonia | ✅ native | 8/16/24-bit, float |
| FLAC | .flac | ✅ Symphonia | ✅ native | tags + cover art |
| AAC (ADTS) | .aac | ✅ Symphonia | ✅ native | |
| AAC / ALAC in MP4 | .m4a | ✅ Symphonia | ✅ native | iTunes tags where present |
| OGG Vorbis | .ogg/.oga | ✅ Symphonia | ⚠️ system-dependent | bundled decoder makes this reliable everywhere |
| OGG Opus | .opus | ⚠️ system-dependent | ✅ native (macOS 11+/modern WebView) | Symphonia 0.5 has no Opus codec; if neither tier decodes, import reports an honest error |
| AIFF | .aiff/.aif | ❌ no bundled demuxer | ✅ native | played via the system engine |
| WMA / WebM | .wma/.webm | ❌ | ⚠️ system-dependent | best effort; errors are reported clearly |

Legend: ✅ supported · ⚠️ depends on OS/WebView version · ❌ not in that tier.

## Known limitations (documented honestly)

- **Opus** is not in the bundled Symphonia 0.5 codec set. It plays through the
  system engine on up-to-date WebViews. On older systems an explicit
  "unsupported" message is shown - it is never silently ignored.
- **AIFF** has no bundled demuxer; playback and analysis rely on the system
  engine (fine on macOS; WebView2 on Windows 10/11 also decodes AIFF).
- **Very large files**: WAV cache generation is linear in duration (a
  5-minute stereo track ≈ 50 MB in `MediaCache/`). Use
  Settings → Clear media cache to reclaim space.
- **Gapless/DRM-protected** files are out of scope; DRM-protected content
  cannot be decoded by design.

## Metadata

Extracted when present: title, artist, album, album artist, genre, year,
track number, composer and embedded cover art (saved to `MediaCache/` and
available to the "Album artwork" background, overlay and visualizers).

Bitrate is estimated from file size and decoded duration (Symphonia 0.5 does
not expose container bitrate).

## Performance

Decoding runs on a Rust worker thread - the UI never blocks. The initial
import of a 5-minute MP3 takes roughly 1-3 seconds on typical hardware;
subsequent playback of the same track reuses the cache entry.
