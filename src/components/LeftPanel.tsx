// Left panel: media library (imported audio) + preset browser.

import React, { useState } from "react";
import { useProjectStore } from "../state/project";
import { useAppStore } from "../state/app";
import { pickAudioFiles, revealInFinder } from "../projects/api";
import { PresetBrowser } from "./PresetBrowser";
import { formatTime } from "../utils/format";
import { allVisualizers } from "../visualizers/registry";
import type { VisualizerCategory } from "../types";

export function LeftPanel(): React.ReactElement {
  const library = useProjectStore((s) => s.library);
  const audio = useProjectStore((s) => s.audio);
  const addAudioFiles = useProjectStore((s) => s.addAudioFiles);
  const selectTrack = useProjectStore((s) => s.selectTrack);
  const removeTrack = useProjectStore((s) => s.removeTrack);
  const toast = useAppStore((s) => s.toast);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<VisualizerCategory | "all">("all");

  const onImport = async () => {
    const paths = await pickAudioFiles();
    if (paths.length > 0) await addAudioFiles(paths);
  };

  return (
    <div className="panel">
      <div className="panel-header" data-tour="media-library">
        <div className="panel-title">Media library</div>
        <button className="btn small primary" data-tour="import-audio" onClick={() => void onImport()}>
          + Import
        </button>
      </div>
      <div style={{ padding: "0 14px 10px" }}>
        <div
          className="drop-hint"
          onDragOver={(e) => {
            e.preventDefault();
            e.currentTarget.classList.add("active");
          }}
          onDragLeave={(e) => e.currentTarget.classList.remove("active")}
          onDrop={(e) => {
            e.preventDefault();
            e.currentTarget.classList.remove("active");
            const paths = Array.from(e.dataTransfer.files)
              .map((f) => (f as unknown as { path?: string }).path)
              .filter((p): p is string => Boolean(p));
            if (paths.length > 0) void addAudioFiles(paths);
            else toast("warning", "Drop audio files from Finder / Explorer");
          }}
        >
          Drop audio files here
          <div className="hint" style={{ marginTop: 4 }}>
            MP3 · WAV · FLAC · M4A · AAC · OGG · AIFF · OPUS
          </div>
        </div>
      </div>
      <div style={{ padding: "0 14px 8px", maxHeight: 172, overflowY: "auto" }} className="scroll-thin">
        {library.length === 0 ? (
          <div className="empty-state" style={{ padding: "18px 12px" }}>
            <div className="icon" style={{ fontSize: 22 }}>🎵</div>
            <h3>No audio imported yet</h3>
            <p>
              Import an MP3, WAV or another supported audio format to get
              started.
            </p>
            <button className="btn small primary" onClick={() => void onImport()}>
              Import Audio
            </button>
          </div>
        ) : (
          library.map((item) => (
            <div
              key={item.metadata.sourcePath}
              className="list-row"
              style={{
                cursor: "pointer",
                borderColor: audio === item ? "var(--accent)" : undefined,
              }}
              onClick={() => void selectTrack(item)}
            >
              <div className="grow">
                <div className="name">{item.metadata.title ?? item.metadata.fileName}</div>
                <div className="sub">
                  {item.metadata.artist ?? "Unknown artist"} · {formatTime(item.metadata.durationSeconds)}
                  {item.nativeFallback ? " · native decode" : ""}
                </div>
              </div>
              <button
                className="icon-btn"
                title="Show in Finder / Explorer"
                onClick={(e) => {
                  e.stopPropagation();
                  void revealInFinder(item.metadata.sourcePath);
                }}
              >
                ⌂
              </button>
              <button
                className="icon-btn"
                title="Remove from library (file is not deleted)"
                onClick={(e) => {
                  e.stopPropagation();
                  removeTrack(item);
                }}
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
      <div className="panel-header" style={{ borderTop: "1px solid var(--border-soft)" }}>
        <div className="panel-title">Visualizer presets</div>
        <span className="muted">{allVisualizers().length} styles</span>
      </div>
      <div className="panel-body" data-tour="preset-browser">
        <PresetBrowser query={query} setQuery={setQuery} category={category} setCategory={setCategory} />
      </div>
    </div>
  );
}
