// "Fullscreen on This Screen" - turns the current display into the live
// performance screen: visuals only, minimal floating controls, keyboard
// shortcuts. No second window or external display required.

import React, { useEffect, useRef, useState } from "react";
import { LiveCanvas } from "./LiveCanvas";
import { handleLiveKey, isTypingTarget, shouldHideOverlay } from "./shortcuts";
import { useLiveStore } from "./store";

function requestNativeFullscreen(el: HTMLElement): void {
  const anyEl = el as HTMLElement & { webkitRequestFullscreen?: () => void };
  if (el.requestFullscreen) {
    void el.requestFullscreen().catch(() => undefined);
  } else {
    anyEl.webkitRequestFullscreen?.();
  }
}

function exitNativeFullscreen(): void {
  const doc = document as Document & { webkitExitFullscreen?: () => void };
  if (document.exitFullscreen) {
    void document.exitFullscreen().catch(() => undefined);
  } else {
    doc.webkitExitFullscreen?.();
  }
}

export function ThisScreenFullscreen(): React.ReactElement | null {
  const active = useLiveStore((s) => s.thisScreenFullscreen);
  const blackout = useLiveStore((s) => s.blackout);
  const freeze = useLiveStore((s) => s.freeze);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const lastMove = useRef(Date.now());

  // enter native fullscreen + wire shortcuts / overlay auto-hide
  useEffect(() => {
    if (!active) return;
    const wrap = wrapRef.current;
    if (wrap) requestNativeFullscreen(wrap);

    const onHideTimer = window.setInterval(() => {
      setControlsVisible(!shouldHideOverlay(lastMove.current, Date.now()));
    }, 400);

    const onMove = () => {
      lastMove.current = Date.now();
      setControlsVisible(true);
    };

    const onFullscreenChange = () => {
      const fsElement =
        document.fullscreenElement ??
        (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement;
      if (!fsElement) {
        // exited via Esc or system UI
        useLiveStore.getState().setThisScreenFullscreen(false);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      const live = useLiveStore.getState();
      const handled = handleLiveKey(e.key, e.code, isTypingTarget(e.target), {
        next: () =>
          window.dispatchEvent(new CustomEvent("chankarts:live-preset", { detail: 1 })),
        prev: () =>
          window.dispatchEvent(new CustomEvent("chankarts:live-preset", { detail: -1 })),
        blackout: () => live.toggleBlackout(),
        freeze: () => live.toggleFreeze(),
        exitFullscreen: () => {
          exitNativeFullscreen();
          live.setThisScreenFullscreen(false);
        },
      });
      if (handled) e.preventDefault();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    return () => {
      window.clearInterval(onHideTimer);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
      exitNativeFullscreen();
    };
  }, [active]);

  if (!active) return null;

  return (
    <div className="this-screen-fs" ref={wrapRef}>
      <LiveCanvas style={{ width: "100%", height: "100%" }} quality="high" />

      <div className={`fs-controls${controlsVisible ? "" : " hidden"}`}>
        <button
          className="fs-btn"
          title="Previous visualizer (P)"
          onClick={() => window.dispatchEvent(new CustomEvent("chankarts:live-preset", { detail: -1 }))}
        >
          ◀
        </button>
        <button
          className="fs-btn"
          title="Next visualizer (N)"
          onClick={() => window.dispatchEvent(new CustomEvent("chankarts:live-preset", { detail: 1 }))}
        >
          ▶
        </button>
        <button
          className={`fs-btn${blackout ? " active" : ""}`}
          title="Blackout (B)"
          onClick={() => useLiveStore.getState().toggleBlackout()}
        >
          {blackout ? "Resume" : "Blackout"}
        </button>
        <button
          className={`fs-btn${freeze ? " active" : ""}`}
          title="Freeze / resume (Space)"
          onClick={() => useLiveStore.getState().toggleFreeze()}
        >
          {freeze ? "Resume" : "Freeze"}
        </button>
        <button
          className="fs-btn"
          title="Exit fullscreen (Esc)"
          onClick={() => {
            exitNativeFullscreen();
            useLiveStore.getState().setThisScreenFullscreen(false);
          }}
        >
          Exit
        </button>
      </div>
    </div>
  );
}
