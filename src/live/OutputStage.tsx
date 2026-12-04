// The projector output stage: a clean, chrome-less canvas that renders the
// live composition. No editor UI, no menus, no settings - stage output only.

import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type {
  ArtworkSettings,
  LogoSettings,
  RenderEnv,
  TextComposition,
  VisualizerSettings,
} from "../types";
import { renderComposition } from "../visualizers/engine/stage";
import { visualizerById } from "../visualizers/registry";
import { mergeSettings } from "../visualizers/engine/settings";
import { DEFAULT_ARTWORK, DEFAULT_LOGO } from "../artwork/defaults";
import { DEFAULT_TEXT_COMPOSITION } from "../typography/defaults";
import { drawLyrics } from "../lyrics/render";
import { liveEngine } from "./engine";
import { getMedia, setMediaImage } from "../media/images";
import { exitOutputFullscreen } from "./output";

interface CompositionSnapshot {
  visualizerId: string;
  settings: VisualizerSettings;
  artwork: ArtworkSettings;
  logo: LogoSettings;
  text: TextComposition;
  /** Embedded cover fallback for the artwork slot (output window has no store). */
  audioCoverPath?: string | null;
}

const snapshot: { current: CompositionSnapshot } = {
  current: {
    visualizerId: "classic-spectrum-bars",
    settings: mergeSettings({}),
    artwork: { ...DEFAULT_ARTWORK },
    logo: { ...DEFAULT_LOGO },
    text: JSON.parse(JSON.stringify(DEFAULT_TEXT_COMPOSITION)),
  },
};

const control = { blackout: false, freeze: false, reducedFlash: false };

export function LiveOutputStage(): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [cursorHidden, setCursorHidden] = useState(false);

  useEffect(() => {
    const offControl = listen<{
      type: string;
      value?: boolean;
      visualizerId?: string;
      settings?: VisualizerSettings;
      artwork?: ArtworkSettings;
      logo?: LogoSettings;
      text?: TextComposition;
      audioCoverPath?: string | null;
      reducedFlash?: boolean;
    }>("live-control", (event) => {
      const p = event.payload;
      if (p.type === "blackout") control.blackout = p.value === true;
      if (p.type === "freeze") control.freeze = p.value === true;
      if (p.type === "quality" || p.type === "safety") {
        if (typeof p.reducedFlash === "boolean") control.reducedFlash = p.reducedFlash;
      }
      if (p.type === "composition") {
        snapshot.current = {
          visualizerId: p.visualizerId ?? snapshot.current.visualizerId,
          settings: p.settings ?? snapshot.current.settings,
          artwork: p.artwork ?? snapshot.current.artwork,
          logo: p.logo ?? snapshot.current.logo,
          text: p.text ?? snapshot.current.text,
          audioCoverPath: p.audioCoverPath ?? snapshot.current.audioCoverPath ?? null,
        };
        // This window has its own module context - load the images it was
        // just told about (the editor's media slots do not exist here).
        const bg = p.settings?.background;
        void setMediaImage("background", bg && bg.type === "image" ? bg.imagePath : null);
        void setMediaImage("logo", p.logo?.imagePath ?? null);
        void setMediaImage("artwork", p.artwork?.imagePath ?? p.audioCoverPath ?? null);
      }
      if (p.type === "stopped") control.blackout = true;
      if (p.type === "started") control.blackout = false;
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void exitOutputFullscreen();
      } else if (e.key.toLowerCase() === "b") {
        control.blackout = !control.blackout;
      } else if (e.code === "Space") {
        e.preventDefault();
        control.freeze = !control.freeze;
      }
    };
    window.addEventListener("keydown", onKey);

    let hideTimer = window.setTimeout(() => setCursorHidden(true), 2500);
    const onMove = () => {
      setCursorHidden(false);
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => setCursorHidden(true), 2500);
    };
    window.addEventListener("mousemove", onMove);

    return () => {
      void offControl.then((f) => f());
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousemove", onMove);
      window.clearTimeout(hideTimer);
    };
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

    let frozenFrame = false;
    const stateRef: { id: string | null; state: unknown } = { id: null, state: undefined };
    const loop = () => {
      if (disposed) return;
      if (control.blackout) {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        frozenFrame = false;
      } else if (!control.freeze) {
        const snap = snapshot.current;
        const vis = visualizerById(snap.visualizerId);
        if (vis && stateRef.id !== vis.id) {
          stateRef.id = vis.id;
          stateRef.state = vis.createState ? vis.createState() : {};
        }
        const frame = liveEngine.captureFrame();
        const env: RenderEnv = {
          width: canvas.width,
          height: canvas.height,
          time: performance.now() / 1000,
          dt: 1 / 60,
          beat: control.reducedFlash ? frame.beat.pulse * 0.6 : frame.beat.pulse,
          quality: "high",
          media: getMedia(),
        };
        try { renderComposition(ctx, layerCtx, frame, {
          visualizer: vis,
          visState: stateRef.state,
          settings: snap.settings,
          artwork: snap.artwork,
          logo: snap.logo,
          text: snap.text,
          lyrics: null,
          lyricRenderer: drawLyrics,
          media: getMedia(),
        }, env); } catch { /* keep the stage alive */ }
        frozenFrame = true;
      }
      // freeze keeps the last rendered frame on screen
      void frozenFrame;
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
    <div
      ref={wrapRef}
      className="live-output-stage"
      style={{ cursor: cursorHidden ? "none" : "default" }}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}

/** Broadcast the current composition to the output window (control side). */
export function broadcastComposition(snapshotIn: CompositionSnapshot): void {
  snapshot.current = snapshotIn;
  void import("@tauri-apps/api/event").then(({ emit }) =>
    emit("live-control", { type: "composition", ...snapshotIn }),
  );
}
