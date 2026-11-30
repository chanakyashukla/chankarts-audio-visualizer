// Settings screen: analysis, quality, autosave, portable status and cache.

import React from "react";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import { audioEngine } from "../audio/engine";
import {
  CheckRow,
  Section,
  SelectField,
  Slider,
} from "../design-system/controls";
import { confirmAction, createDirAll, deletePath, listDir, revealInFinder } from "../projects/api";
import { entitlementsSummary } from "../licensing/entitlements";
import { usePremiumUI } from "../licensing/premium-ui";
import { platformLabel } from "../platform/capabilities";
import { replayWelcome, startGuidedTour } from "../app/AppShell";
import type { AppSettings } from "../types";

export function SettingsScreen(): React.ReactElement {
  const app = useAppStore();
  const project = useProjectStore();
  const settings = app.appSettings;

  const patch = (p: Partial<AppSettings>) => {
    app.setAppSettings(p);
    audioEngine.setConfig({
      fftSize: p.fftSize ?? settings.fftSize,
      smoothing: p.smoothing ?? settings.smoothing,
      sensitivity: p.sensitivity ?? settings.sensitivity,
    });
  };

  const clearCache = async () => {
    if (!app.paths) return;
    const ok = await confirmAction(
      "Clear media cache",
      "Delete all cached decode files and cover art? Projects are not affected. Audio will be re-decoded on next import.",
    );
    if (!ok) return;
    try {
      const entries = await listDir(app.paths.mediaCache);
      for (const entry of entries) {
        await deletePath(entry.path);
      }
      app.toast("success", "Media cache cleared");
    } catch (e) {
      app.toast("error", `Could not clear cache: ${String(e)}`);
    }
  };

  return (
    <div className="screen settings-screen" style={{ maxWidth: 860, margin: "0 auto", width: "100%" }}>
      <h2 style={{ fontSize: 20, marginBottom: 4 }}>Settings</h2>
      <div className="muted" style={{ marginBottom: 18 }}>
        All settings are stored locally in the portable Data folder.
      </div>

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
        <Slider
          label="Smoothing"
          value={settings.smoothing}
          min={0}
          max={0.95}
          step={0.01}
          onChange={(v) => patch({ smoothing: v })}
        />
        <Slider
          label="Sensitivity"
          value={settings.sensitivity}
          min={0.1}
          max={3}
          step={0.05}
          onChange={(v) => patch({ sensitivity: v })}
        />
        <div className="hint">
          Higher FFT resolution reveals finer frequency detail but costs more CPU.
          Smoothing removes jitter; sensitivity scales overall response.
        </div>
      </Section>

      <Section title="Performance">
        <CheckRow
          label="Automatic quality adjustment"
          checked={settings.autoQuality}
          onChange={(v) => patch({ autoQuality: v })}
        />
        <Slider
          label="Render scale"
          value={settings.renderScale}
          min={0.5}
          max={1.5}
          step={0.05}
          onChange={(v) => patch({ renderScale: v })}
        />
        <Slider
          label="Autosave interval"
          value={settings.autosaveIntervalSeconds}
          min={10}
          max={300}
          step={5}
          unit="s"
          onChange={(v) => patch({ autosaveIntervalSeconds: v })}
        />
        <div className="hint">
          Automatic quality lowers render resolution if sustained frame times exceed
          30 ms. Autosave writes a recovery snapshot to the Data folder.
        </div>
      </Section>

      <Section title="Storage & portability">
        <table className="settings-table">
          <tbody>
            <tr>
              <td>Mode</td>
              <td>
                {app.paths?.portable ? (
                  <span style={{ color: "var(--success)" }}>Portable (this drive)</span>
                ) : (
                  <span style={{ color: "var(--warning)" }}>
                    Fallback (operating-system data directory)
                  </span>
                )}
              </td>
            </tr>
            <tr>
              <td>Data root</td>
              <td>{app.paths?.root ?? "…"}</td>
            </tr>
            <tr>
              <td>Projects</td>
              <td>{app.paths?.projects ?? "…"}</td>
            </tr>
            <tr>
              <td>Presets</td>
              <td>{app.paths?.presets ?? "…"}</td>
            </tr>
            <tr>
              <td>Media cache</td>
              <td>{app.paths?.mediaCache ?? "…"}</td>
            </tr>
            <tr>
              <td>Logs</td>
              <td>{app.paths?.logs ?? "…"}</td>
            </tr>
          </tbody>
        </table>
        <div className="row" style={{ marginTop: 12 }}>
          <button
            className="btn small"
            onClick={() => app.paths && void revealInFinder(app.paths.root)}
          >
            Open data folder
          </button>
          <button className="btn small ghost" onClick={() => void clearCache()}>
            Clear media cache
          </button>
          <button
            className="btn small ghost"
            onClick={async () => {
              if (app.paths) await createDirAll(app.paths.projects);
              app.toast("success", "Folders verified");
            }}
          >
            Verify folders
          </button>
        </div>
      </Section>

      <Section title="Project data">
        <div className="row">
          <button
            className="btn small"
            onClick={() => void project.writeRecovery()}
            title="Write an immediate autosave snapshot"
          >
            Create recovery snapshot
          </button>
          <button
            className="btn small ghost"
            onClick={() => void project.restoreFromRecovery()}
            disabled={!app.recovery}
          >
            Restore from recovery
          </button>
        </div>
      </Section>

      <Section title="Help & getting started">
        <div className="row wrap">
          <button
            className="btn small"
            onClick={async () => {
              await replayWelcome();
              app.toast("success", "Welcome experience will show on next launch");
            }}
          >
            Replay welcome experience
          </button>
          <button
            className="btn small ghost"
            onClick={() => startGuidedTour()}
          >
            Replay guided tour
          </button>
        </div>
        <div className="hint">
          Replaying never touches your projects or preferences.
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
          One-time licence - no subscriptions. Compare Free and Premium
          features side by side.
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
              <td>0.3.0</td>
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
              <td>Platform</td>
              <td>{platformLabel()}</td>
            </tr>
            <tr>
              <td>Network use</td>
              <td>None - fully offline, no accounts, no telemetry</td>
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

        <div className="section-title" style={{ marginTop: 16 }}>Legal Notices &amp; Third-Party Licences</div>
        <div className="muted">
          This application includes third-party components that remain under
          their own licences and are not owned by ChankArts:
          <br />· <b>FFmpeg</b> (bundled video encoder, separate process) -
          GNU General Public License; full texts and source availability in{" "}
          <i>THIRD_PARTY_NOTICES.md</i> / <i>tools/ffmpeg-licenses/</i>.
          <br />· <b>Symphonia</b> audio decoder - Mozilla Public License 2.0.
          <br />· <b>Tauri, React, Vite, zustand, TypeScript</b> - MIT / Apache
          licenses.
          <br />Fonts are system fonts; no third-party fonts are bundled. No
          third-party logos, advertisements or promotional links appear in this
          application. Full details: THIRD_PARTY_NOTICES.md.
        </div>
      </Section>
    </div>
  );
}
