# Video Export

ChankArts Audio Visualizer exports the complete song as a standalone MP4 music
video - not a screen recording. The exported file is composed by the same
renderer that draws the preview.

## What gets rendered

The export pipeline calls the shared `renderComposition` (identical to the
live preview) once per video frame at a deterministic timestamp:

1. Background (solid / gradient / image / artwork / transparent).
2. Artwork composition layer (10 styles).
3. Visualizer (with bloom/blur composition).
4. Lyrics (if enabled in the project).
5. Logo overlay (independent branding layer).
6. Overlays (title, artist, watermark, …).

Frame `i` is rendered at `t = i / fps` with analysis data computed from the
decoded audio - so the export is independent of the display refresh rate and
reproducible.

## Formats

| Property | Value |
|----------|-------|
| Container | MP4 (`+faststart` for instant streaming playback) |
| Video codec | H.264 (`libx264`), 8-bit 4:2:0 `yuv420p` |
| Audio codec | AAC, stereo, 128/192/256 kbps by quality profile |
| Frame rates | 24 / 30 (default) / 60 FPS |
| Max resolution | Full HD 1920×1080 (4K is intentionally out of scope this milestone) |

### Resolution presets

| Aspect | Resolutions | Target use |
|--------|-------------|------------|
| Landscape 16:9 | 1920×1080, 1280×720, 854×480 | YouTube, desktop |
| Portrait 9:16 | 1080×1920, 720×1280, 480×854 | Reels, Shorts, TikTok |
| Square 1:1 | 1080×1080, 720×720, 480×480 | Social posts |

Frames are always rendered **at the selected dimensions** - no upscaling of a
smaller preview.

## Quality profiles

| Profile | x264 CRF | x264 preset | AAC | Frame JPEG quality |
|---------|----------|-------------|-----|--------------------|
| Smaller File | 28 | veryfast | 128 kbps | 0.82 |
| Standard (default) | 21 | fast | 192 kbps | 0.90 |
| High Quality | 17 | medium | 256 kbps | 0.95 |

CRF (Constant Rate Factor) keeps quality uniform while letting simple scenes
compress smaller; lower = better quality. The **estimated size** shown in the
export dialog is a heuristic estimate and clearly marked as such.

## How frames reach the encoder

- The composition is rendered on a canvas at export dimensions.
- Each frame is JPEG-encoded (quality per profile) and streamed as a **raw
  binary IPC payload** (not JSON) to the Rust backend, which writes it to the
  FFmpeg process's stdin (`-f mjpeg -i pipe:0`).
- Frames are never written as thousands of temporary files; the only temp
  data is the live pipe. On cancel/failure the encoder process is killed and
  any partial `.mp4` is deleted - no misleading incomplete outputs.
- The original audio is muxed from the source file (or WAV decode cache) with
  `-shortest` so video and audio lengths always agree.

## Audio/visual sync

- Analysis frames are precomputed per video frame index from decoded PCM with
  the same analyzers as the live preview (bands, energies, spectral-flux
  beat detection).
- Visualizer animation time is the frame timestamp itself - no wall clock.
- Verified against the bundled `ffprobe` after every export (duration,
  streams, dimensions); results are reported in the dialog and logs.

## Bundled encoder (FFmpeg)

Users never install anything: `ffmpeg` (and `ffprobe` for validation) ship
with the application via Tauri's external-binary (`externalBin`) mechanism:

- `ffmpeg-<target-triple>` next to the executable (both portable and
  installed modes are resolved - see PORTABILITY.md).
- macOS Intel (`x86_64-apple-darwin`) and Apple Silicon
  (`aarch64-apple-darwin`) binaries are separate, as are Windows x64 builds.
- If the encoder cannot be found or started, the export dialog shows an
  actionable error instead of failing silently.

See THIRD_PARTY_NOTICES.md for FFmpeg licensing (the encoder runs as a
separate program; source availability is provided per the GPL).

## Export dialog checklist

- Aspect ratio + resolution presets (per aspect).
- Quality profile and frame rate.
- Output filename + destination directory (native save dialog).
- Original audio inclusion toggle.
- Logo/artwork status.
- Duration, frame count, estimated size, free disk space check.
- Start Export, live progress (% + frame counter), Cancel Export,
  success notification, Open Output Folder.

The application stays responsive during export (rendering runs in async
tasks); cancellation cleans up completely and preserves the project.

## QA: automated export self-test

The complete pipeline (render → transport → encode → mux → validate) is
exercised automatically by launching the app with
`CAV_SELFTEST_EXPORT=1`:

```bash
CAV_SELFTEST_EXPORT=1 "/path/to/ChankArts Audio Visualizer.app/Contents/MacOS/chankarts-audio-visualizer"
```

It generates a 6 s test tone, renders the composition at 640×360, encodes
`ExportCache/selftest.mp4` and writes `Data/selftest-result.json`
(`status: ok` + encoder line + ffprobe-verified duration). Results are
logged to `Logs/app.log`.

## Known limitations

- 4K export intentionally excluded this milestone (max 1920×1080).
- Frame transport is JPEG-compressed (quality profiles control it) - at
  "High Quality" (0.95) artifacts are imperceptible in normal viewing; a
  lossless pipeline is possible in a future version at higher CPU cost.
- Export speed is bounded by canvas rendering (~15-40 fps at 1080p on
  typical hardware) plus x264 encoding; "Smaller File" uses `veryfast` and
  is the quickest.
- Opus/AIFF tracks that rely on the system decoder still export correctly
  (analysis falls back to Web Audio; muxing uses the original file), but
  require the track to have played import successfully first.
