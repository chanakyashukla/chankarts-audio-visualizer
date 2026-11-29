// Export dialog: resolution presets, quality profiles, progress and cancel.

import React, { useEffect, useState } from "react";
import type { Aspect } from "../types";
import { useProjectStore } from "../state/project";
import { usePlayerStore } from "../state/player";
import { useAppStore } from "../state/app";
import {
  ExportCancelled,
  estimateSizeBytes,
  encoderInfo,
  diskFreeBytes,
  runExport,
  type ExportProgress,
} from "../export/engine";
import { setExportActive } from "../export/runtime";
import { audioEngine } from "../audio/engine";
import { askSaveVideoPath, fileNameOf, parentDir, revealInFinder } from "../projects/api";
import { formatTime } from "../utils/format";
import { visualizerById, isPremiumVisualizer } from "../visualizers/registry";
import { hasEntitlement } from "../licensing/entitlements";
import { usePremiumUI } from "../licensing/premium-ui";
import { useLiveStore } from "../live/store";
import { drawLyrics } from "../lyrics/render";
import { getMedia } from "../media/images";

const RESOLUTIONS: Record<Aspect, [number, number][]> = {
  landscape: [
    [1920, 1080],
    [1280, 720],
    [854, 480],
  ],
  portrait: [
    [1080, 1920],
    [720, 1280],
    [480, 854],
  ],
  square: [
    [1080, 1080],
    [720, 720],
    [480, 480],
  ],
};

const ASPECT_LABEL: Record<Aspect, string> = {
  landscape: "Landscape 16:9",
  portrait: "Portrait 9:16",
  square: "Square 1:1",
};

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "unknown";
  const mb = bytes / (1024 * 1024);
  return mb > 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}

