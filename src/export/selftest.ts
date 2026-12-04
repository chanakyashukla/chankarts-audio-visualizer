// Export self-test: runs the complete render+encode pipeline against a
// generated test tone and records the result, for automated QA.
// Triggered by launching the app with CAV_SELFTEST_EXPORT=1.
//
// The harness drives the REAL customer path: it imports artwork/logo through
// the project store (the same actions the panels use), so the preview media
// sync and the export both receive the images exactly as a user would. It
// does NOT poke the media slots directly - that used to mask sync defects.

import { invoke } from "@tauri-apps/api/core";
import type { AppPaths } from "../types";
import { runExport, type ExportResult } from "./engine";
import { visualizerById } from "../visualizers/registry";
import { DEFAULT_EXPORT } from "../artwork/defaults";
import { drawLyrics } from "../lyrics/render";
import { writeTextFile, joinPath, appendLog, writeFileB64 } from "../projects/api";
import { getMedia } from "../media/images";
import { useProjectStore } from "../state/project";

/** High-resolution artwork with fine detail (checkerboard, rings, small text)
 *  so blur, upscaling or a low-resolution source is obvious in the export. */
async function makeArtworkImage(path: string): Promise<void> {
  const S = 2048;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, "#7a5cff");
    g.addColorStop(0.5, "#ff2d95");
    g.addColorStop(1, "#00e5ff");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // 2px-scale checkerboard: any resampling loss shows up immediately.
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    for (let y = 0; y < S; y += 16) {
      for (let x = 0; x < S; x += 16) {
        if (((x + y) / 16) % 2 === 0) ctx.fillRect(x, y, 8, 8);
      }
    }
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    for (let r = 200; r <= 960; r += 48) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 420px system-ui";
    ctx.fillText("CA", S / 2, S / 2 - 140);
    ctx.font = "bold 96px system-ui";
    ctx.fillText("CHANKARTS AUDIO VISUALIZER", S / 2, S / 2 + 260);
    ctx.font = "bold 48px system-ui";
    ctx.fillText("2048px REFERENCE ARTWORK", S / 2, S / 2 + 380);
    ctx.font = "36px system-ui";
    ctx.fillText("detail detail detail detail detail", S / 2, S / 2 + 470);
  }
  const dataUrl = c.toDataURL("image/png");
  await writeFileB64(path, dataUrl.split(",")[1]);
}

/** Transparent PNG logo - alpha must survive the whole pipeline. */
async function makeLogoImage(path: string): Promise<void> {
  const W = 1024;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (ctx) {
    // No background fill: the canvas stays fully transparent.
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 190, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#00e5ff";
    ctx.font = "bold 200px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CA", W / 2, H / 2 + 8);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 44px system-ui";
    ctx.fillText("BRAND", W / 2, H - 46);
  }
  const dataUrl = c.toDataURL("image/png");
  await writeFileB64(path, dataUrl.split(",")[1]);
}

/** JPEG background - exercises the JPEG decode path end-to-end (the
 *  artwork slot covers PNG, the logo slot covers transparent PNG). */
async function makeBackgroundJpeg(path: string): Promise<void> {
  const W = 1920;
  const H = 1080;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#1a1040");
    g.addColorStop(0.5, "#401038");
    g.addColorStop(1, "#0a2a48");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    for (let i = 0; i < 40; i++) {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 30 + i * 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = "bold 64px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("JPEG BACKGROUND", W / 2, H - 80);
  }
  const dataUrl = c.toDataURL("image/jpeg", 0.92);
  await writeFileB64(path, dataUrl.split(",")[1]);
}

export interface SelfTestResult {
  status: "ok" | "failed";
  at: string;
  error?: string;
  result?: ExportResult;
  encoder?: string;
  /** Real-path evidence: which images the sync actually loaded for export. */
  artworkPath?: string | null;
  logoPath?: string | null;
  media?: { artwork: boolean; logo: boolean; background: boolean };
}

