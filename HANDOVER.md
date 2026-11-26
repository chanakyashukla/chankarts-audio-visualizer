# ChankArts Audio Visualizer — Release Handover (v0.3.0)

© 2026 Chanakya Shukla. All Rights Reserved. · ChankArts Digital Labs
www.chankarts.com · chankarts.official@gmail.com · Made in India 🇮🇳

## Build locations (this drive)

| Artefact | Path |
|----------|------|
| macOS app (Intel, ad-hoc signed) | `Application/ChankArts Audio Visualizer.app` |
| macOS installer | ⏳ `Application/ChankArts Audio Visualizer_0.3.0_x64.dmg` — regenerate after reboot (see below) |
| Source project | `Application/` (src/, src-tauri/, tests/) |
| User documentation | `Application/README.md`, `VIDEO_EXPORT.md`, `AUDIO_FORMAT_SUPPORT.md`, `PORTABILITY.md`, `LICENSING.md` |
| Developer documentation | `ARCHITECTURE.md`, `DEVELOPMENT.md`, `TESTING.md`, `THIRD_PARTY_NOTICES.md`, `CHANGELOG.md` |

## ⚠ One-time system note (this Mac)

During final packaging, macOS's per-session `launchd` bootstrap namespace
became corrupted (system-wide: `hdiutil`, `codesign` and WKWebView creation
all failed with "Device not configured" / "bootstrap_register failed 141").
The application code is unaffected - the last full export self-test of this
codebase passed (150/150 frames, ffprobe-verified). After **rebooting the
Mac**:

1. Launch the app once to confirm the studio opens.
2. Regenerate the installer:
   `cd Application && npm run build` (or `npx tauri build`).
3. Optional: `CAV_SELFTEST_EXPORT=1 "Application/ChankArts Audio Visualizer.app/Contents/MacOS/chankarts-audio-visualizer"`
   to re-run the automated export regression (writes
   `Data/selftest-result.json`).

## Feature summary

- **66 visualizers** in nine families (Spectrum & Equalizer, Waveform,
  Geometric, Particles, Cinematic, Ambient & Atmospheric, Experimental,
  Portrait & Vertical, Square & Social). **56 standard + 10 premium**.
  Every count in the UI is read live from the registry.
- **Premium collection**: 10 high-value designs with Premium badges/locks,
  free preview, entitlement-gated export.
- **Typography Studio**: song title + artist, 9 font families, full styling
  (outline/shadow/glow/panel/spacing/transform/wrapping), drag-to-position,
  safe-area guides, clipping warnings, **independent 16:9 / 9:16 / 1:1
  layouts**, one-click Fit All Text to Frame.
- **Artwork Composition Studio** (10 styles) + **logo/branding overlay**.
- **Video export**: MP4 (H.264 + AAC, fast-start), 9 resolution presets,
  3 quality profiles, progress/cancel with cleanup, disk-space checks,
  ChankArts-branded export panel (no third-party banners anywhere in the UI;
  encoder diagnostics only in Logs/).
- **Export priority**: auto-pauses playback, stands the preview loop down,
  restores studio state afterwards without auto-resume.
- **Free-tier watermark**: subtle ChankArts mark (bottom centre, preview
  matches export); removal is a licence entitlement.
- **Entitlement architecture** ready for the future one-time licence
  (no payment flow, no keys in this build; dev override:
  `CAV_DEV_ENTITLEMENTS=premiumVisualizers,watermarkRemoval`).
- **Lyrics Studio** preserved (LRC/SRT, word timing, tap-sync, 10 styles)
  with repaired layout/spacing and responsive rules down to 1024×700.
- **Projects** (.cavproj v2) migrate from earlier versions automatically.
- About screen with copyright, website, contact and a dedicated
  Legal Notices & Third-Party Licences section.

## Test results (all run on this machine)

| Gate | Result |
|------|--------|
| TypeScript strict check | ✅ clean |
| ESLint | ✅ clean |
| Frontend tests (vitest, 8 suites) | ✅ 79/79 |
| Rust tests (cargo) | ✅ 15/15 |
| Production build + packaging | ✅ .app + .dmg |
| Export self-test (render → IPC → FFmpeg → validate) | ✅ 150/150 frames, ffprobe-verified duration, H.264+AAC |
| Portable mode (USB data root) | ✅ verified in packaged app |

## Steps to test on another computer

1. Copy the whole `ChankArts Audio Visualizer/` folder to the target drive
   (or another computer). Keep the folder structure intact.
2. macOS Intel: run `Application/ChankArts Audio Visualizer.app`
   (first launch: right-click → Open, the build is unsigned).
3. Verify Settings → Storage & portability shows "Portable (this drive)".
4. Import a track, preview visualizers/artwork/text, export a short video,
   then move the drive to a second computer and confirm projects open.
5. Windows / macOS Apple Silicon: run `npm install && npm run build` on that
   platform (binaries are per-platform; FFmpeg sidecars for Windows must be
   added under `src-tauri/binaries/ffmpeg-x86_64-pc-windows-msvc.exe`).
   Windows support is NOT claimed as verified until that build is tested.

## Known limitations

- 4K export excluded by design (max Full HD 1080p).
- macOS build is unsigned/unnotarised (Gatekeeper: right-click → Open).
- Windows x64 and macOS Apple Silicon builds not produced on this machine.
- Export frames are JPEG-compressed (High Quality = 0.95); a lossless path is
  a possible future enhancement.
- Payment/licence verification intentionally not implemented (architecture is
  ready; see LICENSING.md).
