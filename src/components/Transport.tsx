// Transport: play/pause, skip, volume, speed and the waveform overview.

import React from "react";
import { usePlayerStore } from "../state/player";
import { useProjectStore } from "../state/project";
import { TimeDisplay, WaveformOverview } from "./WaveformOverview";

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function Transport(): React.ReactElement {
  const playing = usePlayerStore((s) => s.playing);
  const volume = usePlayerStore((s) => s.volume);
  const rate = usePlayerStore((s) => s.rate);
  const loading = usePlayerStore((s) => s.loading);
  const error = usePlayerStore((s) => s.error);
  const audio = useProjectStore((s) => s.audio);
  const toggle = usePlayerStore((s) => s.toggle);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const setRate = usePlayerStore((s) => s.setRate);
  const currentTime = usePlayerStore((s) => s.currentTime);

  return (
    <div className="transport">
      <WaveformOverview />
      <div className="transport-row">
        <button
          className="btn ghost small"
          title="Back 10 seconds"
          onClick={() => seek(currentTime - 10)}
          disabled={!audio}
        >
          ⏮ 10s
        </button>
        <button
          className="play-btn"
          onClick={() => void toggle()}
          disabled={!audio || loading}
          title={playing ? "Pause (Space)" : "Play (Space)"}
        >
          {loading ? "…" : playing ? "❚❚" : "►"}
        </button>
        <button
          className="btn ghost small"
          title="Forward 10 seconds"
          onClick={() => seek(currentTime + 10)}
          disabled={!audio}
        >
          10s ⏭
        </button>
        <TimeDisplay />
        <div className="grow" />
        {error ? (
          <span style={{ color: "var(--danger)", fontSize: 11 }}>{error}</span>
        ) : null}
        <span className="muted">{audio ? audio.metadata.fileName : "No audio loaded"}</span>
        <div className="grow" />
        <span className="muted" title="Playback speed">
          Speed
        </span>
        <select
          style={{ width: 74 }}
          value={String(rate)}
          onChange={(e) => setRate(parseFloat(e.target.value))}
        >
          {RATES.map((r) => (
            <option key={r} value={r}>
              {r}x
            </option>
          ))}
        </select>
        <span className="muted" title="Volume">
          Vol
        </span>
        <input
          className="slider-compact"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          style={{ ["--fill" as string]: `${volume * 100}%` }}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
        />
      </div>
    </div>
  );
}
