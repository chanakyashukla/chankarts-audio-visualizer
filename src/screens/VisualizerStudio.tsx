// Visualizer Studio workspace: large canvas, collapsible panels, aspect
// switching, zoom/fit, immersive mode and tabbed inspector.

import React, { useState } from "react";
import { LeftPanel } from "../components/LeftPanel";
import { ControlPanel } from "../components/ControlPanel";
import { ArtworkPanel } from "../components/ArtworkPanel";
import { LogoPanel } from "../components/LogoPanel";
import { TypographyPanel } from "../components/TypographyPanel";
import { ExportDialog } from "../components/ExportDialog";
import { Stage } from "../components/Stage";
import { useProjectStore } from "../state/project";
import { visualizerById, visualizerAspects, isPremiumVisualizer } from "../visualizers/registry";
import { hasEntitlement } from "../licensing/entitlements";
import type { Aspect } from "../types";

const ASPECT_OPTIONS: { value: Aspect; label: string }[] = [
  { value: "landscape", label: "16:9" },
  { value: "portrait", label: "9:16" },
  { value: "square", label: "1:1" },
];

export function VisualizerStudio(props: {
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  setLeftCollapsed: (v: boolean) => void;
  setRightCollapsed: (v: boolean) => void;
}): React.ReactElement {
  const visualizerId = useProjectStore((s) => s.visualizerId);
  const audio = useProjectStore((s) => s.audio);
  const aspect = useProjectStore((s) => s.composition.aspect);
  const setAspect = useProjectStore((s) => s.setAspect);
  const vis = visualizerById(visualizerId);
  const [tab, setTab] = useState<"visualizer" | "artwork" | "branding" | "typography">("visualizer");
  const [zoom, setZoom] = useState(1);
  const [showExport, setShowExport] = useState(false);
  const [textEditMode, setTextEditMode] = useState(false);
  const patchTextLayout = useProjectStore((s) => s.patchTextLayout);

  const aspectSupport = vis ? visualizerAspects(vis) : [];
  const aspectWarning = vis && !aspectSupport.includes(aspect);
  const premiumLocked = vis ? isPremiumVisualizer(vis) && !hasEntitlement("premiumVisualizers") : false;

  return (
    <>
      <div className={`panel${props.leftCollapsed ? " collapsed" : ""}`}>
        <LeftPanel />
      </div>
      <div className="center">
        <div className="stage-controls" data-tour="aspect-selector">
          <button
            className="btn small ghost"
            onClick={() => props.setLeftCollapsed(!props.leftCollapsed)}
            title="Toggle media / preset panel"
          >
            {props.leftCollapsed ? "▶ Panels" : "◀ Panels"}
          </button>
          <span className="panel-title">Composition</span>
          <div className="row" style={{ gap: 4 }}>
            {ASPECT_OPTIONS.map((o) => (
              <button
                key={o.value}
                className={`chip${aspect === o.value ? " active" : ""}`}
                onClick={() => setAspect(o.value)}
                title={
                  o.value === "landscape"
                    ? "16:9 - YouTube, desktop"
                    : o.value === "portrait"
                      ? "9:16 - Reels, Shorts"
                      : "1:1 - square posts"
                }
              >
                {o.label}
              </button>
            ))}
          </div>
          {aspectWarning ? (
            <span className="hint" style={{ color: "var(--warning)" }}>
              “{vis?.name}” is designed for {aspectSupport.map((a) => a).join(" / ")} - preview adapts, dedicated designs look best
            </span>
          ) : null}
          <div className="grow" />
          <button className="btn small ghost" onClick={() => setZoom(1)} title="Fit preview to window">
            Fit
          </button>
          <button
            className="btn small ghost"
            onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))}
            title="Zoom out"
          >
            −
          </button>
          <span className="muted">{Math.round(zoom * 100)}%</span>
          <button
            className="btn small ghost"
            onClick={() => setZoom((z) => Math.min(1.8, z + 0.15))}
            title="Zoom in"
          >
            +
          </button>
          <button
            className="btn small"
            onClick={() => props.setRightCollapsed(!props.rightCollapsed)}
            title="Hide/show the inspector for a bigger preview"
          >
            {props.rightCollapsed ? "Show inspector" : "Hide-controls"}
          </button>
          <button className="btn small primary" data-tour="export-video" onClick={() => setShowExport(true)}>
            ⬇ Export video
          </button>
        </div>
        <div className="stage-wrap" data-tour="stage-preview">
          <Stage
            aspect={aspect}
            zoom={zoom}
            textEditMode={textEditMode}
            onTextDrag={(kind, x, y) => patchTextLayout(kind, { x, y })}
          />
          <div className="stage-status">
            <span className="badge accent">{vis?.name ?? "No visualizer"}</span>
            {vis && isPremiumVisualizer(vis) ? (
              <span className="badge" style={{ color: "var(--warning)" }}>
                {premiumLocked ? "🔒 Premium (preview)" : "★ Premium"}
              </span>
            ) : null}
            {audio ? (
              <span className="badge">{audio.metadata.title ?? audio.metadata.fileName}</span>
            ) : (
              <span className="badge">Import audio to begin</span>
            )}
          </div>
        </div>
      </div>
      <div className={`panel right${props.rightCollapsed ? " collapsed" : ""}`}>
        <div className="panel-header">
          <div className="row" style={{ gap: 4 }}>
            {(["visualizer", "artwork", "branding", "typography"] as const).map((t) => (
              <button
                key={t}
                className={`chip${tab === t ? " active" : ""}`}
                onClick={() => setTab(t)}
                data-tour={`inspector-${t}`}
              >
                {t === "visualizer" ? "Visualizer" : t === "artwork" ? "Artwork" : t === "branding" ? "Branding" : "Text"}
              </button>
            ))}
          </div>
        </div>
        <div className="panel-body">
          {tab === "visualizer" ? (
            <ControlPanel />
          ) : tab === "artwork" ? (
            <ArtworkPanel />
          ) : tab === "branding" ? (
            <LogoPanel />
          ) : (
            <TypographyPanel textEditMode={textEditMode} setTextEditMode={setTextEditMode} />
          )}
        </div>
      </div>
      {showExport ? <ExportDialog onClose={() => setShowExport(false)} /> : null}
    </>
  );
}
