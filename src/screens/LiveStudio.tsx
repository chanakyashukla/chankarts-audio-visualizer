// Live Studio: the operator's control surface for real-time performance.

import React, { useEffect, useRef, useState } from "react";
import { useProjectStore } from "../state/project";
import { useAppStore } from "../state/app";
import { usePremiumUI } from "../licensing/premium-ui";
import { hasEntitlement } from "../licensing/entitlements";
import { liveEngine } from "../live/engine";
import { useLiveStore, type LiveScene } from "../live/store";
import { closeLiveOutput, listDisplays, openLiveOutput, type DisplayInfo } from "../live/output";
import { broadcastComposition } from "../live/OutputStage";
import { LiveCanvas } from "../live/LiveCanvas";
import { ThisScreenFullscreen } from "../live/ThisScreenFullscreen";
import { labelDisplay, hasExternalDisplay } from "../live/output";
import { visualizerById, browseVisualizers, CATEGORIES } from "../visualizers/registry";
import { isPremiumVisualizer } from "../visualizers/registry";
import type { VisualizerCategory } from "../types";
import { Slider, CheckRow, SelectField, Section } from "../design-system/controls";

/* ------------------------------- meters ------------------------------- */

function LevelMeter(): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const payload = liveEngine.latestPayload();
      const el = ref.current;
      if (el) {
        const rms = payload ? Math.min(1, payload.rms * 3.2) : 0;
        const peak = payload ? Math.min(1, payload.peak * 3.2) : 0;
        el.style.setProperty("--level", `${rms * 100}%`);
        el.style.setProperty("--peak", `${peak * 100}%`);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="live-meter" ref={ref}>
      <div className="live-meter-fill" />
      <div className="live-meter-peak" />
    </div>
  );
}

function SignalStatus(): React.ReactElement {
  const [, force] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => force((v) => v + 1), 250);
    return () => window.clearInterval(t);
  }, []);
  const payload = liveEngine.latestPayload();
  const stale = liveEngine.getLastErrorMs() > 750;
  const clip = payload?.clip ?? false;
  const signal = payload?.signalDetected && !stale;
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      <span className={`badge ${signal ? "accent" : ""}`}>
        {signal ? "● Signal detected" : "○ No signal"}
      </span>
      {clip ? <span className="badge" style={{ color: "var(--danger)" }}>⚠ Clipping</span> : null}
      <span className="badge">{payload ? `${Math.round(payload.beat.bpm)} BPM` : "—"}</span>
      <span className="badge">{payload ? `Noise floor ${(payload.noiseFloor * 100).toFixed(1)}%` : ""}</span>
    </div>
  );
}

/* ------------------------------ wizard -------------------------------- */

