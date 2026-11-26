// The interactive guided tour: spotlighted tooltips over the real studio UI.
// Elements opt in via data-tour="id" attributes. Skip/back/exit/replay.

import React, { useEffect, useState } from "react";

export interface TourStep {
  target: string;
  title: string;
  body: string;
  placement?: "top" | "bottom" | "left" | "right";
}

export const TOUR_STEPS: TourStep[] = [
  { target: "nav-home", title: "Home", body: "Your starting point - new projects, imports and recents live here.", placement: "bottom" },
  { target: "import-audio", title: "Import Audio", body: "Bring in an MP3, WAV, FLAC or other supported track to get started.", placement: "bottom" },
  { target: "media-library", title: "Media Library", body: "Everything you have imported, ready to use in compositions.", placement: "right" },
  { target: "preset-browser", title: "Visualizer Presets", body: "Browse 66 visualizers by family, search, and star your favourites.", placement: "right" },
  { target: "stage-preview", title: "Composition Preview", body: "This is your video - everything here appears in the export.", placement: "left" },
  { target: "aspect-selector", title: "Aspect Ratio", body: "Switch between 16:9, 9:16 and 1:1 - each keeps its own layout.", placement: "bottom" },
  { target: "inspector-artwork", title: "Artwork Controls", body: "Combine album artwork with the visualizer.", placement: "left" },
  { target: "inspector-typography", title: "Song Title & Artist", body: "Style and position your text - drag it directly on the preview.", placement: "left" },
  { target: "inspector-branding", title: "Branding", body: "Add your logo as an independent overlay layer.", placement: "left" },
  { target: "export-video", title: "Export Video", body: "Render the complete song as an MP4 music video.", placement: "left" },
  { target: "nav-lyrics", title: "Lyrics Studio", body: "Optional: build synchronized lyrics with the timeline editor.", placement: "bottom" },
  { target: "nav-projects", title: "My Projects", body: "Save, organise and reopen your work.", placement: "bottom" },
  { target: "nav-settings", title: "Settings", body: "Preferences, storage, licensing and this tour again.", placement: "bottom" },
];

export function GuidedTour(props: {
  steps?: TourStep[];
  onDone: (completed: boolean) => void;
}): React.ReactElement {
  const steps = props.steps ?? TOUR_STEPS;
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[Math.min(index, steps.length - 1)];

  useEffect(() => {
    const measure = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      setRect(el ? el.getBoundingClientRect() : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [step.target]);

  const placement = step.placement ?? "bottom";
  const tipStyle: React.CSSProperties = rect
    ? placement === "bottom"
      ? { left: Math.max(12, Math.min(window.innerWidth - 332, rect.left + rect.width / 2 - 160)), top: Math.min(window.innerHeight - 170, rect.bottom + 12) }
      : placement === "top"
        ? { left: Math.max(12, Math.min(window.innerWidth - 332, rect.left + rect.width / 2 - 160)), top: Math.max(12, rect.top - 150) }
        : placement === "right"
          ? { left: Math.min(window.innerWidth - 332, rect.right + 12), top: Math.max(12, Math.min(window.innerHeight - 170, rect.top)) }
          : { left: Math.max(12, rect.left - 332), top: Math.max(12, Math.min(window.innerHeight - 170, rect.top)) }
    : { left: window.innerWidth / 2 - 160, top: window.innerHeight / 2 - 80 };

  return (
    <div className="tour-overlay">
      {rect ? (
        <div
          className="tour-spotlight"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
          }}
        />
      ) : null}
      <div className="tour-tooltip" style={tipStyle}>
        <div className="tour-step-count">
          {index + 1} / {steps.length}
        </div>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn ghost small" onClick={() => props.onDone(false)}>
            Exit tour
          </button>
          <div className="grow" />
          <button
            className="btn ghost small"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            Back
          </button>
          {index < steps.length - 1 ? (
            <button className="btn primary small" onClick={() => setIndex((i) => i + 1)}>
              Continue
            </button>
          ) : (
            <button className="btn primary small" onClick={() => props.onDone(true)}>
              Finish
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
