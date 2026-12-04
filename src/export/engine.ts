// Export engine: renders the shared composition at deterministic timestamps
// and streams JPEG frames into the bundled FFmpeg encoder via raw IPC.

import { invoke } from "@tauri-apps/api/core";
import type { RenderEnv, StageMedia } from "../types";
import { renderComposition, type StageContent } from "../visualizers/engine/stage";
import { isPremiumVisualizer } from "../visualizers/registry";
import { hasEntitlement } from "../licensing/entitlements";
import { precomputeAnalysis } from "./analysis";
import { parseWav, type PcmData } from "./wav";
import { missingExportMedia, missingMediaMessage } from "./media-check";
import { b64ToArrayBuffer } from "../utils/bytes";
import { readFileB64, toAssetUrl } from "../projects/api";
import { isMediaLoaded, whenMediaReady } from "../media/images";

/** Load file bytes via the asset protocol (fast), falling back to b64 IPC. */
async function loadFileBytes(path: string): Promise<ArrayBuffer> {
  try {
    const fetchPromise = fetch(toAssetUrl(path)).then((resp) =>
      resp.ok ? resp.arrayBuffer() : Promise.reject(new Error("asset fetch failed")),
    );
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("asset fetch timeout")), 4000),
    );
    return await Promise.race([fetchPromise, timeout]);
  } catch {
    /* fall back below */
  }
  const b64 = await readFileB64(path);
  return b64ToArrayBuffer(b64);
}

export interface ExportConfig {
  width: number;
  height: number;
  fps: number;
  quality: "smaller" | "standard" | "high";
  includeAudio: boolean;
  outputPath: string;
  /** File muxed into the MP4 (any format FFmpeg decodes). */
  audioPath: string | null;
  /** WAV decode cache used for analysis (null = decode in Web Audio). */
  analysisWavPath: string | null;
  logDir: string;
}

export interface ExportProgress {
  phase: "preparing" | "rendering" | "finalizing" | "done";
  framesDone: number;
  framesTotal: number;
  percent: number;
  message: string;
}

export interface ExportResult {
  outputPath: string;
  sizeBytes: number;
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio: boolean;
  framesWritten: number;
}

export const QUALITY_PROFILES: Record<
  ExportConfig["quality"],
  { crf: number; preset: string; audioBitrateKbps: number; jpegQuality: number; label: string }
> = {
  smaller: { crf: 28, preset: "veryfast", audioBitrateKbps: 128, jpegQuality: 0.82, label: "Smaller File" },
  standard: { crf: 21, preset: "fast", audioBitrateKbps: 192, jpegQuality: 0.9, label: "Standard" },
  high: { crf: 17, preset: "medium", audioBitrateKbps: 256, jpegQuality: 0.95, label: "High Quality" },
};

export function estimateSizeBytes(
  durationSeconds: number,
  quality: ExportConfig["quality"],
  width: number,
  height: number,
): number {
  const profile = QUALITY_PROFILES[quality];
  // Rough heuristic: H.264 bitrate ~ (width*height*fps*bits-per-pixel).
  const bpp = quality === "smaller" ? 0.035 : quality === "standard" ? 0.06 : 0.1;
  const videoBps = width * height * 30 * bpp;
  const audioBps = profile.audioBitrateKbps * 1000;
  return Math.round((videoBps + audioBps) * durationSeconds);
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("frame encoding failed"));
            return;
          }
          blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
        },
        "image/jpeg",
        quality,
      );
    } catch (e) {
      // WebKit refuses toBlob on a canvas tainted by a non-CORS image.
      if (e instanceof DOMException && e.name === "SecurityError") {
        reject(new Error(
          "A composition image is not export-safe. Re-import the artwork/logo " +
            "image (the app reloads images in an export-safe way), then retry.",
        ));
      } else {
        reject(e);
      }
    }
  });
}

export class ExportCancelled extends Error {
  constructor() {
    super("Export cancelled");
    this.name = "ExportCancelled";
  }
}

/**
 * Render the complete composition for the full audio duration and encode an
 * MP4 with the original audio. Uses the same renderComposition as the preview.
 */
