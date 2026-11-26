// Stage component: owns the canvas and the 60fps composition loop.
// The same renderComposition used by video export drives this preview.

import React, { useEffect, useRef } from "react";
import { audioEngine } from "../audio/engine";
import { drawLyrics } from "../lyrics/render";
import { getMedia, subscribeMedia } from "../media/images";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import { renderComposition, renderThumbnail } from "../visualizers/engine/stage";
import { createFakeFrame } from "../visualizers/engine/fakeFrame";
import { visualizerById } from "../visualizers/registry";
import type { Aspect, RenderEnv, VisualizerSettings } from "../types";

interface LoopState {
  visId: string | null;
  visState: unknown;
  animTime: number;
  lastTs: number;
  quality: "high" | "medium" | "low";
  slowFrames: number;
  mediaVersion: number;
}

export const ASPECT_RATIO: Record<Aspect, number> = {
  landscape: 16 / 9,
  portrait: 9 / 16,
  square: 1,
};

export function Stage(props: {
  aspect: Aspect;
  zoom?: number;
  style?: React.CSSProperties;
}): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const loopRef = useRef<LoopState>({
    visId: null,
    visState: undefined,
    animTime: 0,
    lastTs: 0,
    quality: "high",
    slowFrames: 0,
    mediaVersion: 0,
  });

  useEffect(() => {
    subscribeMedia(() => {
      loopRef.current.mediaVersion += 1;
    });
  }, []);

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
      const appScale = useAppStore.getState().appSettings.renderScale;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const qualityScale = loopRef.current.quality === "low" ? 0.75 : 1;
      const w = Math.max(240, Math.round(rect.width * dpr * appScale * qualityScale));
      const h = Math.max(240, Math.round(rect.height * dpr * appScale * qualityScale));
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

    const frameLoop = (ts: number) => {
      if (disposed) return;
      const loop = loopRef.current;
      const dt = loop.lastTs === 0 ? 1 / 60 : Math.min(0.1, (ts - loop.lastTs) / 1000);
      loop.lastTs = ts;
      loop.animTime += dt;

      const project = useProjectStore.getState();
      const app = useAppStore.getState();
      const analysis = audioEngine.captureFrame();

      // visualizer state lifecycle
      const vis = visualizerById(project.visualizerId);
      if (vis && loop.visId !== vis.id) {
        loop.visId = vis.id;
        loop.visState = vis.createState ? vis.createState() : {};
      }

      const env: RenderEnv = {
        width: canvas.width,
        height: canvas.height,
        time: loop.animTime,
        dt,
        beat: analysis.beat.pulse,
        quality: loop.quality,
        media: getMedia(),
      };

      const settings: VisualizerSettings = project.settings;
      renderComposition(ctx, layerCtx, analysis, {
        visualizer: vis,
        visState: loop.visState,
        settings,
        artwork: project.composition.artwork,
        logo: project.composition.logo,
        lyrics: project.lyrics.enabled && project.lyrics.lines.length > 0 ? project.lyrics : null,
        lyricRenderer: drawLyrics,
        media: getMedia(),
      }, env);

      // auto quality: degrade after sustained slow frames
      if (app.appSettings.autoQuality) {
        const frameMs = dt * 1000;
        if (frameMs > 30) loop.slowFrames += 1;
        else loop.slowFrames = Math.max(0, loop.slowFrames - 1);
        if (loop.slowFrames > 90 && loop.quality === "high") {
          loop.quality = "medium";
          resize();
        } else if (loop.slowFrames > 180 && loop.quality === "medium") {
          loop.quality = "low";
          resize();
        }
      }

      raf = requestAnimationFrame(frameLoop);
    };

    raf = requestAnimationFrame(frameLoop);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  const ratio = ASPECT_RATIO[props.aspect];
  const zoom = props.zoom ?? 1;

  return (
    <div className="stage-frame" ref={wrapRef} style={{
      aspectRatio: String(ratio),
      width: ratio >= 1 ? "100%" : "auto",
      height: ratio >= 1 ? "auto" : "100%",
      maxWidth: "100%",
      maxHeight: "100%",
      transform: zoom !== 1 ? `scale(${zoom})` : undefined,
      ...props.style,
    }}>
      <canvas ref={canvasRef} />
      <div className="stage-toolbar">
        <button
          className="btn small ghost"
          title="Toggle fullscreen preview"
          onClick={() => {
            const el = wrapRef.current;
            if (!el) return;
            if (document.fullscreenElement) void document.exitFullscreen();
            else void el.requestFullscreen().catch(() => undefined);
          }}
        >
          ⛶
        </button>
      </div>
    </div>
  );
}

/** Render a static preset thumbnail into a canvas element (used by browsers). */
export function drawPresetThumbnail(
  canvas: HTMLCanvasElement,
  visualizerId: string,
  settings: VisualizerSettings,
  time = 2.5,
): void {
  const vis = visualizerById(visualizerId);
  if (!vis) return;
  renderThumbnail(
    canvas,
    {
      visualizer: vis,
      visState: vis.createState ? vis.createState() : {},
      settings,
      artwork: { ...useProjectStore.getState().composition.artwork, enabled: false },
      logo: { ...useProjectStore.getState().composition.logo, enabled: false },
      lyrics: null,
      lyricRenderer: null,
      media: getMedia(),
    },
    createFakeFrame(time),
    time,
  );
}
