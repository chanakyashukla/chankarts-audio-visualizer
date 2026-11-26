// Home screen: branding, quick actions, recovery and recent projects.

import React from "react";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import { pickAudioFiles, pickProjectFile } from "../projects/api";

export function HomeScreen(): React.ReactElement {
  const app = useAppStore();
  const project = useProjectStore();

  const onImport = async () => {
    const paths = await pickAudioFiles();
    if (paths.length > 0) {
      await project.addAudioFiles(paths);
      app.setView("visualizer");
    }
  };

  const onOpen = async () => {
    const path = await pickProjectFile();
    if (path) await project.openProject(path);
  };

  return (
    <div className="screen">
      {app.recovery ? (
        <div
          className="card"
          style={{
            borderColor: "var(--warning)",
            display: "flex",
            alignItems: "center",
            gap: 14,
            marginBottom: 22,
          }}
        >
          <div style={{ fontSize: 22 }}>⟲</div>
          <div className="grow">
            <h3>Unsaved work recovered</h3>
            <div className="muted">
              {app.recovery.projectName} was autosaved at{" "}
              {new Date(app.recovery.savedAt).toLocaleString()} and may not have been saved
              manually.
            </div>
          </div>
          <button className="btn primary" onClick={() => void project.restoreFromRecovery()}>
            Restore
          </button>
          <button className="btn ghost" onClick={app.dismissRecovery}>
            Discard
          </button>
        </div>
      ) : null}

      <div className="hero">
        <h1>
          Feel the Sound.
          <br />
          <em>See the Music.</em>
        </h1>
        <p>
          ChankArts Audio Visualizer is a premium offline studio for audio-reactive
          visuals and synchronized lyric presentations. Import a track, choose from 30
          visualizers, tune every detail, build lyric videos-in-app - and keep everything
          on your own drive.
        </p>
        <div className="quick-actions">
          <button className="btn primary" onClick={() => void onImport()}>
            Import audio
          </button>
          <button className="btn" onClick={() => void onOpen()}>
            Open project
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              project.newProject();
              app.setView("visualizer");
            }}
          >
            New project
          </button>
          <button className="btn ghost" onClick={() => app.setView("lyrics")}>
            Lyrics Studio
          </button>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Recent projects</h3>
          {app.recents.length === 0 ? (
            <div className="muted">No recent projects yet.</div>
          ) : (
            app.recents.map((r) => (
              <div
                key={r.path}
                className="list-row"
                style={{ cursor: "pointer", marginTop: 8 }}
                onClick={() => void project.openProject(r.path)}
              >
                <div className="grow">
                  <div className="name">{r.name}</div>
                  <div className="sub">{r.path}</div>
                </div>
                <span className="muted">{new Date(r.openedAt).toLocaleDateString()}</span>
              </div>
            ))
          )}
        </div>
        <div className="card">
          <h3>Studio shortcuts</h3>
          <table className="settings-table">
            <tbody>
              <tr>
                <td>
                  <kbd>Space</kbd>
                </td>
                <td>Play / pause</td>
              </tr>
              <tr>
                <td>
                  <kbd>T</kbd>
                </td>
                <td>Tap-sync lyric line at playhead</td>
              </tr>
              <tr>
                <td>
                  <kbd>←</kbd> / <kbd>→</kbd>
                </td>
                <td>Seek 5 seconds</td>
              </tr>
              <tr>
                <td>Drag &amp; drop</td>
                <td>Drop audio anywhere to import</td>
              </tr>
              <tr>
                <td>Click waveform</td>
                <td>Seek to position</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-3">
        <div className="card">
          <h3>30 visualizers</h3>
          <div className="muted">
            Spectrum, waveform, geometric, particle and cinematic families - each with
            its own behaviour, colour modes and fine-grained controls.
          </div>
        </div>
        <div className="card">
          <h3>Lyrics Studio</h3>
          <div className="muted">
            Timeline editing, word-level timing, tap-sync, LRC/SRT import and ten
            presentation styles from karaoke to cinematic typography.
          </div>
        </div>
        <div className="card">
          <h3>100% offline</h3>
          <div className="muted">
            No accounts, no cloud, no telemetry. Projects, presets and caches live
            beside the application on this drive.
          </div>
        </div>
      </div>
    </div>
  );
}