export function ExportDialog(props: { onClose: () => void }): React.ReactElement {
  const project = useProjectStore();
  const duration = usePlayerStore((s) => s.duration);
  const toast = useAppStore((s) => s.toast);
  const paths = useAppStore((s) => s.paths);

  const exp = project.composition.export;
  const aspect = project.composition.aspect;
  const selectedVis = visualizerById(project.visualizerId);
  const premiumLocked = selectedVis ? isPremiumVisualizer(selectedVis) && !hasEntitlement("premiumVisualizers") : false;
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [resultPath, setResultPath] = useState<string | null>(null);
  const [encoderReady, setEncoderReady] = useState<boolean | null>(null);
  const [freeSpace, setFreeSpace] = useState<number>(0);
  const cancelledRef = React.useRef(false);

  useEffect(() => {
    void encoderInfo().then(
      () => setEncoderReady(true),
      () => setEncoderReady(false),
    );
    const dir = exp.outputDirectory ?? paths?.projects ?? null;
    if (dir) void diskFreeBytes(dir).then(setFreeSpace, () => setFreeSpace(0));
  }, []);

  const liveRunning = useLiveStore((s) => s.running);
  const resolution = RESOLUTIONS[aspect];
  const sizeEstimate = estimateSizeBytes(duration || 180, exp.quality, exp.width, exp.height);
  const targetDir = exp.outputDirectory ?? paths?.projects ?? "";
  const diskWarning = freeSpace > 0 && sizeEstimate > freeSpace;

  const pickOutput = async () => {
    const baseName = (project.name || "untitled").replace(/[^\w\- ]+/g, "").trim() || "untitled";
    const suggestion = exp.outputFileName || `${baseName}-${exp.width}x${exp.height}.mp4`;
    const path = await askSaveVideoPath(suggestion);
    if (path) {
      project.patchExportSettings({
        outputFileName: fileNameOf(path),
        outputDirectory: parentDir(path),
      });
    }
  };

  const startExport = async () => {
    const name = exp.outputFileName?.trim() || `${(project.name || "untitled").replace(/[^\w\- ]+/g, "")}-${exp.width}x${exp.height}.mp4`;
    const outputPath = `${targetDir.replace(/\/$/, "")}/${name.endsWith(".mp4") ? name : `${name}.mp4`}`;
    setRunning(true);
    cancelledRef.current = false;
    setCancelled(false);
    setResultPath(null);
    setProgress({ phase: "preparing", framesDone: 0, framesTotal: 0, percent: 0, message: "Preparing…" });
    // Export priority: stop playback and stand the preview pipeline down.
    audioEngine.pause();
    setExportActive(true);
    try {
      const vis = visualizerById(project.visualizerId);
      const result = await runExport(
        {
          width: exp.width,
          height: exp.height,
          fps: exp.fps,
          quality: exp.quality,
          includeAudio: exp.includeAudio,
          outputPath,
          audioPath: exp.includeAudio ? project.audio?.metadata.sourcePath ?? null : null,
          analysisWavPath: project.audio?.cacheWavPath ?? null,
          logDir: paths?.logs ?? targetDir,
        },
        {
          visualizer: vis,
          visState: vis?.createState ? vis.createState() : {},
          settings: project.settings,
          artwork: project.composition.artwork,
          logo: project.composition.logo,
          text: project.composition.text,
          lyrics: project.lyrics.enabled && project.lyrics.lines.length > 0 ? project.lyrics : null,
          lyricRenderer: drawLyrics,
          media: getMedia(),
        },
        getMedia(),
        setProgress,
        () => cancelledRef.current,
      );
      setResultPath(result.outputPath);
      toast("success", `Export complete: ${fileNameOf(result.outputPath)}`);
    } catch (e) {
      if (e instanceof ExportCancelled) {
        toast("info", "Export cancelled - temporary output removed");
      } else {
        toast("error", `Export failed: ${String(e)}`);
      }
    } finally {
      setExportActive(false);
      setRunning(false);
    }
  };

  const cancel = () => {
    cancelledRef.current = true;
    setCancelled(true);
  };

  return (
    <div className="modal-backdrop" onClick={running ? undefined : props.onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ marginBottom: 4 }}>
          <h2 style={{ fontSize: 17 }}>Export video</h2>
          <div className="grow" />
          {!running ? (
            <button className="icon-btn" onClick={props.onClose} title="Close">
              ✕
            </button>
          ) : null}
        </div>
        <div className="muted" style={{ marginBottom: 14 }}>
          Renders your complete composition as a standalone music video using
          the same engine as the preview.
        </div>

        <div className="export-spec">
          <div className="export-spec-title">ChankArts Video Export</div>
          <div className="export-spec-grid">
            <span>Format</span><b>MP4 (fast-start)</b>
            <span>Video codec</span><b>H.264</b>
            <span>Audio codec</span><b>{exp.includeAudio ? "AAC stereo" : "None"}</b>
            <span>Resolution</span><b>{exp.width} × {exp.height}</b>
            <span>Frame rate</span><b>{exp.fps} FPS</b>
            <span>Quality</span><b>{exp.quality === "smaller" ? "Smaller File" : exp.quality === "standard" ? "Standard" : "High Quality"}</b>
            <span>Encoder</span>
            <b>
              {encoderReady === null ? "Checking…" : encoderReady ? "Bundled and ready" : "Unavailable"}
            </b>
            <span>Progress</span>
            <b>{progress ? `${progress.percent}%` : running ? "Starting…" : "Not started"}</b>
          </div>
        </div>

        <div className="export-grid">
          <div>
            <div className="field-label"><span>Aspect ratio</span></div>
            <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
              {(Object.keys(RESOLUTIONS) as Aspect[]).map((a) => (
                <button
                  key={a}
                  className={`chip${aspect === a ? " active" : ""}`}
                  disabled={running}
                  onClick={() => {
                    project.setAspect(a);
                    const [w, h] = RESOLUTIONS[a][0];
                    project.patchExportSettings({ width: w, height: h });
                  }}
                >
                  {ASPECT_LABEL[a]}
                </button>
              ))}
            </div>

            <div className="field-label"><span>Output resolution</span></div>
            <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
              {resolution.map(([w, h]) => (
                <button
                  key={`${w}x${h}`}
                  className={`chip${exp.width === w && exp.height === h ? " active" : ""}`}
                  disabled={running}
                  onClick={() => project.patchExportSettings({ width: w, height: h })}
                >
                  {w} × {h}
                </button>
              ))}
            </div>

            <div className="field-label"><span>Quality</span></div>
            <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
              {(["smaller", "standard", "high"] as const).map((q) => (
                <button
                  key={q}
                  className={`chip${exp.quality === q ? " active" : ""}`}
                  disabled={running}
                  onClick={() => project.patchExportSettings({ quality: q })}
                >
                  {q === "smaller" ? "Smaller File" : q === "standard" ? "Standard" : "High Quality"}
                </button>
              ))}
            </div>

            <div className="field-label"><span>Frame rate</span></div>
            <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
              {[24, 30, 60].map((fps) => (
                <button
                  key={fps}
                  className={`chip${exp.fps === fps ? " active" : ""}`}
                  disabled={running}
                  onClick={() => project.patchExportSettings({ fps })}
                >
                  {fps} FPS
                </button>
              ))}
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={exp.includeAudio}
                disabled={running}
                onChange={(e) => project.patchExportSettings({ includeAudio: e.target.checked })}
              />
              <span>Include original audio (AAC 192k+ stereo)</span>
            </label>
            <div className="hint">
              Logo overlay: {project.composition.logo.enabled && project.composition.logo.imagePath ? "included" : "not set"} ·
              Artwork composition: {project.composition.artwork.enabled ? project.composition.artwork.style : "off"}
            </div>
            {premiumLocked ? (
              <div className="hint" style={{ color: "var(--warning)", marginTop: 8 }}>
                🔒 The selected visualizer is part of the Premium collection.
                Preview works without a licence; exporting it requires one.{" "}
                <button
                  className="btn small primary"
                  style={{ marginLeft: 6 }}
                  onClick={() => usePremiumUI.getState().openDialog()}
                >
                  View Premium
                </button>
              </div>
            ) : null}
            <div className="hint" style={{ marginTop: 8 }}>
              Watermark:{" "}
              {project.settings.overlay.showWatermark && project.settings.overlay.watermarkText.trim()
                ? `“${project.settings.overlay.watermarkText}” at ${project.settings.overlay.watermarkPosition.replace("-", " ")}`
                : "off - nothing is drawn over your video"}
            </div>
          </div>

          <div>
            <div className="field-label"><span>Output file</span></div>
            <div className="row" style={{ marginBottom: 6 }}>
              <input
                type="text"
                value={exp.outputFileName || `${(project.name || "untitled")}-${exp.width}x${exp.height}.mp4`}
                disabled={running}
                onChange={(e) => project.patchExportSettings({ outputFileName: e.target.value })}
              />
              <button className="btn small" disabled={running} onClick={() => void pickOutput()}>
                Choose…
              </button>
            </div>
            <div className="hint" style={{ marginBottom: 12 }}>Destination: {targetDir || "(project folder)"}</div>

            <table className="settings-table">
              <tbody>
                <tr>
                  <td>Duration</td>
                  <td>{formatTime(duration)} of audio ({exp.fps} FPS, {Math.ceil((duration || 0) * exp.fps)} frames)</td>
                </tr>
                <tr>
                  <td>Estimated size</td>
                  <td>
                    ≈ {formatBytes(sizeEstimate)}{" "}
                    <span className="hint">(estimate only)</span>
                  </td>
                </tr>
                <tr>
                  <td>Free disk space</td>
                  <td style={diskWarning ? { color: "var(--danger)" } : undefined}>
                    {freeSpace > 0 ? formatBytes(freeSpace) : "unknown"}
                    {diskWarning ? " — not enough space!" : ""}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {progress ? (
          <div style={{ marginTop: 16 }}>
            <div className="row" style={{ marginBottom: 6 }}>
              <span className="muted">{progress.message}</span>
              <div className="grow" />
              <span className="muted">{progress.percent}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
            </div>
          </div>
        ) : null}

        <div className="row" style={{ marginTop: 18 }}>
          {!running && !resultPath ? (
            <>
              <button
                className="btn primary"
                onClick={() => void startExport()}
                disabled={diskWarning || !project.audio || liveRunning}
                title={
                  liveRunning
                    ? "Stop Live Performance Mode before exporting a video"
                    : !project.audio
                      ? "Import audio first"
                      : "Start rendering"
                }
              >
                Start Export
              </button>
              {liveRunning ? (
                <div className="hint" style={{ color: "var(--warning)" }}>
                  Live Performance Mode is running - stop it before exporting a
                  video (export stays disabled while live).
                </div>
              ) : null}
            </>
          ) : null}
          {running ? (
            <button className="btn danger" onClick={cancel} disabled={cancelled}>
              {cancelled ? "Cancelling…" : "Cancel Export"}
            </button>
          ) : null}
          {resultPath ? (
            <>
              <button
                className="btn primary"
                onClick={() => void revealInFinder(resultPath)}
              >
                Open Output Folder
              </button>
              <button className="btn ghost" onClick={props.onClose}>
                Close
              </button>
            </>
          ) : null}
          {!running && !resultPath ? (
            <button className="btn ghost" onClick={props.onClose}>
              Close
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
