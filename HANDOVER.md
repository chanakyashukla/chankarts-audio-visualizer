# ChankArts Audio Visualizer — Release Handover (v0.5.0)

© 2026 Chanakya Shukla. All Rights Reserved. · ChankArts Digital Labs
www.chankarts.com · chankarts.official@gmail.com · Made in India 🇮🇳

## v0.5.0 — Live Performance Mode status

| Item | Status |
|------|--------|
| Audio capture (CPAL/CoreAudio) + device enumeration | ✅ implemented, compiles, universal binary |
| Real-time DSP (FFT 2048, 64 bands, RMS/peak, centroid/flux, beat+BPM, clip, noise floor) | ✅ **7 cargo tests pass** on synthetic sine/pulse/clip/silence signals (RMS accuracy ±0.03) |
| Live engine (gain/envelopes/noise gate/interpolation) | ✅ 9 vitest tests pass |
| Projector output window (separate chrome-less window, display targeting, blackout/freeze, shortcuts, cursor hide) | ✅ implemented; **needs projector/second-display hardware test** |
| Live scenes, setup wizard, performance presets, visual safety | ✅ implemented + tested at logic level |
| Privacy (no recording/upload, mic prompt only on start, macOS usage description) | ✅ NSMicrophoneUsageDescription verified in the built Info.plist |
| Export disabled while live | ✅ enforced in UI |
| **UI boot validation of v0.5.0** | ⛔ blocked on this Mac (see below) |
| **Physical tests (mic, USB interface, mixer line-in, HDMI monitor, projector, 2-hour session)** | ⛔ requires hardware - see checklist |

### ⚠ This Mac needs a reboot before UI validation
The machine's per-session `launchd` namespace remains corrupted (same fault
that broke `hdiutil` and `codesign` earlier): windows cannot be created, so
neither the app UI nor the DMG can be produced until the Mac restarts. The
v0.5.0 binary itself is verified to launch to its event loop and passes all
124 automated tests. After reboot: open the app → Live Performance → run the
setup wizard → complete the hardware checklist in LIVE_PERFORMANCE.md.

## What was built and verified on this machine

| Target | Build status | Verification |
|--------|--------------|--------------|
| **macOS Universal (x86_64 + arm64)** | ✅ built + bundled | `lipo -info` confirms **x86_64 + arm64** in the app binary **and** the bundled FFmpeg/ffprobe encoders; ad-hoc signed |
| **Android (universal APK + AAB)** | ✅ **built** (debug) | Rust aarch64 lib compiled & validated (`mobile_entry_point`), Kotlin/Gradle assembled APK + AAB; **no device/emulator testing performed** |
| macOS Intel (single-arch) | ✅ built (v0.3.0) | fully feature-tested incl. MP4 export self-test |
| Windows x64 | ⛔ not built | no Windows runner here; CI workflow + instructions provided |
| iOS | ⛔ not built | full Xcode + Apple team required (only CommandLineTools present) |

## Build locations (SanDisk drive)

| Artefact | Path |
|----------|------|
| macOS Universal app | `Application/ChankArts Audio Visualizer.app` |
| Universal build tree | `Application/src-tauri/target/universal-apple-darwin/release/bundle/macos/` |
| Android outputs | `Application/src-tauri/gen/android/app/build/outputs/` |
| Factory-sealed package | `ChankArts Audio Visualizer v0.4.0/` (staged + audited) |
| Source + docs | `Application/` (README, USER_GUIDE, PLATFORMS, VIDEO_EXPORT, …) |

## Feature summary (in addition to v0.3.0)

- **Platform abstraction layer** (`src/platform/`): capabilities, storage,
  media picker, export backend, sharing — desktop behaviour unchanged.
- **Responsive mobile interface** (single-column workspace, scrollable nav,
  full-width panels/dialogs) without altering the desktop studio.
