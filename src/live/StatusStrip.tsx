// Compact live status strip shown instead of the song transport while
// Live Performance Mode is active.

import React, { useEffect, useState } from "react";
import { useLiveStore } from "./store";
import { liveEngine } from "./engine";

export function LiveStatusStrip(): React.ReactElement {
  const running = useLiveStore((s) => s.running);
  const captureInfo = useLiveStore((s) => s.captureInfo);
  const blackout = useLiveStore((s) => s.blackout);
  const freeze = useLiveStore((s) => s.freeze);
  const [, force] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => force((v) => v + 1), 300);
    return () => window.clearInterval(t);
  }, []);

  const payload = liveEngine.latestPayload();
  const signal = payload?.signalDetected && liveEngine.getLastErrorMs() < 750;

  return (
    <div className="live-status-strip">
      <span className={`badge ${running ? "accent" : ""}`}>{running ? "● LIVE" : "○ Standby"}</span>
      <span className="badge">
        {captureInfo ? captureInfo.device : "No input selected"}
      </span>
      <span className="badge">
        {captureInfo ? `${captureInfo.sampleRate / 1000} kHz · ${captureInfo.channels === 2 ? "Stereo" : "Mono"}` : "—"}
      </span>
      <span className={`badge ${signal ? "accent" : ""}`}>
        {signal ? "Signal ✓" : "No signal"}
      </span>
      {payload?.clip ? (
        <span className="badge" style={{ color: "var(--danger)" }}>⚠ Clipping</span>
      ) : null}
      {blackout ? <span className="badge">Blackout</span> : null}
      {freeze ? <span className="badge">Frozen</span> : null}
      <div className="grow" />
      <span className="muted">Live audio is never recorded or uploaded</span>
    </div>
  );
}
