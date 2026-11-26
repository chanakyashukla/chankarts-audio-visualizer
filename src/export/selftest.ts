// Export self-test: runs the complete render+encode pipeline against a
// generated test tone and records the result, for automated QA.
// Triggered by launching the app with CAV_SELFTEST_EXPORT=1.

import { invoke } from "@tauri-apps/api/core";
import type { AppPaths } from "../types";
import { runExport, type ExportResult } from "./engine";
import { visualizerById } from "../visualizers/registry";
import { mergeSettings } from "../visualizers/engine/settings";
import { DEFAULT_ARTWORK, DEFAULT_LOGO, DEFAULT_EXPORT } from "../artwork/defaults";
import { DEFAULT_TEXT_COMPOSITION } from "../typography/defaults";
import { drawLyrics } from "../lyrics/render";
import { writeTextFile, joinPath, appendLog, writeFileB64 } from "../projects/api";
import { getMedia, setMediaImage } from "../media/images";

/** Create a real PNG (artwork/logo/background) so the self-test exercises the
 *  exact image-drawing path users hit - canvas taint breaks toBlob. */
async function makeTestImage(path: string): Promise<void> {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 320;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 320, 320);
    g.addColorStop(0, "#7a5cff");
    g.addColorStop(1, "#00e5ff");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 320, 320);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 120px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("♪", 160, 160);
  }
  const dataUrl = c.toDataURL("image/png");
  await writeFileB64(path, dataUrl.split(",")[1]);
}

export interface SelfTestResult {
  status: "ok" | "failed";
  at: string;
  error?: string;
  result?: ExportResult;
  encoder?: string;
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
    const artPath = joinPath(paths.exportCache, "selftest-art.png");
    await makeTestImage(artPath);
    await setMediaImage("artwork", artPath);
    await setMediaImage("logo", artPath);
    await setMediaImage("background", artPath);
    log("querying encoder");
    const encoder = await invoke<string>("export_encoder_info");
    log(`encoder: ${encoder}`);
    log("starting export");

    const vis = visualizerById("classic-spectrum-bars");
    const result = await runExport(
      {
        width: 640,
        height: 360,
        fps: 25,
        quality: "smaller",
        includeAudio: true,
        outputPath: videoPath,
        audioPath: tonePath,
        analysisWavPath: tonePath,
        logDir: paths.logs,
      },
      {
        visualizer: vis,
        visState: vis?.createState ? vis.createState() : {},
        settings: mergeSettings({ ...vis?.defaultSettings, background: { ...mergeSettings(vis?.defaultSettings).background, type: "image", imagePath: artPath } }),
        artwork: { ...DEFAULT_ARTWORK, enabled: true, style: "blurred-center", imagePath: artPath },
        logo: { ...DEFAULT_LOGO, enabled: true, imagePath: artPath },
        text: {
          title: { ...DEFAULT_TEXT_COMPOSITION.title, enabled: true, text: "Self Test" },
          artist: { ...DEFAULT_TEXT_COMPOSITION.artist, enabled: true, text: "ChankArts" },
        },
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

    const payload: SelfTestResult = {
      status: "ok",
      at: new Date().toISOString(),
      result,
      encoder,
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
