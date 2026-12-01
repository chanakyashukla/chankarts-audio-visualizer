// Settings: Storage, Project & Backup, Help, Licensing, About.
// Customer-friendly by default; technical detail lives in Advanced/Diagnostics.

import React, { useEffect, useState } from "react";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import { audioEngine } from "../audio/engine";
import { CheckRow, Section, SelectField, Slider } from "../design-system/controls";
import { confirmAction, deletePath, listDir, revealInFinder } from "../projects/api";
import { entitlementsSummary } from "../licensing/entitlements";
import { usePremiumUI } from "../licensing/premium-ui";
import { replayWelcomeNow } from "../components/HelpDialog";
import { startGuidedTour } from "../app/AppShell";
import { platformLabel } from "../platform/capabilities";
import { displayVersion } from "../version";
import type { AppSettings } from "../types";

const ACKNOWLEDGEMENTS: { name: string; license: string; note: string }[] = [
  { name: "FFmpeg", license: "GPL v3 (separate process)", note: "video encoding" },
  { name: "Symphonia", license: "MPL-2.0", note: "audio decoding" },
  { name: "Tauri", license: "MIT / Apache-2.0", note: "application shell" },
  { name: "React, Vite, zustand, TypeScript", license: "MIT", note: "interface" },
];

export function SettingsScreen(): React.ReactElement {
  const app = useAppStore();
  const project = useProjectStore();
  const settings = app.appSettings;
  const [version, setVersion] = useState("...");
  const [cacheCount, setCacheCount] = useState<number | null>(null);

  useEffect(() => {
    void displayVersion().then(setVersion);
    if (app.paths) {
      void listDir(app.paths.mediaCache)
        .then((entries) => setCacheCount(entries.length))
        .catch(() => setCacheCount(null));
    }
  }, []);

  const patch = (p: Partial<AppSettings>) => {
    app.setAppSettings(p);
    audioEngine.setConfig({
      fftSize: p.fftSize ?? settings.fftSize,
      smoothing: p.smoothing ?? settings.smoothing,
      sensitivity: p.sensitivity ?? settings.sensitivity,
    });
  };

  const storageMode = app.paths?.portable
    ? "Your data lives on this drive, beside the application - it travels with you."
    : "Your data lives in this computer's application data folder.";

  return (
    <div className="screen" style={{ maxWidth: 860, margin: "0 auto", width: "100%" }}>
      <h2 style={{ fontSize: 20, marginBottom: 4 }}>Settings</h2>
      <div className="muted" style={{ marginBottom: 18 }}>
        {storageMode}
      </div>

      <Section title="Storage">
        <div className="row wrap">
          <button
            className="btn small"
            onClick={() => app.paths && void revealInFinder(app.paths.root)}
          >
            Open data folder
          </button>
          <button
            className="btn small ghost"
            onClick={async () => {
              const ok = await confirmAction(
                "Clear media cache",
                "Delete cached decode files and cover art? Projects are not affected - audio is re-decoded when needed.",
              );
              if (!ok || !app.paths) return;
              try {
                for (const entry of await listDir(app.paths.mediaCache)) {
                  await deletePath(entry.path);
                }
                setCacheCount(0);
                app.toast("success", "Media cache cleared");
              } catch (e) {
                app.toast("error", `Could not clear cache: ${String(e)}`);
              }
            }}
          >
            Clear media cache
          </button>
        </div>
        <div className="hint">
          {cacheCount === null
            ? "Free up space any time - nothing you created is deleted."
            : `${cacheCount} cached item${cacheCount === 1 ? "" : "s"} - safe to clear whenever you like.`}
        </div>

        <details className="advanced-details">
          <summary>Advanced / Diagnostics</summary>
          <div style={{ paddingTop: 10 }}>
            <table className="settings-table">
              <tbody>
                <tr>
                  <td>Storage mode</td>
                  <td>
                    {app.paths?.portable
                      ? "Portable (this drive)"
                      : "Operating-system application data folder"}
                  </td>
                </tr>
                <tr>
                  <td>Data root</td>
                  <td className="mono-cell">{app.paths?.root ?? "…"}</td>
                </tr>
                <tr>
                  <td>Projects</td>
                  <td className="mono-cell">{app.paths?.projects ?? "…"}</td>
                </tr>
                <tr>
                  <td>Presets</td>
                  <td className="mono-cell">{app.paths?.presets ?? "…"}</td>
                </tr>
                <tr>
                  <td>Media cache</td>
                  <td className="mono-cell">{app.paths?.mediaCache ?? "…"}</td>
                </tr>
                <tr>
                  <td>Logs</td>
                  <td className="mono-cell">{app.paths?.logs ?? "…"}</td>
                </tr>
                <tr>
                  <td>Platform</td>
                  <td>{platformLabel()}</td>
                </tr>
              </tbody>
            </table>
            <div className="row" style={{ marginTop: 10 }}>
              <button
                className="btn small ghost"
                onClick={async () => {
                  if (!app.paths) return;
                  await createDirAllSafe(app.paths.projects);
                  app.toast("success", "All folders verified");
                }}
              >
                Verify folders
              </button>
            </div>
          </div>
        </details>
      </Section>

      <Section title="Project & backup">
        <div className="row wrap">
          <button
            className="btn small"
            onClick={async () => {
              await project.writeRecovery();
              app.toast("success", "Backup created");
            }}
          >
            Create backup
          </button>
          <button
            className="btn small ghost"
            onClick={() => void project.restoreFromRecovery()}
            disabled={!app.recovery}
          >
            Restore from backup
          </button>
        </div>
        <div className="hint">
          Backups are written automatically while you work - if the app ever
          closes unexpectedly, your latest work is offered back on the Home
          screen.
        </div>
      </Section>

      <Section title="Audio analysis">
        <SelectField
          label="FFT resolution"
          value={String(settings.fftSize)}
          options={[
            { value: "512", label: "512 (fastest)" },
            { value: "1024", label: "1024" },
            { value: "2048", label: "2048 (recommended)" },
            { value: "4096", label: "4096" },
            { value: "8192", label: "8192 (finest detail)" },
          ]}
          onChange={(v) => patch({ fftSize: parseInt(v, 10) as AppSettings["fftSize"] })}
        />
        <Slider label="Smoothing" value={settings.smoothing} min={0} max={0.95} step={0.01} onChange={(v) => patch({ smoothing: v })} />
        <Slider label="Sensitivity" value={settings.sensitivity} min={0.1} max={3} step={0.05} onChange={(v) => patch({ sensitivity: v })} />
        <CheckRow
          label="Automatic quality adjustment"
          checked={settings.autoQuality}
          onChange={(v) => patch({ autoQuality: v })}
        />
        <Slider label="Render scale" value={settings.renderScale} min={0.5} max={1.5} step={0.05} onChange={(v) => patch({ renderScale: v })} />
        <Slider
          label="Backup interval"
          value={settings.autosaveIntervalSeconds}
          min={10}
          max={300}
          step={5}
          unit="s"
          onChange={(v) => patch({ autosaveIntervalSeconds: v })}
        />
      </Section>

      <Section title="Help & getting started">
        <div className="row wrap">
          <button className="btn small" onClick={() => void replayWelcomeNow()}>
            Replay welcome experience
          </button>
          <button className="btn small ghost" onClick={() => startGuidedTour()}>
            Replay guided tour
          </button>
        </div>
        <div className="hint">
          New here or just want a refresher? The tour shows you around without
          touching your projects or preferences.
        </div>
      </Section>

      <Section title="Licensing">
        <div className="row wrap">
          {entitlementsSummary().startsWith("Licensed") ? (
            <span className="badge accent">★ Premium active - all visualizers unlocked</span>
          ) : (
            <button
              className="btn primary"
              onClick={() => usePremiumUI.getState().openDialog()}
            >
              ★ Go Premium
            </button>
          )}
        </div>
        <div className="hint">
          One-time licence - no subscriptions. Compare what every edition
          includes and what Premium adds, side by side.
        </div>
      </Section>

      <Section title="About">
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 16, fontWeight: 800 }}>ChankArts Audio Visualizer</div>
          <div className="muted" style={{ marginTop: 2 }}>
            Feel the Sound. See the Music.
          </div>
        </div>
        <table className="settings-table">
          <tbody>
            <tr>
              <td>Version</td>
              <td>{version}</td>
            </tr>
            <tr>
              <td>Developed by</td>
              <td>ChankArts Digital Labs</td>
            </tr>
            <tr>
              <td>Website</td>
              <td>https://www.chankarts.com</td>
            </tr>
            <tr>
              <td>Contact</td>
              <td>chankarts.official@gmail.com</td>
            </tr>
            <tr>
              <td>Edition</td>
              <td>{entitlementsSummary()}</td>
            </tr>
            <tr>
              <td>Made in</td>
              <td>India 🇮🇳</td>
            </tr>
          </tbody>
        </table>
        <div
          className="muted"
          style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--border-soft)" }}
        >
          © 2026 Chanakya Shukla. All Rights Reserved.
        </div>

        <div className="section-title" style={{ marginTop: 16 }}>
          Open-source acknowledgements
        </div>
        <table className="settings-table">
          <tbody>
            {ACKNOWLEDGEMENTS.map((a) => (
              <tr key={a.name}>
                <td>{a.name}</td>
                <td>
                  {a.license} <span className="muted">- {a.note}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="muted" style={{ marginTop: 8 }}>
          These components remain under their own licences and are not owned
          by ChankArts. Complete licence texts ship with the application in
          the Legal folder.
        </div>
      </Section>
    </div>
  );
}

async function createDirAllSafe(dir: string): Promise<void> {
  const { createDirAll } = await import("../projects/api");
  await createDirAll(dir).catch(() => undefined);
}
