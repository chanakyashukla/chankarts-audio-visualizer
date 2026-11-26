# ChankArts Audio Visualizer — Release Handover (v0.4.0)

© 2026 Chanakya Shukla. All Rights Reserved. · ChankArts Digital Labs
www.chankarts.com · chankarts.official@gmail.com · Made in India 🇮🇳

## What was built and verified on this machine

| Target | Build status | Verification |
|--------|--------------|--------------|
| **macOS Universal (x86_64 + arm64)** | ✅ built | `lipo -info` confirms **x86_64 + arm64** in the app binary **and** the bundled FFmpeg/ffprobe encoders; ad-hoc signed; runs on this Intel machine (export self-test passed on this codebase) |
| macOS Intel (single-arch) | ✅ built (v0.3.0) | fully feature-tested incl. MP4 export |
| **Android (aarch64, debug APK)** | ✅ build attempted — result in section below | not device-tested (no device/emulator available) |
| Windows x64 | ⛔ not built | no Windows runner on this machine; CI workflow + instructions provided |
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

1. **Windows x64**: needs a Windows machine/runner + a Windows
   `ffmpeg-x86_64-pc-windows-msvc.exe` in `src-tauri/binaries/`. Not claimed
   as working until built and tested there.
2. **iOS**: needs Xcode + Apple Developer team (signing, provisioning,
   TestFlight). The AVFoundation encoder plugin design is documented in
   PLATFORMS.md; not compiled here.
3. **Android**: debug APK built as far as this machine allows; **no device or
   emulator testing performed** — treat as unvalidated until installed on a
   physical device. Release AAB needs a Play keystore (secrets).
4. **DMG**: regenerate post-reboot (above).
5. **Signing/notarisation**: builds are ad-hoc signed QA builds only.
   Developer ID + notarisation require Apple credentials (see CI secrets).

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