- **First-run unboxing**: 5 animated welcome screens, studio map, workflow
  guide, visualizer showcase (real thumbnails, honest standard/premium),
  export intro; Skip/Back/Continue; state stored separately from projects;
  replay from Settings. Interactive guided tour with real-UI spotlights.
- **ChankArts Showcase sample project**: 100% original generated content
  (synthesized chord-pad audio + generated artwork), optional and deletable.
- **Customer-first empty states** across Projects/Media/Presets.
- **Factory-sealed packaging** with strict allowlist + automated audit that
  fails the release on leaked projects/media/logs/dev paths/overrides, plus
  SHA256 checksums.
- **CI build matrix** (`.github/workflows/build.yml`): native runners for
  macOS universal / Windows / Android / iOS, secrets-based signing, audit job.

## Test results

| Gate | Result |
|------|--------|
| TypeScript strict / ESLint | ✅ clean |
| Frontend tests (9 suites) | ✅ **85/85** (incl. onboarding/sample/migration) |
| Rust tests | ✅ 15/15 |
| Export self-test (this codebase family) | ✅ 150/150 frames, ffprobe-verified |
| Packaging audit | ✅ clean (allowlist only, no developer data) |

## Known system issue on the build Mac

This machine's login session has a corrupted `launchd` bootstrap namespace
(machine-wide: `hdiutil`, initial `codesign`, and WKWebView creation fail;
confirmed via `osascript`). Consequences:
- **DMG creation is blocked** — regenerate after rebooting this Mac
  (`npm run build -- --target universal-apple-darwin`), or use the CI job.
- GUI launch testing of new builds must wait for the reboot (the app code is
  unaffected — earlier full self-tests of this pipeline passed).

## Remaining release blockers (honest)

1. **Android device testing**: APK/AAB build fine but were never installed on
   a device or emulator - treat mobile runtime behaviour (touch UI, media
   pickers, export) as unvalidated until `adb install
   ChankArtsAudioVisualizer-debug.apk` passes on a physical device. Release
   AAB signing needs a Play keystore (CI secrets).
2. **Windows x64**: needs a Windows machine/runner + a Windows
   `ffmpeg-x86_64-pc-windows-msvc.exe` in `src-tauri/binaries/`. Not claimed
   as working until built and tested there.
3. **iOS**: needs Xcode + Apple Developer team (signing, provisioning,
   TestFlight). The AVFoundation encoder plugin design is documented in
   PLATFORMS.md; not compiled here.
4. **DMG**: regenerate post-reboot (hdiutil is broken system-wide on the
   build Mac), or via the CI macOS job.
5. **Signing/notarisation**: macOS builds are ad-hoc signed QA builds only;
   Android is a debug-signed build. Developer ID / Play signing require
   credentials (see CI secrets block in `.github/workflows/build.yml`).

## Build engineering notes (reproducible)

- Rust targets: `aarch64-apple-darwin`, `x86_64-apple-darwin`,
  `aarch64-linux-android`, `x86_64-linux-android`, `armv7-linux-androideabi`,
  `i686-linux-android`.
- Universal sidecars are lipo-merged as `binaries/*-universal-apple-darwin`.
- Android: `gen/android/gradlew` redirects `--project-cache-dir` off the
  FAT32 drive (Gradle file locks are unreliable there);
  `GRADLE_PROJECT_CACHE_DIR` overrides it.
- Packaging: `python3 tools/package_release.py` (allowlist + audit +
  SHA256SUMS). The audit fails on any leaked project/media/log/dev path.

## Testing on another computer

1. Copy the `ChankArts Audio Visualizer/` folder (or the v0.4.0 package) to
   the target machine — do not mix with the development folder.
2. macOS: run `Application/ChankArts Audio Visualizer.app`
   (first launch: right-click → Open).
3. First launch shows the welcome + tour; verify, then create a project,
   import audio, export a short video.
4. Settings → Storage shows "Portable (this drive)" when run from the drive.
5. Android: `adb install` the debug APK from
   `src-tauri/gen/android/app/build/outputs/apk/` and repeat the flow on a
   physical device.
