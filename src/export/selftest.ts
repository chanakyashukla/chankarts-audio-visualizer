// Export self-test: runs the complete render+encode pipeline against a
// generated test tone and records the result, for automated QA.
// Triggered by launching the app with CAV_SELFTEST_EXPORT=1.

import { invoke } from "@tauri-apps/api/core";
import type { AppPaths } from "../types";
import { runExport, type ExportResult } from "./engine";
import { renderComposition } from "../visualizers/engine/stage";
import { visualizerById } from "../visualizers/registry";
import { mergeSettings } from "../visualizers/engine/settings";
import { DEFAULT_ARTWORK, DEFAULT_LOGO, DEFAULT_EXPORT } from "../artwork/defaults";
import { drawLyrics } from "../lyrics/render";
import { writeTextFile, joinPath } from "../projects/api";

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
  try {
    await invoke("generate_test_tone", { path: tonePath, seconds: 6, freq: 220 });
    const encoder = await invoke<string>("export_encoder_info");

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
        settings: mergeSettings(vis?.defaultSettings),
        artwork: { ...DEFAULT_ARTWORK, enabled: true, style: "blurred-center" },
        logo: { ...DEFAULT_LOGO, enabled: true, imagePath: null },
        lyrics: null,
        lyricRenderer: drawLyrics,
        media: { background: null, logo: null, artwork: null },
      },
      { background: null, logo: null, artwork: null },
      () => undefined,
      () => false,
    );
    void DEFAULT_EXPORT;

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

export { renderComposition };
