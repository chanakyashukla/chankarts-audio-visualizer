// Lyrics Studio: live preview + timeline + lyric editor.

import React, { useState } from "react";
import { LeftPanel } from "../components/LeftPanel";
import { LyricsEditor } from "../components/LyricsEditor";
import { Timeline } from "../components/Timeline";
import { Stage } from "../components/Stage";
import { usePlayerStore } from "../state/player";
import { useProjectStore } from "../state/project";

export function LyricsStudio(props: {
  selectedLineId: string | null;
  onSelectLine: (id: string | null) => void;
  tapSync: () => void;
  rightCollapsed?: boolean;
}): React.ReactElement {
  const aspect = useProjectStore((s) => s.composition.aspect);
  return (
    <>
      <LeftPanel />
      <div className="center">
        <div className="lyrics-layout">
          <div className="stage-wrap" style={{ padding: 12 }}>
            <Stage aspect={aspect} />
          </div>
          <Timeline
            selectedLineId={props.selectedLineId}
            onSelectLine={props.onSelectLine}
          />
        </div>
      </div>
      <div className={`panel right lyrics-panel${props.rightCollapsed ? " collapsed" : ""}`}>
        <LyricsEditor
          selectedLineId={props.selectedLineId}
          onSelectLine={props.onSelectLine}
          tapSync={props.tapSync}
        />
      </div>
    </>
  );
}

export function useSelectedLineState(): {
  selectedLineId: string | null;
  setSelectedLineId: (id: string | null) => void;
} {
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  return { selectedLineId, setSelectedLineId };
}

export function tapSyncAtPlayhead(
  selectedLineId: string | null,
  onSelectLine: (id: string | null) => void,
): void {
  const project = useProjectStore.getState();
  const time = usePlayerStore.getState().currentTime;
  const lines = project.lyrics.lines;
  if (lines.length === 0) return;

  let index = selectedLineId ? lines.findIndex((l) => l.id === selectedLineId) : -1;
  if (index < 0) {
    // first line that hasn't started yet
    index = lines.findIndex((l) => l.start > time - 0.35);
    if (index < 0) index = lines.length - 1;
  }
  const line = lines[index];
  project.setLineStartById(line.id, time);
  if (index > 0) {
    project.setLineEndById(lines[index - 1].id, time);
  }
  const next = lines[index + 1];
  onSelectLine(next ? next.id : null);
}
