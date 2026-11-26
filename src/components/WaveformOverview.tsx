// Waveform overview: peak display with playhead and scrubbing.

import React, { useEffect, useRef } from "react";
import { usePlayerStore } from "../state/player";
import { useProjectStore } from "../state/project";
import { formatTime } from "../utils/format";

export function WaveformOverview(): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(200, Math.round(rect.width * dpr));
      canvas.height = Math.max(40, Math.round(rect.height * dpr));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      const audio = useProjectStore.getState().audio;
      const { currentTime, duration } = usePlayerStore.getState();
      ctx.clearRect(0, 0, w, h);

      const mid = h / 2;
      const peaks = audio?.peaks ?? [];
      const n = Math.max(1, Math.floor(w / 2));

      // background grid
      ctx.fillStyle = "rgba(255,255,255,0.03)";
      for (let i = 0; i < n; i += 2) {
        ctx.fillRect(i * 2, mid - 1, 1, 2);
      }

      const progress = duration > 0 ? currentTime / duration : 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        let lo = -0.02;
        let hi = 0.02;
        if (peaks.length >= 2) {
          const idx = Math.min(peaks.length - 2, Math.floor(t * (peaks.length / 2)) * 2);
          lo = peaks[idx] ?? 0;
          hi = peaks[idx + 1] ?? 0;
        }
        const played = t <= progress;
        const amp = Math.max(1, (hi - lo) * h * 0.46);
        ctx.fillStyle = played ? "rgba(0,229,255,0.85)" : "rgba(122,92,255,0.5)";
        ctx.fillRect(i * 2, mid - amp, 1.2, amp * 2);
      }

      // playhead
      const px = progress * w;
      ctx.fillStyle = "#ff2d95";
      ctx.fillRect(px - 1, 0, 2.5, h);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    const seekAt = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const duration = usePlayerStore.getState().duration;
      if (duration > 0) usePlayerStore.getState().seek(t * duration);
    };

    const onDown = (e: PointerEvent) => {
      dragging.current = true;
      canvas.setPointerCapture(e.pointerId);
      seekAt(e);
    };
    const onMove = (e: PointerEvent) => {
      if (dragging.current) seekAt(e);
    };
    const onUp = (e: PointerEvent) => {
      dragging.current = false;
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
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <div ref={wrapRef} style={{ position: "relative", width: "100%" }}>
      <canvas ref={canvasRef} className="waveform-overview" title="Click or drag to seek" />
    </div>
  );
}

export function TimeDisplay(): React.ReactElement {
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  return (
    <div className="time-display">
      {formatTime(currentTime)} <span className="total">/ {formatTime(duration)}</span>
    </div>
  );
}