export async function runExport(
  config: ExportConfig,
  content: StageContent,
  media: StageMedia,
  onProgress: (p: ExportProgress) => void,
  isCancelled: () => boolean,
): Promise<ExportResult> {
  const profile = QUALITY_PROFILES[config.quality];

  // Entitlement enforcement lives in engine logic (not in the UI).
  if (
    content.visualizer &&
    isPremiumVisualizer(content.visualizer) &&
    !hasEntitlement("premiumVisualizers")
  ) {
    throw new Error(
      `“${content.visualizer.name}” is part of the Premium collection. ` +
        "Premium export requires a ChankArts licence - you can preview it freely in the studio.",
    );
  }

  // Images the composition needs must be decoded before frame 1 - a logo or
  // artwork imported moments ago may still be loading.
  await whenMediaReady();
  const missing = missingExportMedia(content, (slot, path) => isMediaLoaded(slot, path));
  if (missing.length > 0) {
    throw new Error(missingMediaMessage(missing));
  }

  onProgress({ phase: "preparing", framesDone: 0, framesTotal: 0, percent: 0, message: "Analyzing audio…" });

  // 1. Decode PCM and precompute deterministic analysis frames.
  let pcm: PcmData | null = null;
  if (config.analysisWavPath) {
    pcm = parseWav(await loadFileBytes(config.analysisWavPath));
  } else if (config.audioPath) {
    // Native-fallback track: decode through the system audio engine.
    const ctx = new (window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const buffer = await ctx.decodeAudioData(await loadFileBytes(config.audioPath));
    const channels: Float32Array[] = [];
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      channels.push(new Float32Array(buffer.getChannelData(c)));
    }
    pcm = { sampleRate: buffer.sampleRate, channels };
    void ctx.close();
  }
  const duration = pcm
    ? pcm.channels[0].length / pcm.sampleRate
    : (content.lyrics && content.lyrics.lines.length > 0
        ? content.lyrics.lines[content.lyrics.lines.length - 1].end
        : null) ?? 30;

  const analysisFrames = precomputeAnalysis(pcm ?? silentPcm(duration), {
    fps: config.fps,
    fftSize: 2048,
    smoothing: 0.75,
    sensitivity: 1,
    duration,
  });
  const framesTotal = analysisFrames.length;

  // 2. Start the encoder.
  await invoke("export_start", {
    config: {
      outputPath: config.outputPath,
      width: config.width,
      height: config.height,
      fps: config.fps,
      crf: profile.crf,
      preset: profile.preset,
      audioPath: config.includeAudio ? config.audioPath : null,
      audioBitrateKbps: profile.audioBitrateKbps,
      logDir: config.logDir,
    },
  });

  // 3. Render + stream frames.
  const canvas = document.createElement("canvas");
  canvas.width = config.width;
  canvas.height = config.height;
  const ctx = canvas.getContext("2d");
  const layer = document.createElement("canvas");
  layer.width = config.width;
  layer.height = config.height;
  const layerCtx = layer.getContext("2d");
  if (!ctx || !layerCtx) {
    await invoke("export_cancel");
    throw new Error("could not create the render surface");
  }

  try {
    for (let i = 0; i < framesTotal; i++) {
      if (isCancelled()) {
        await invoke("export_cancel");
        throw new ExportCancelled();
      }
      const t = i / config.fps;
      const frame = analysisFrames[i];
      const env: RenderEnv = {
        width: config.width,
        height: config.height,
        time: t,
        dt: 1 / config.fps,
        beat: frame.beat.pulse,
        quality: "high",
        media,
      };
      renderComposition(ctx, layerCtx, frame, content, env);
      const jpeg = await canvasToJpeg(canvas, profile.jpegQuality);
      await invoke("export_write_frame", jpeg);

      if (i % 5 === 0 || i === framesTotal - 1) {
        onProgress({
          phase: "rendering",
          framesDone: i + 1,
          framesTotal,
          percent: Math.round(((i + 1) / framesTotal) * 100),
          message: `Rendering frame ${i + 1} / ${framesTotal}`,
        });
      }
    }

    onProgress({ phase: "finalizing", framesDone: framesTotal, framesTotal, percent: 100, message: "Finalizing MP4…" });
    const result = await invoke<ExportResult & { outputPath: string }>("export_finish");
    onProgress({ phase: "done", framesDone: framesTotal, framesTotal, percent: 100, message: "Export complete" });
    return {
      outputPath: result.outputPath,
      sizeBytes: result.sizeBytes,
      durationSeconds: result.durationSeconds,
      width: result.width,
      height: result.height,
      hasAudio: result.hasAudio,
      framesWritten: result.framesWritten,
    };
  } catch (e) {
    // Ensure the encoder never keeps running and never leaves a partial file.
    try {
      await invoke("export_cancel");
    } catch {
      /* already stopped */
    }
    throw e;
  }
}

function silentPcm(duration: number): PcmData {
  return {
    sampleRate: 44100,
    channels: [new Float32Array(Math.ceil(duration * 44100))],
  };
}

export async function encoderInfo(): Promise<string> {
  return invoke<string>("export_encoder_info");
}

export async function diskFreeBytes(path: string): Promise<number> {
  return invoke<number>("disk_free_bytes", { path });
}
