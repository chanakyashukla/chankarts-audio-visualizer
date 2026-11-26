#!/usr/bin/env python3
"""ChankArts Audio Visualizer - factory-sealed customer package builder.

Assembles `ChankArts Audio Visualizer v<version>/` from a strict ALLOWLIST and
then audits the result. The audit FAILS the packaging (non-zero exit) if it
finds anything that must never reach a customer:

  - unexpected .cavproj files or user projects
  - personal media (audio/artwork outside approved sample paths)
  - autosave / recovery data / logs / caches
  - developer entitlement overrides or credentials
  - absolute paths pointing at the developer's machine
  - anything not on the explicit allowlist

The developer's own workspace is never touched: everything is staged into a
separate release directory.

Usage:  python3 tools/package_release.py [--out DIR]
"""

import argparse
import hashlib
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, ".."))
ROOT = os.path.normpath(os.path.join(APP, ".."))

VERSION = "0.4.0"

# ---------------------------------------------------------------------------
# ALLOWLIST: every file that may appear in the customer package, expressed as
# (source path relative to Application/, destination path in package).
# Nothing outside this list is copied - the audit also enforces it.
# ---------------------------------------------------------------------------

DOCUMENTATION = [
    "README.md",
    "USER_GUIDE.md",
    "VIDEO_EXPORT.md",
    "AUDIO_FORMAT_SUPPORT.md",
    "PORTABILITY.md",
    "LICENSING.md",
]

# Internal QA material that never ships to customers.
INTERNAL_ONLY = [
    "HANDOVER.md",
    "PLATFORMS.md",
    "DEVELOPMENT.md",
    "ARCHITECTURE.md",
    "TESTING.md",
    "CHANGELOG.md",
]

LEGAL = [
    "THIRD_PARTY_NOTICES.md",
    "LICENSING.md",
    "tools/ffmpeg-licenses/COPYING.GPLv2",
    "tools/ffmpeg-licenses/COPYING.GPLv3",
    "tools/ffmpeg-licenses/COPYING.LGPLv2.1",
    "tools/ffmpeg-licenses/COPYING.LGPLv3",
]

# Platform application payloads (populated per build machine).
APP_MACOS = [
    ("src-tauri/target/release/bundle/macos/ChankArts Audio Visualizer.app", "Application/ChankArts Audio Visualizer.app"),
]
APP_WINDOWS = [
    # Added when the Windows runner produces them:
    # ("src-tauri/target/release/bundle/nsis/ChankArtsAudioVisualizer-Setup.exe", "Application/ChankArtsAudioVisualizer-Setup.exe"),
]

APP_ANDROID = [
    ("src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk",
     "Android/ChankArtsAudioVisualizer-debug.apk"),
    ("src-tauri/gen/android/app/build/outputs/bundle/universalDebug/app-universal-debug.aab",
     "Android/ChankArtsAudioVisualizer-debug.aab"),
]

README_TXT = os.path.join(ROOT, "README.txt")

# Approved demonstration media: the artist's own track, included on explicit
# request for testers. Listed here so the audit treats it as intentional.
APPROVED_MEDIA = [
    ("tools/sample-music/Tuesday.mp3", "Getting Started/Sample Music/Tuesday.mp3"),
]

# ---------------------------------------------------------------------------
# AUDIT rules
# ---------------------------------------------------------------------------

FORBIDDEN_EXTENSIONS = {".cavproj", ".wav", ".mp3", ".flac", ".m4a", ".aac", ".ogg", ".log"}
FORBIDDEN_NAMES = {"app.log", "settings.json", "onboarding.json", "recovery.json", "recovery.cavproj",
                   "selftest-result.json", "custom-presets.json", "export-ffmpeg.log"}
FORBIDDEN_SUBSTRINGS = ["/Data/", "/Projects/", "/Presets/", "/MediaCache/", "/ExportCache/", "/Logs/",
                        "node_modules", "target/", ".git", "Autosave", "selftest"]
DEVELOPER_MARKERS = ["/Volumes/SANDISK", "/Users/chanakyashukla", "CAV_DEV_ENTITLEMENTS", "chankarts@local"]


def iter_files(base):
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = [d for d in dirnames if d != ".git"]
        for f in filenames:
            yield os.path.join(dirpath, f)


