# Portability

## Drive layout

The distribution folder is designed to travel on a USB drive:

```
ChankArts Audio Visualizer/
├── Application/     the app (per-platform build + bundled encoder live here)
├── Data/            settings.json, Autosave/ (recovery snapshots)
├── Projects/        .cavproj project files
├── Presets/         custom-presets.json (presets, themes, favorites)
├── MediaCache/      decode cache (safe to delete)
├── ExportCache/     export test/temp output (safe to delete)
├── Logs/            app.log, export-ffmpeg.log
└── README.txt
```

## Portable-mode detection

At startup the Rust backend resolves the data root (`state.rs`):

1. Walk up to 8 levels from the executable's directory looking for a folder
   that contains `Data/`, `Projects/` and `Presets/` siblings.
2. Verify writability with a probe file.
3. If found and writable → **portable mode**: all data lives beside the app.
4. Otherwise → **fallback mode**: `~/Library/Application Support/ChankArts
   Audio Visualizer/` (macOS) or `%APPDATA%\ChankArts Audio Visualizer\`
   (Windows). The app creates the same folder structure there and tells the
   user in **Settings → Storage & portability**.

Notes:

- Works in development too: `Application/src-tauri/target/...` walks up to the
  distribution root on the drive.
- Packaged macOS `.app` bundles are detected as well (the walk-up passes
  through `Contents/MacOS`).
- If the drive is mounted read-only on some computer, the app transparently
  uses the fallback location instead of failing - nothing is written outside
  those two roots.

## Project portability

- Projects store **relative asset paths** and can *collect* media:
  **My Projects → Collect media into project folder** copies the audio into
  `<Project name>.assets/` next to the `.cavproj` and records the relative
  path.
- On open, the app tries the relative path first (project folder), then the
  absolute path recorded at save time, and warns (recoverable) if the media is
  missing - references are never silently dropped.
- Absolute paths are recorded as informational metadata only.

## Cross-platform reality check

- **Windows and macOS builds are separate binaries.** A Windows `.exe` cannot
  run on macOS and vice versa. Ship both builds in `Application/` (or instruct
  users which one applies to their machine).
- File paths inside `.cavproj` files use `/` separators for relative paths so
  projects move between Windows and macOS.
- FAT32 drives (common on USB sticks) work; note FAT32's 4 GB per-file limit -
  decode cache entries are a few hundred MB at most.

## Platform prerequisites

| Platform | Requirement | Notes |
|----------|-------------|-------|
| Windows 10/11 x64 | WebView2 Runtime | Preinstalled on current Windows 10/11; the NSIS installer can bootstrap it (`downloadBootstrapper`) |
| macOS 10.15+ (Intel) | none | separate x64 build |
| macOS 10.15+ (Apple Silicon) | none | separate arm64 build |

macOS distribution notes: Gatekeeper blocks unsigned apps from unidentified
developers. For public distribution an Apple Developer ID certificate +
notarization is required; for personal use, right-click → Open works. This
release is unsigned - document this to users honestly.

## Data preserved when moving the drive

Everything: projects (including artwork/logo references and export
settings), saved presets, colour themes, favorites, settings, autosaves and
the decode cache. The first launch on a new computer resolves the same
portable root because it is located relative to the executable.

## Bundled encoder resolution

The FFmpeg sidecar is packaged with the application (Tauri `externalBin`):
`ffmpeg-<target-triple>` beside the executable (inside the `.app` bundle on
macOS, beside the `.exe` on Windows). The exporter also falls back to
`ffmpeg` beside the executable (portable layout) and finally `PATH`, and
reports an actionable error if none is found. This works identically in
portable and installed modes - nothing is written outside the documented
folders, and export temp data streams through a pipe (no large temp files).
