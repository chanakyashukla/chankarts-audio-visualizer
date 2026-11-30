// Shared live rendering canvas - used by the Live Studio preview and the
// "Fullscreen on This Screen" mode. One render loop, one composition path.

import React, { useEffect, useRef } from "react";
import { renderComposition } from "../visualizers/engine/stage";
import { drawLyrics } from "../lyrics/render";
import { visualizerById } from "../visualizers/registry";
import { getMedia } from "../media/images";
import { liveEngine } from "./engine";
import { useLiveStore } from "./store";
import { useProjectStore } from "../state/project";

export function LiveCanvas(props: {
  style?: React.CSSProperties;
  quality?: "medium" | "high";
}): React.ReactElement {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // stateful visualizers (particles, rings, ...) need their own state
  const stateRef = useRef<{ id: string | null; state: unknown }>({ id: null, state: undefined });

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    const layer = document.createElement("canvas");
    const layerCtx = layer.getContext("2d");
    if (!ctx || !layerCtx) return;

    let raf = 0;
    let disposed = false;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.round(rect.width * dpr));
      const h = Math.max(240, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        layer.width = w;
        layer.height = h;
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();

    const loop = () => {
      if (disposed) return;
      const live = useLiveStore.getState();
      const project = useProjectStore.getState();
      if (live.blackout) {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else if (!live.freeze) {
        const media = getMedia();
        const frame = liveEngine.captureFrame();
        const vis = visualizerById(project.visualizerId);
        if (vis && stateRef.current.id !== vis.id) {
          stateRef.current = { id: vis.id, state: vis.createState ? vis.createState() : {} };
        }
        try {
          renderComposition(
            ctx,
            layerCtx,
            frame,
            {
              visualizer: vis,
              visState: stateRef.current.state,
              settings: project.settings,
              artwork: project.composition.artwork,
              logo: project.composition.logo,
              text: project.composition.text,
              lyrics: null,
              lyricRenderer: drawLyrics,
              media,
            },
            {
              width: canvas.width,
              height: canvas.height,
              time: performance.now() / 1000,
              dt: 1 / 60,
              beat: frame.beat.pulse,
              quality: props.quality ?? "high",
              media,
            },
          );
        } catch {
          // never let one renderer error kill the live loop
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={wrapRef} className="live-canvas-wrap" style={props.style}>
      <canvas ref={canvasRef} />
    </div>
  );
}
