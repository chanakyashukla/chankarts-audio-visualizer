// Timeline editor: ruler, draggable/resizable lyric blocks, zoom, scrub,
// snap and playback-follow.

import React, { useEffect, useRef } from "react";
import { usePlayerStore } from "../state/player";
import { useProjectStore } from "../state/project";
import { formatTime } from "../utils/format";

interface DragState {
  mode: "move" | "resize" | null;
  lineId: string | null;
  grabOffset: number;
}

export function Timeline(props: {
  selectedLineId: string | null;
  onSelectLine: (id: string | null) => void;
}): React.ReactElement {
  const lines = useProjectStore((s) => s.lyrics.lines);
  const timeline = useProjectStore((s) => s.timeline);
  const setTimeline = useProjectStore((s) => s.setTimeline);
  const setLineStartById = useProjectStore((s) => s.setLineStartById);
  const setLineEndById = useProjectStore((s) => s.setLineEndById);
  const duration = usePlayerStore((s) => s.duration);
  const seek = usePlayerStore((s) => s.seek);

  const scrollRef = useRef<HTMLDivElement>(null);
  const lanesRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<DragState>({ mode: null, lineId: null, grabOffset: 0 });

  const totalSeconds = Math.max(
    duration > 0 ? duration : 0,
    ...lines.map((l) => l.end ?? l.start + 4),
    60,
  ) + 20;
  const width = Math.max(600, totalSeconds * timeline.zoom);

  const snapTime = (t: number): number =>
    timeline.snap ? Math.round(t * 2) / 2 : Math.round(t * 100) / 100;

  /* ruler + playhead painting */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;

    const paint = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const h = 28;
      if (canvas.width !== width * dpr || canvas.height !== h * dpr) {
        canvas.width = width * dpr;
        canvas.height = h * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${h}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, h);
      ctx.fillStyle = "#0d1122";
      ctx.fillRect(0, 0, width, h);

      const zoom = timeline.zoom;
      const majorEvery = zoom > 140 ? 1 : zoom > 60 ? 5 : zoom > 25 ? 15 : 30;
      for (let s = 0; s <= totalSeconds; s += majorEvery) {
        const x = s * zoom;
        ctx.fillStyle = "#39415f";
        ctx.fillRect(x, 18, 1, 10);
        ctx.fillStyle = "#5d6784";
        ctx.font = "9px ui-monospace, monospace";
        ctx.fillText(formatTime(s), x + 3, 13);
      }
      // minor ticks
      const minorEvery = majorEvery / 5;
      if (minorEvery >= 0.2) {
        for (let s = 0; s <= totalSeconds; s += minorEvery) {
          ctx.fillStyle = "#242c4a";
          ctx.fillRect(s * zoom, 23, 1, 5);
        }
      }

      // playhead
      const time = usePlayerStore.getState().currentTime;
      const px = time * zoom;
      ctx.fillStyle = "#ff2d95";
      ctx.fillRect(px - 1, 0, 2, h);
      raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [width, timeline.zoom, totalSeconds]);

  /* follow playback */
  useEffect(() => {
    if (!timeline.followPlayback) return;
    const timer = window.setInterval(() => {
      const scroller = scrollRef.current;
      if (!scroller) return;
      const time = usePlayerStore.getState().currentTime;
      const x = time * timeline.zoom;
      if (x < scroller.scrollLeft + 40 || x > scroller.scrollLeft + scroller.clientWidth - 80) {
        scroller.scrollLeft = Math.max(0, x - scroller.clientWidth * 0.3);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [timeline.followPlayback, timeline.zoom]);

  const timeAtClientX = (clientX: number): number => {
    const lanes = lanesRef.current;
    if (!lanes) return 0;
    const rect = lanes.getBoundingClientRect();
    return Math.max(0, (clientX - rect.left) / timeline.zoom);
  };

  const onLanesPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".lyric-block")) return;
    props.onSelectLine(null);
    seek(snapTime(timeAtClientX(e.clientX)));
  };

  const onBlockPointerDown = (e: React.PointerEvent, lineId: string, mode: "move" | "resize") => {
    e.stopPropagation();
    const line = lines.find((l) => l.id === lineId);
    if (!line) return;
    props.onSelectLine(lineId);
    drag.current = {
      mode,
      lineId,
      grabOffset: timeAtClientX(e.clientX) - line.start,
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onBlockPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d.mode || !d.lineId) return;
    const t = timeAtClientX(e.clientX);
    if (d.mode === "move") {
      setLineStartById(d.lineId, snapTime(Math.max(0, t - d.grabOffset)));
    } else {
      setLineEndById(d.lineId, snapTime(t));
    }
  };

  const onBlockPointerUp = (e: React.PointerEvent) => {
    drag.current = { mode: null, lineId: null, grabOffset: 0 };
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="timeline-wrap">
      <div className="timeline-toolbar">
        <div className="panel-title">Lyric timeline</div>
        <button
          className="btn ghost small"
          onClick={() => setTimeline({ zoom: Math.max(12, timeline.zoom / 1.35) })}
          title="Zoom out"
        >
          −
        </button>
        <button
          className="btn ghost small"
          onClick={() => setTimeline({ zoom: Math.min(400, timeline.zoom * 1.35) })}
          title="Zoom in"
        >
          +
        </button>
        <label className="checkbox-row" style={{ padding: 0 }}>
          <input
            type="checkbox"
            checked={timeline.snap}
            onChange={(e) => setTimeline({ snap: e.target.checked })}
          />
          <span>Snap 0.5s</span>
        </label>
        <label className="checkbox-row" style={{ padding: 0 }}>
          <input
            type="checkbox"
            checked={timeline.followPlayback}
            onChange={(e) => setTimeline({ followPlayback: e.target.checked })}
          />
          <span>Follow playback</span>
        </label>
        <div className="grow" />
        <span className="hint">Drag blocks to move · drag right edge to resize · click ruler to seek</span>
      </div>
      <div className="timeline-scroll" ref={scrollRef}>
        <div style={{ position: "relative", width, height: "100%" }}>
          <canvas ref={canvasRef} className="timeline-canvas" />
          <div
            className="timeline-lanes"
            ref={lanesRef}
            style={{ width, paddingTop: 28 }}
            onPointerDown={onLanesPointerDown}
            onPointerMove={onBlockPointerMove}
            onPointerUp={onBlockPointerUp}
          >
            {lines.map((line) => {
              const left = line.start * timeline.zoom;
              const w = Math.max(24, ((line.end ?? line.start + 4) - line.start) * timeline.zoom);
              return (
                <div
                  key={line.id}
                  className={`lyric-block${props.selectedLineId === line.id ? " selected" : ""}`}
                  style={{ left, width: w }}
                  onPointerDown={(e) => onBlockPointerDown(e, line.id, "move")}
                  title={`${formatTime(line.start, true)} → ${formatTime(line.end ?? line.start + 4, true)}  ${line.text}`}
                >
                  {line.text || "(empty)"}
                  <div className="time-label">{formatTime(line.start, true)}</div>
                  <div
                    className="handle"
                    onPointerDown={(e) => onBlockPointerDown(e, line.id, "resize")}
                  />
                </div>
              );
            })}
            <Playhead width={width} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Playhead(props: { width: number }): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (ref.current) {
        const time = usePlayerStore.getState().currentTime;
        const zoom = useProjectStore.getState().timeline.zoom;
        ref.current.style.left = `${time * zoom}px`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="playhead" ref={ref} style={{ height: props.width > 0 ? undefined : 0 }} />;
}