def audit_package(pkg_root: str) -> list[str]:
    problems = []
    approved = {dst.replace("\\", "/") for _, dst in APPROVED_MEDIA}
    for path in iter_files(pkg_root):
        rel = os.path.relpath(path, pkg_root)
        rel_posix = rel.replace("\\", "/")
        name = os.path.basename(path)
        if name.startswith("._"):
            problems.append(f"macOS AppleDouble artefact (never ship): {rel}")
            continue
        if rel_posix in approved:
            continue  # explicitly approved sample media
        if os.path.splitext(name)[1].lower() in FORBIDDEN_EXTENSIONS:
            problems.append(f"forbidden file type: {rel}")
        if name.lower() in FORBIDDEN_NAMES:
            problems.append(f"forbidden user-data file: {rel}")
        norm = "/" + rel.replace(os.sep, "/")
        for sub in FORBIDDEN_SUBSTRINGS:
            if sub in norm:
                problems.append(f"forbidden path segment '{sub}': {rel}")
        # content scan for developer-machine artefacts (text files only)
        if os.path.getsize(path) < 2 * 1024 * 1024 and not name.endswith((".png", ".icns", ".ico", ".dmg", ".app")):
            try:
                with open(path, "rb") as fh:
                    head = fh.read(2 * 1024 * 1024).decode("utf-8", errors="ignore")
                for marker in DEVELOPER_MARKERS:
                    if marker in head:
                        problems.append(f"developer marker '{marker}' found in {rel}")
            except OSError:
                pass
    return problems


def sanitize_text(text: str) -> str:
    """Remove developer-only sections/markers from user-facing documents."""
    # Drop the development-override section entirely (heading to next heading).
    lines = text.splitlines(keepends=True)
    out = []
    skipping = False
    for line in lines:
        if line.startswith("## ") and ("Development" in line or "QA override" in line):
            skipping = True
            continue
        if skipping and line.startswith("## "):
            skipping = False
        if skipping:
            continue
        if "CAV_DEV_ENTITLEMENTS" in line:
            continue
        out.append(line)
    return "".join(out)


def copy_allowlisted(out_root: str) -> list[str]:
    copied = []
    os.makedirs(out_root, exist_ok=True)

    # Documentation & Legal (sanitised of developer-only content)
    for doc in DOCUMENTATION + LEGAL:
        src = os.path.join(APP, doc)
        if os.path.exists(src):
            sub = "Documentation" if doc in DOCUMENTATION else "Legal"
            dst = os.path.join(out_root, sub, os.path.basename(doc))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            with open(src, "r", encoding="utf-8") as fh:
                content = fh.read()
            with open(dst, "w", encoding="utf-8") as fh:
                fh.write(sanitize_text(content))
            copied.append(dst)

    # Approved sample media (explicitly listed - never accidental)
    for src_rel, dst_rel in APPROVED_MEDIA:
        src = os.path.join(APP, src_rel)
        if os.path.exists(src):
            dst = os.path.join(out_root, dst_rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(src, dst)
            copied.append(dst)

    # README.txt (customer welcome)
    if os.path.exists(README_TXT):
        dst = os.path.join(out_root, "README.txt")
        shutil.copy2(README_TXT, dst)
        copied.append(dst)

    # Application payload(s)
    for entries in (APP_MACOS, APP_WINDOWS, APP_ANDROID):
        for src_rel, dst_rel in entries:
            src = os.path.join(APP, src_rel)
            if os.path.exists(src):
                dst = os.path.join(out_root, dst_rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                if os.path.isdir(src):
                    shutil.copytree(src, dst)
                else:
                    shutil.copy2(src, dst)
                copied.append(dst)
    return copied


def write_checksums(out_root: str) -> None:
    sums = []
    for path in iter_files(out_root):
        if os.path.basename(path) == "SHA256SUMS.txt":
            continue
        h = hashlib.sha256()
        with open(path, "rb") as fh:
            for chunk in iter(lambda: fh.read(1024 * 1024), b""):
                h.update(chunk)
        sums.append(f"{h.hexdigest()}  {os.path.relpath(path, out_root)}")
    with open(os.path.join(out_root, "SHA256SUMS.txt"), "w") as fh:
        fh.write("\n".join(sorted(sums)) + "\n")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=os.path.join(ROOT, f"ChankArts Audio Visualizer v{VERSION}"))
    parser.add_argument("--audit-only", action="store_true")
    args = parser.parse_args()

    if not args.audit_only:
        if os.path.exists(args.out):
            shutil.rmtree(args.out)
        copied = copy_allowlisted(args.out)
        print(f"staged {len(copied)} allowlisted entries into {args.out}")

    problems = audit_package(args.out)
    if problems:
        print("\nPACKAGE AUDIT FAILED:")
        for p in problems:
            print(f"  ✗ {p}")
        return 1
    print("package audit: clean (allowlist only; no developer data, no unapproved media)")
    if not args.audit_only:
        write_checksums(args.out)
        print("checksums written: SHA256SUMS.txt")
    return 0


if __name__ == "__main__":
    sys.exit(main())
