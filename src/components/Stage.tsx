// Stage component: owns the canvas and the 60fps composition loop.
// The same renderComposition used by video export drives this preview.

import React, { useEffect, useRef } from "react";
import { audioEngine } from "../audio/engine";
import { drawLyrics } from "../lyrics/render";
import { getMedia, subscribeMedia } from "../media/images";
import { isExportActive, subscribeExportActive } from "../export/runtime";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import { renderComposition, renderThumbnail } from "../visualizers/engine/stage";
import { createFakeFrame } from "../visualizers/engine/fakeFrame";
import { visualizerById } from "../visualizers/registry";
import { getTextRects } from "../typography/render";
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
  textEditMode?: boolean;
  onTextDrag?: (kind: "title" | "artist", x: number, y: number) => void;
}): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const editRef = useRef({ mode: false, onDrag: props.onTextDrag });
  editRef.current = { mode: props.textEditMode === true, onDrag: props.onTextDrag };
  const dragKindRef = useRef<"title" | "artist" | null>(null);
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
    return subscribeExportActive(() => {
      loopRef.current.lastTs = 0;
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
      if (isExportActive()) {
        // Export priority: the preview stands down while rendering a video.
        loop.lastTs = ts;
        raf = requestAnimationFrame(frameLoop);
        return;
      }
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
        text: project.composition.text,
        lyrics: project.lyrics.enabled && project.lyrics.lines.length > 0 ? project.lyrics : null,
        lyricRenderer: drawLyrics,
        media: getMedia(),
      }, env);

      // safe-area guides while editing text (preview only - never exported)
      if (editRef.current.mode) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 8]);
        const mx = canvas.width * 0.055;
        const my = canvas.height * 0.055;
        ctx.strokeRect(mx, my, canvas.width - mx * 2, canvas.height - my * 2);
        ctx.setLineDash([]);
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2, 0);
        ctx.lineTo(canvas.width / 2, canvas.height);
        ctx.moveTo(0, canvas.height / 2);
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.stroke();
        ctx.restore();
      }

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

  // drag-to-position for title / artist text elements
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const toCanvasPos = (e: PointerEvent): { x: number; y: number } => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      };
    };

    const onDown = (e: PointerEvent) => {
      if (!editRef.current.mode) return;
      const pos = toCanvasPos(e);
      const rects = getTextRects();
      const hit = (r: { x: number; y: number; w: number; h: number } | null) =>
        r && pos.x >= r.x && pos.x <= r.x + r.w && pos.y >= r.y && pos.y <= r.y + r.h;
      if (hit(rects.title)) dragKindRef.current = "title";
      else if (hit(rects.artist)) dragKindRef.current = "artist";
      else dragKindRef.current = null;
      if (dragKindRef.current) canvas.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent) => {
      const kind = dragKindRef.current;
      if (!kind || !editRef.current.mode || !editRef.current.onDrag) return;
      const pos = toCanvasPos(e);
      editRef.current.onDrag(
        kind,
        pos.x / canvas.width - 0.5,
        pos.y / canvas.height - 0.5,
      );
    };

    const onUp = (e: PointerEvent) => {
      dragKindRef.current = null;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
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
            const el = wrapRef.current as (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }) | null;
            if (!el) return;
            const doc = document as Document & { webkitExitFullscreen?: () => void };
            const isFs = document.fullscreenElement ?? (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement;
            if (isFs) {
              if (document.exitFullscreen) void document.exitFullscreen().catch(() => undefined);
              else doc.webkitExitFullscreen?.();
            } else if (el.requestFullscreen) {
              void el.requestFullscreen().catch(() => undefined);
            } else {
              el.webkitRequestFullscreen?.();
            }
          }}
        >
          ⛶
        </button>
      </div>
    </div>
  );
}

/** Render a static preset thumbnail into a canvas element (used by browsers). */export function drawPresetThumbnail(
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
      text: { title: { ...useProjectStore.getState().composition.text.title, enabled: false }, artist: { ...useProjectStore.getState().composition.text.artist, enabled: false } },
      lyrics: null,
      lyricRenderer: null,
      media: getMedia(),
    },
    createFakeFrame(time),
    time,
  );
}
