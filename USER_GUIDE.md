# ChankArts Audio Visualizer — User Guide

© 2026 Chanakya Shukla. All Rights Reserved. · ChankArts Digital Labs
www.chankarts.com · chankarts.official@gmail.com · Made in India 🇮🇳

**Feel the Sound. See the Music.**

## 1. Getting started

Launch the application. The first launch shows a short welcome tour - five
screens that explain the studio. You can skip it at any time and replay it
later from **Settings → Help & getting started**.

After the welcome, choose **Start with a Blank Project** or open the optional
**ChankArts Showcase** sample project (generated locally - all demo audio and
artwork is original ChankArts content).

## 2. Making a music video in eight steps

1. **Import music** - Home → *Import music*, or drop an audio file anywhere
   in the window. MP3, WAV, FLAC, M4A, AAC, OGG and more are supported.
2. **Select a visualizer** - browse the 66 presets in the left panel by
   family, search, or filter by format (16:9 / 9:16 / 1:1).
3. **Customise it** - the Visualizer tab exposes colours, glow, geometry and
   animation controls for the selected preset.
4. **Add album artwork** (optional) - the Artwork tab combines your cover
   with the visualizer in ten composition styles.
5. **Add song title and artist** (optional) - the Text tab styles both with
   fonts, effects and drag-to-position placement. Each aspect ratio keeps its
   own layout - use *Fit All Text to Frame* whenever in doubt.
6. **Add a logo** (optional) - the Branding tab places your logo in any
   corner.
7. **Preview** - the big canvas shows exactly what the video will contain
   (the optional overlay watermark included, if you enabled one).
8. **Export video** - pick landscape/portrait/square, resolution, quality and
   frame rate, then Start Export.

## 2b. Live Performance Mode

Turn live music into real-time visuals - for gigs, rehearsals, DJs, events
and music schools. Home → **● LIVE PERFORMANCE**:

1. Connect a microphone or USB audio interface (a stereo line feed from a
   mixing console gives the cleanest signal).
2. Pick the input in **Input**, watch the meter and calibrate the noise
   floor.
3. Pick a visualizer and tune the live response.
4. Choose the projector display and **Open projector output** - your laptop
   keeps the control panel while the screen shows visuals only.
5. Use **Blackout** (B), **Freeze** (Space) and Live Scenes during the show.

Full guide: LIVE_PERFORMANCE.md. Live audio is never recorded or uploaded.

**Safety:** never connect speaker/amplifier outputs to line or microphone
inputs - use line-level outputs or a DI box.

## 3. Lyrics Studio (optional)

You can make a professional visualizer without lyrics. If you want them:
import LRC/SRT files or type lines manually, then use the timeline to drag,
resize and *tap-sync* lines (press **T** while playing). Ten presentation
styles are available, from karaoke highlighting to cinematic typography.

## 4. Projects

Everything - audio references, visual settings, artwork, text layouts, lyrics
and export settings - is saved in a single `.cavproj` file (**Cmd/Ctrl+S**).
Use *Collect media into project folder* to copy audio and artwork alongside
the project so the whole folder can move between computers and platforms.
Corrupt or missing assets never destroy a project: the app warns and offers to
relink.

## 5. Free vs Licensed

| | Free | Licensed (coming soon) |
|---|---|---|
| Standard visualizers (56) | ✓ | ✓ |
| Premium visualizers (10) | Preview | ✓ incl. export |
| MP4 export | ✓ | ✓ |

See LICENSING.md for details. There are no subscriptions or accounts.

## 6. Where your files live

- **Desktop (portable):** beside the application on the drive
  (`Projects/`, `Presets/`, `Data/`, `MediaCache/`).
- **Desktop (installed):** the operating system's application-data folder.
- **Mobile:** the app's private workspace; share finished videos with the
  system share sheet.

## 7. Keyboard shortcuts (desktop)

| Key | Action |
|-----|--------|
| Space | Play / pause |
| T | Tap-sync lyric line |
| H | Hide/show inspector |
| ← / → | Seek 5 s (Shift = 1 s) |
| Cmd/Ctrl + S | Save project |
| B | Live: blackout toggle |
| Space (live) | Live: freeze visuals |
| N / P | Live: next / previous visualizer |

## 8. Troubleshooting

- **"Audio file could not be found"** - use *Locate audio* / re-import; with
  collected media the project folder carries its own copy.
- **Export says the encoder is unavailable** - reinstall the application; the
  encoder ships inside it and never needs a separate download.
- **Mac blocks the app on first launch** - the build is signed for QA but not
  notarised: right-click → Open. See the release notes.
- More help: VIDEO_EXPORT.md, AUDIO_FORMAT_SUPPORT.md, PORTABILITY.md.
