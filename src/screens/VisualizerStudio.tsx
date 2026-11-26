// Visualizer Studio: media + presets | live stage | customization panel.

import React from "react";
import { LeftPanel } from "../components/LeftPanel";
import { ControlPanel } from "../components/ControlPanel";
import { Stage } from "../components/Stage";
import { useProjectStore } from "../state/project";
import { visualizerById } from "../visualizers/registry";

export function VisualizerStudio(): React.ReactElement {
  const visualizerId = useProjectStore((s) => s.visualizerId);
  const audio = useProjectStore((s) => s.audio);
  const aspect = useProjectStore((s) => s.composition.aspect);
  const vis = visualizerById(visualizerId);

  return (
    <>
      <LeftPanel />
      <div className="center">
        <div className="stage-wrap">
          <Stage aspect={aspect} />
          <div className="stage-status">
            <span className="badge accent">{vis?.name ?? "No visualizer"}</span>
            {audio ? (
              <span className="badge">
                {audio.metadata.title ?? audio.metadata.fileName}
              </span>
            ) : (
              <span className="badge">Import audio to begin</span>
            )}
          </div>
        </div>
      </div>
      <div className="panel right">
        <div className="panel-body">
          <ControlPanel />
        </div>
      </div>
    </>
  );
}
