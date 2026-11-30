// Home screen: product introduction, quick actions, recovery and recents.

import React from "react";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import { pickAudioFiles, pickProjectFile } from "../projects/api";
import { registryStats } from "../visualizers/registry";
import { useHelpUI } from "../components/HelpDialog";

export function HomeScreen(): React.ReactElement {
  const app = useAppStore();
  const project = useProjectStore();
  const stats = registryStats();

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
          ChankArts Audio Visualizer turns your tracks into professional music
          videos. Import a song, choose from {stats.total} audio-reactive
          visualizers, compose album artwork and branding, add synchronized
          lyrics - then export the complete video in landscape, portrait or
          square. Everything works offline and lives on your own drive.
        </p>
        <div className="quick-actions">
          <button className="btn primary" onClick={() => void onImport()}>
            Import music
          </button>
          <button
            className="btn"
            style={{
              background: "linear-gradient(135deg, #ff2d95, #7a5cff)",
              borderColor: "transparent",
            }}
            onClick={() => app.setView("live")}
          >
            ● LIVE PERFORMANCE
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
          <button
            className="btn ghost"
            title="Replay the welcome tour, shortcuts and about"
            onClick={() => useHelpUI.getState().openHelp()}
          >
            ⓘ Help & tour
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
                  <kbd>H</kbd>
                </td>
                <td>Hide/show inspector for a bigger preview</td>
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
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-3">
        <div
          className="card"
          style={{ borderColor: "rgba(255,45,147,0.5)", cursor: "pointer" }}
          onClick={() => app.setView("live")}
        >
          <h3>● Live Performance</h3>
          <div className="muted">
            Turn your live music into real-time visuals. Connect an audio
            source, choose your visualizer and project directly onto a screen.
          </div>
        </div>
        <div className="card">
          <h3>{stats.total} visualizers</h3>
          <div className="muted">
            Spectrum, waveform, geometric, particle, cinematic and atmospheric
            families - plus dedicated portrait and square compositions, each
            with its own algorithm and fine-grained controls.
          </div>
        </div>
        <div className="card">
          <h3>Artwork & branding</h3>
          <div className="muted">
            Combine album artwork with the visualizer in ten composition
            styles, add your logo, and style song title and artist typography
            with per-format layouts.
          </div>
        </div>
        <div className="card">
          <h3>Full-song video export</h3>
          <div className="muted">
            Render the complete track as an MP4 music video (H.264 + AAC) at
            up to Full HD, in 16:9, 9:16 or 1:1 - ready for YouTube, Reels and
            social posts.
          </div>
        </div>
        <div className="card">
          <h3>Lyrics Studio</h3>
          <div className="muted">
            Timeline editing, word-level timing, tap-sync, LRC/SRT import and
            ten presentation styles from karaoke to cinematic typography.
          </div>
        </div>
        <div className="card">
          <h3>Offline-first workflow</h3>
          <div className="muted">
            No accounts, no cloud, no telemetry. Projects, presets and media
            live beside the application - on this drive, on any computer.
          </div>
        </div>
        <div className="card">
          <h3>ChankArts Digital Labs</h3>
          <div className="muted">
            Made in India 🇮🇳 · www.chankarts.com
            <br />© 2026 Chanakya Shukla. All Rights Reserved.
          </div>
        </div>
      </div>
    </div>
  );
}