export function selfTestRequested(): Promise<boolean> {
  return invoke<boolean>("selftest_requested");
}

export async function runExportSelfTest(paths: AppPaths): Promise<SelfTestResult> {
  const tonePath = joinPath(paths.exportCache, "selftest-tone.wav");
  const videoPath = joinPath(paths.exportCache, "selftest.mp4");
  const log = (m: string) => void appendLog(`[selftest] ${m}`);
  try {
    await writeTextFile(
      joinPath(paths.data, "selftest-result.json"),
      JSON.stringify({ status: "running", at: new Date().toISOString() }, null, 2),
    );
    log("generating test tone");
    await invoke("generate_test_tone", { path: tonePath, seconds: 6, freq: 220 });
    log("generating test images");
    const artPath = joinPath(paths.exportCache, "selftest-art-2048.png");
    const logoPath = joinPath(paths.exportCache, "selftest-logo-transparent.png");
    const bgPath = joinPath(paths.exportCache, "selftest-bg-1920x1080.jpg");
    await makeArtworkImage(artPath);
    await makeLogoImage(logoPath);
    await makeBackgroundJpeg(bgPath);

    // Import through the REAL project store - the same actions the Artwork
    // and Branding panels perform. The preview media sync (AppShell) is the
    // only thing that turns these paths into renderable images.
    const store = useProjectStore.getState();
    await store.setArtworkImage(artPath);
    store.setLogoImage(logoPath);
    store.patchBackground({ type: "image", imagePath: bgPath, imageSource: null });
    // Static transform: no beat pulse or parallax drift, so exported frames
    // are geometrically deterministic and can be compared against the source.
    store.patchArtwork({ audioReactive: false, parallax: 0 });
    store.patchTextElement("title", { enabled: true, text: "Self Test" });
    store.patchTextElement("artist", { enabled: true, text: "ChankArts" });

    log("querying encoder");
    const encoder = await invoke<string>("export_encoder_info");
    log(`encoder: ${encoder}`);
    log("starting export");

    const state = useProjectStore.getState();
    const vis = visualizerById(state.visualizerId) ?? visualizerById("classic-spectrum-bars");
    const result = await runExport(
      {
        width: DEFAULT_EXPORT.width,
        height: DEFAULT_EXPORT.height,
        fps: DEFAULT_EXPORT.fps,
        quality: DEFAULT_EXPORT.quality,
        includeAudio: true,
        outputPath: videoPath,
        audioPath: tonePath,
        analysisWavPath: tonePath,
        logDir: paths.logs,
      },
      {
        visualizer: vis,
        visState: vis?.createState ? vis.createState() : {},
        settings: state.settings,
        artwork: state.composition.artwork,
        logo: state.composition.logo,
        text: state.composition.text,
        lyrics: null,
        lyricRenderer: drawLyrics,
        media: getMedia(),
      },
      getMedia(),
      (p) => {
        if (p.framesDone % 50 === 0) log(p.message);
      },
      () => false,
    );
    void DEFAULT_EXPORT;
    log(`done: ${result.framesWritten} frames, ${result.durationSeconds.toFixed(2)}s`);

    const media = getMedia();
    const payload: SelfTestResult = {
      status: "ok",
      at: new Date().toISOString(),
      result,
      encoder,
      artworkPath: state.composition.artwork.imagePath,
      logoPath: state.composition.logo.imagePath,
      media: {
        artwork: media.artwork !== null,
        logo: media.logo !== null,
        background: media.background !== null,
      },
    };
    await writeTextFile(joinPath(paths.data, "selftest-result.json"), JSON.stringify(payload, null, 2));
    return payload;
  } catch (e) {
    const payload: SelfTestResult = {
      status: "failed",
      at: new Date().toISOString(),
      error: String(e),
    };
    await writeTextFile(joinPath(paths.data, "selftest-result.json"), JSON.stringify(payload, null, 2));
    return payload;
  }
}