function SetupWizard(props: { onDone: () => void }): React.ReactElement {
  const live = useLiveStore();
  const [step, setStep] = useState(0);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  useEffect(() => {
    void listDisplays().then(setDisplays, () => setDisplays([]));
  }, []);

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="row" style={{ marginBottom: 8 }}>
          <h2 style={{ fontSize: 17 }}>Live Performance Setup</h2>
          <div className="grow" />
          <button className="btn ghost small" onClick={props.onDone}>
            Skip
          </button>
        </div>
        <div className="muted" style={{ marginBottom: 14 }}>
          Step {step + 1} of 5
        </div>

        {step === 0 ? (
          <div>
            <h3>Select input</h3>
            <p className="muted">Choose your microphone or USB audio interface.</p>
            <SelectField
              label="Input device"
              value={live.selectedDevice ?? ""}
              options={[
                { value: "", label: "System default input" },
                ...live.devices.map((d) => ({ value: d.name, label: d.name })),
              ]}
              onChange={(v) => live.setSelectedDevice(v || null)}
            />
            <button className="btn small ghost" onClick={() => void live.refreshDevices()}>
              Refresh devices
            </button>
          </div>
        ) : null}

        {step === 1 ? (
          <div>
            <h3>Test signal</h3>
            <p className="muted">Play or perform - watch the meter and adjust sensitivity.</p>
            <LevelMeter />
            <SignalStatus />
            <Slider label="Sensitivity" value={live.dsp.sensitivity} min={0.1} max={3} step={0.01} onChange={(v) => live.patchDsp({ sensitivity: v })} />
            <Slider label="Input gain" value={live.dsp.gain} min={0.1} max={3} step={0.01} onChange={(v) => live.patchDsp({ gain: v })} />
          </div>
        ) : null}

        {step === 2 ? (
          <div>
            <h3>Choose display</h3>
            <p className="muted">
              {displays.length > 1
                ? "Pick the screen that will show the visuals."
                : "Only one display detected - connect a projector or second screen and refresh."}
            </p>
            <SelectField
              label="Output display"
              value={String(live.outputMonitorIndex)}
              options={displays.map((d) => ({
                value: String(d.index),
                label: `${d.name} — ${d.width}×${d.height}`,
              }))}
              onChange={(v) => live.setOutputMonitor(parseInt(v, 10))}
            />
          </div>
        ) : null}

        {step === 3 ? (
          <div>
            <h3>Choose visualizer</h3>
            <p className="muted">Pick a look for this performance - you can switch any time.</p>
            <SelectField
              label="Visualizer"
              value={useProjectStore.getState().visualizerId}
              options={browseVisualizers({}).slice(0, 66).map((v) => ({
                value: v.id,
                label: `${v.name}${isPremiumVisualizer(v) ? " ★" : ""}`,
              }))}
              onChange={(v) => useProjectStore.getState().setVisualizerId(v)}
            />
            <LiveCanvas style={{ width: "100%", aspectRatio: "16/9" }} quality="medium" />
          </div>
        ) : null}

        {step === 4 ? (
          <div>
            <h3>Go live</h3>
            <p className="muted">
              Start audio capture and open the projector output. You keep this
              control panel; the projector shows visuals only.
            </p>
            <div className="row">
              <button
                className="btn primary"
                onClick={() => {
                  void live.start();
                  void openLiveOutput(live.outputMonitorIndex);
                  live.setOpenOutput(true);
                }}
              >
                Start & open output
              </button>
            </div>
          </div>
        ) : null}

        <div className="row" style={{ marginTop: 18 }}>
          <button className="btn ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            Back
          </button>
          <div className="grow" />
          {step < 4 ? (
            <button className="btn primary" onClick={() => setStep((s) => s + 1)}>
              Continue
            </button>
          ) : (
            <button
              className="btn primary"
              onClick={() => {
                live.setWizardDone();
                props.onDone();
              }}
            >
              Enter Live Studio
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- live studio ----------------------------- */

export function LiveStudio(): React.ReactElement {
  const live = useLiveStore();
  const project = useProjectStore();
  const toast = useAppStore((s) => s.toast);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [sceneName, setSceneName] = useState("");
  const [pickerCat, setPickerCat] = useState<VisualizerCategory | "all">("all");
  const liveRef = useRef(live);
  liveRef.current = live;

  useEffect(() => {
    void live.refreshDevices();
    void live.loadScenes();
    void listDisplays().then(setDisplays, () => setDisplays([]));
    if (!live.wizardDone) setWizardOpen(true);
    // broadcast composition whenever it changes while live
    const unsub = useProjectStore.subscribe((p) => {
      if (useLiveStore.getState().running) {
        broadcastComposition({
          visualizerId: p.visualizerId,
          settings: p.settings,
          artwork: p.composition.artwork,
          logo: p.composition.logo,
          text: p.composition.text,
          audioCoverPath: p.audio?.coverPath ?? null,
        });
      }
    });
    const onPreset = (e: Event) => {
      const dir = (e as CustomEvent<number>).detail ?? 1;
      const all = browseVisualizers({});
      const cur = useProjectStore.getState();
      const idx = all.findIndex((v) => v.id === cur.visualizerId);
      const next = all[(idx + dir + all.length) % all.length];
      cur.setVisualizerId(next.id);
    };
    window.addEventListener("chankarts:live-preset", onPreset);
    return () => {
      unsub();
      window.removeEventListener("chankarts:live-preset", onPreset);
    };
  }, []);

  const nextPreset = (dir: 1 | -1) => {
    const all = browseVisualizers({});
    const idx = all.findIndex((v) => v.id === project.visualizerId);
    const next = all[(idx + dir + all.length) % all.length];
    project.setVisualizerId(next.id);
  };

  const randomPreset = () => {
    const all = browseVisualizers({});
    const pick = all[Math.floor(Math.random() * all.length)];
    project.setVisualizerId(pick.id);
  };

  const startLive = async () => {
    const device = await live.start();
    if (device) {
      broadcastComposition({
        visualizerId: project.visualizerId,
        settings: project.settings,
        artwork: project.composition.artwork,
        logo: project.composition.logo,
        text: project.composition.text,
        audioCoverPath: project.audio?.coverPath ?? null,
      });
      toast("success", `Live input started (${device})`);
    } else {
      toast("error", `Could not start live input: ${live.inputError ?? "unknown error"}`);
    }
  };

  const toggleOutput = async () => {
    if (live.outputOpen) {
      await closeLiveOutput();
      live.setOpenOutput(false);
    } else {
      await openLiveOutput(live.outputMonitorIndex);
      live.setOpenOutput(true);
      // The output window is a fresh context - hand it the current
      // composition (and its images) as soon as it opens.
      broadcastComposition({
        visualizerId: project.visualizerId,
        settings: project.settings,
        artwork: project.composition.artwork,
        logo: project.composition.logo,
        text: project.composition.text,
        audioCoverPath: project.audio?.coverPath ?? null,
      });
    }
  };

  const vis = visualizerById(project.visualizerId);

  return (
    <div className="screen live-screen">
      {wizardOpen ? <SetupWizard onDone={() => setWizardOpen(false)} /> : null}
      <ThisScreenFullscreen />

      <div className="row" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 20 }}>Live Performance</h2>
          <div className="muted">
            Turn your live music into real-time visuals - no song file, no export.
          </div>
        </div>
        <div className="grow" />
        {live.running ? (
          <span className="badge accent">● LIVE</span>
        ) : (
          <span className="badge">Standby</span>
        )}
        <button className="btn ghost small" onClick={() => setWizardOpen(true)}>
          Setup wizard
        </button>
      </div>

      <div className="live-grid">
        <div className="card">
          <h3>Input</h3>
          <SelectField
            label="Input device"
            value={live.selectedDevice ?? ""}
            options={[
              { value: "", label: "System default input" },
              ...live.devices.map((d) => ({
                value: d.name,
                label: `${d.name}${d.isDefault ? " (default)" : ""}`,
              })),
            ]}
            onChange={(v) => live.setSelectedDevice(v || null)}
          />
          <div className="row wrap">
            <button className="btn small ghost" onClick={() => void live.refreshDevices()}>
              Refresh devices
            </button>
            <div className="row" style={{ gap: 4 }}>
              <button
                className={`chip${live.channels === 1 ? " active" : ""}`}
                onClick={() => live.setChannels(1)}
              >
                Mono
              </button>
              <button
                className={`chip${live.channels === 2 ? " active" : ""}`}
                onClick={() => live.setChannels(2)}
              >
                Stereo
              </button>
            </div>
          </div>
          <LevelMeter />
          <SignalStatus />
          {live.inputError ? (
            <div className="premium-msg warn" style={{ marginTop: 8 }}>
              ⚠ {live.inputError} - select another input; the app will not
              switch devices silently.
            </div>
          ) : null}
          <Slider label="Sensitivity" value={live.dsp.sensitivity} min={0.1} max={3} step={0.01} onChange={(v) => live.patchDsp({ sensitivity: v })} />
          <Slider label="Input gain" value={live.dsp.gain} min={0.1} max={3} step={0.01} onChange={(v) => live.patchDsp({ gain: v })} />
          <Slider label="Noise gate" value={live.dsp.noiseGate} min={0} max={1} step={0.01} onChange={(v) => live.patchDsp({ noiseGate: v })} />
          <Slider label="Noise threshold" value={live.dsp.noiseThreshold} min={0} max={0.1} step={0.001} onChange={(v) => live.patchDsp({ noiseThreshold: v })} />
          <button
            className="btn small ghost wide"
            onClick={() => {
              const payload = liveEngine.latestPayload();
              if (payload) {
                live.patchDsp({ noiseThreshold: Math.max(0.004, payload.noiseFloor * 1.6) });
                toast("success", "Calibrated to the current room noise floor");
              } else {
                toast("warning", "Start live input first, then calibrate");
              }
            }}
          >
            Calibrate noise floor
          </button>
        </div>

        <div className="card">
          <h3>Visualizer</h3>
          <div className="row">
            <button className="btn small ghost" onClick={() => nextPreset(-1)} title="Previous preset (P)">
              ◀ Prev
            </button>
            <button className="btn small ghost" onClick={() => nextPreset(1)} title="Next preset (N)">
              Next ▶
            </button>
            <button className="btn small ghost" onClick={randomPreset}>
              🎲 Random
            </button>
            <button
              className={`btn small ${live.pinnedIds.includes(project.visualizerId) ? "primary" : "ghost"}`}
              onClick={() => live.togglePin(project.visualizerId)}
              title="Pin this visualizer for one-tap access during the show"
            >
              {live.pinnedIds.includes(project.visualizerId) ? "★ Pinned" : "☆ Pin"}
            </button>
          </div>

          {live.pinnedIds.length > 0 ? (
            <div className="row wrap" style={{ margin: "8px 0", gap: 6 }}>
              {live.pinnedIds.map((id) => {
                const v = visualizerById(id);
                return v ? (
                  <span key={id} className={`chip${project.visualizerId === id ? " active" : ""}`}>
                    <span
                      style={{ cursor: "pointer" }}
                      onClick={() => project.setVisualizerId(id)}
                      title="Switch to this pinned visualizer"
                    >
                      {v.name}
                    </span>
                    <span
                      style={{ cursor: "pointer", opacity: 0.7 }}
                      onClick={() => live.togglePin(id)}
                      title="Unpin"
                    >
                      ✕
                    </span>
                  </span>
                ) : null;
              })}
            </div>
          ) : null}

          <details className="live-picker" open={false}>
            <summary>Choose from all visualizers</summary>
            <div className="row wrap" style={{ margin: "8px 0", gap: 6 }}>
              {(["all", ...CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  className={`chip${pickerCat === cat ? " active" : ""}`}
                  onClick={() => setPickerCat(cat as VisualizerCategory | "all")}
                >
                  {cat === "all" ? "All" : cat.split(" ")[0]}
                </button>
              ))}
            </div>
            <div className="live-picker-list">
              {browseVisualizers({
                category: pickerCat === "all" ? undefined : pickerCat,
              }).map((v) => (
                <button
                  key={v.id}
                  className={`chip${project.visualizerId === v.id ? " active" : ""}`}
                  onClick={() => project.setVisualizerId(v.id)}
                  title={v.description}
                >
                  {v.name}
                  {isPremiumVisualizer(v) ? " 🔒" : ""}
                </button>
              ))}
            </div>
          </details>
          <div style={{ margin: "10px 0" }}>
            <b>{vis?.name ?? "—"}</b>
            <div className="muted">{vis?.category}</div>
            {vis && isPremiumVisualizer(vis) && !hasEntitlement("premiumVisualizers") ? (
              <div className="hint" style={{ color: "var(--warning)" }}>
                🔒 Premium preset - live output requires a licence.{" "}
                <button
                  className="btn small primary"
                  onClick={() => usePremiumUI.getState().openDialog()}
                >
                  View Premium
                </button>
              </div>
            ) : null}
          </div>
          <LiveCanvas style={{ width: "100%", aspectRatio: "16/9" }} quality="medium" />
          <Slider label="Bass response" value={live.dsp.bassResponse} min={0} max={2} step={0.01} onChange={(v) => live.patchDsp({ bassResponse: v })} />
          <Slider label="Mid response" value={live.dsp.midResponse} min={0} max={2} step={0.01} onChange={(v) => live.patchDsp({ midResponse: v })} />
          <Slider label="Treble response" value={live.dsp.trebleResponse} min={0} max={2} step={0.01} onChange={(v) => live.patchDsp({ trebleResponse: v })} />
          <Slider label="Beat sensitivity" value={live.dsp.beatSensitivity} min={0} max={2} step={0.01} onChange={(v) => live.patchDsp({ beatSensitivity: v })} />
          <Slider label="Smoothing" value={live.dsp.smoothing} min={0} max={0.95} step={0.01} onChange={(v) => live.patchDsp({ smoothing: v })} />
          <Slider label="Attack" value={live.dsp.attack} min={0.02} max={1} step={0.01} onChange={(v) => live.patchDsp({ attack: v })} />
          <Slider label="Release" value={live.dsp.release} min={0.05} max={1} step={0.01} onChange={(v) => live.patchDsp({ release: v })} />
          <Slider label="Motion intensity" value={live.dsp.motionIntensity} min={0} max={2} step={0.01} onChange={(v) => live.patchDsp({ motionIntensity: v })} />
          <button className="btn small ghost wide" onClick={() => live.resetDsp()}>
            Reset live response to default
          </button>
        </div>

        <div className="card">
          <h3>Display</h3>

          <div className="live-display-primary">
            <div className="muted" style={{ marginBottom: 6 }}>
              <b style={{ color: "var(--text-1)" }}>This Screen</b> — turn this
              window into the performance display. No projector required.
            </div>
            <button
              className="btn primary wide"
              onClick={() => live.setThisScreenFullscreen(true)}
            >
              ⛶ Fullscreen on This Screen
            </button>
          </div>

          <div className="section-title" style={{ marginTop: 14 }}>
            External display / projector
          </div>
          {hasExternalDisplay(displays) ? (
            <>
              <SelectField
                label="Projector output display"
                value={String(live.outputMonitorIndex)}
                options={displays
                  .filter((d) => !d.isCurrent)
                  .map((d) => ({
                    value: String(d.index),
                    label: labelDisplay(d, displays.length),
                  }))}
                onChange={(v) => live.setOutputMonitor(parseInt(v, 10))}
              />
              <button
                className={`btn wide ${live.outputOpen ? "danger" : ""}`}
                onClick={() => void toggleOutput()}
              >
                {live.outputOpen ? "Close projector output" : "Open projector output"}
              </button>
            </>
          ) : (
            <div className="hint">
              No external display detected. Connect a projector or second
              screen and press Refresh - until then, use “Fullscreen on This
              Screen”.
            </div>
          )}
          <button className="btn small ghost wide" style={{ marginTop: 8 }} onClick={() => void listDisplays().then(setDisplays)}>
            Refresh displays
          </button>

          <Section title="Performance">
            <div className="row wrap">
              <button
                className="btn primary"
                onClick={() => void startLive()}
                disabled={live.running}
              >
                ▶ Start
              </button>
              <button
                className="btn danger"
                onClick={() => void live.stop()}
                disabled={!live.running}
              >
                ■ Stop
              </button>
              <button
                className={`btn ${live.blackout ? "primary" : "ghost"}`}
                onClick={() => live.toggleBlackout()}
                title="Instantly send black to the projector (B)"
              >
                {live.blackout ? "Resume from black" : "Blackout"}
              </button>
              <button
                className={`btn ${live.freeze ? "primary" : "ghost"}`}
                onClick={() => live.toggleFreeze()}
                title="Hold the current frame (Space)"
              >
                {live.freeze ? "Resume visuals" : "Freeze"}
              </button>
            </div>
            <div className="hint">
              Shortcuts: B blackout · Space freeze · N / P next / previous
              visualizer · Esc exits projector fullscreen.
            </div>
          </Section>

          <Section title="Quality & safety">
            <div className="row wrap">
              {(["performance", "balanced", "high"] as const).map((p) => (
                <button
                  key={p}
                  className={`chip${live.performancePreset === p ? " active" : ""}`}
                  onClick={() => live.setPerformancePreset(p)}
                >
                  {p === "performance" ? "Performance" : p === "balanced" ? "Balanced" : "High Quality"}
                </button>
              ))}
            </div>
            <CheckRow
              label="Reduced-flash mode (visual safety)"
              checked={live.dsp.reducedFlash}
              onChange={(v) => live.patchDsp({ reducedFlash: v })}
            />
          </Section>

          <Section title="Live scenes">
            <div className="row" style={{ marginBottom: 8 }}>
              <input
                type="text"
                placeholder="Scene name (e.g. High Energy)"
                value={sceneName}
                onChange={(e) => setSceneName(e.target.value)}
              />
              <button
                className="btn small"
                onClick={() => {
                  const name = sceneName.trim() || `Scene ${live.scenes.length + 1}`;
                  live.saveScene(name);
                  setSceneName("");
                  toast("success", `Scene "${name}" saved`);
                }}
              >
                Save current
              </button>
            </div>
            {live.scenes.length === 0 ? (
              <div className="hint">
                Save the current visualizer, colours and live response as a
                scene - switch instantly during the show.
              </div>
            ) : (
              live.scenes.map((scene: LiveScene, i: number) => (
                <div className="list-row" key={scene.id}>
                  <div className="grow">
                    <div className="name">
                      {i + 1}. {scene.name}
                    </div>
                    <div className="sub">{visualizerById(scene.visualizerId)?.name ?? scene.visualizerId}</div>
                  </div>
                  <button
                    className={`btn small ${live.activeSceneId === scene.id ? "primary" : ""}`}
                    onClick={() => {
                      live.applyScene(scene.id);
                      toast("success", `Scene "${scene.name}" active`);
                    }}
                  >
                    Apply
                  </button>
                  <button className="btn small danger" onClick={() => live.deleteScene(scene.id)}>
                    ✕
                  </button>
                </div>
              ))
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
