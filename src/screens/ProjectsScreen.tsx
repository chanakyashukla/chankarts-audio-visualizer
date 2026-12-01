// My Projects screen: open, save, collect media, recent and folder listing.

import React, { useEffect, useState } from "react";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import {
  confirmAction,
  deletePath,
  fileNameOf,
  listDir,
  pickProjectFile,
  revealInFinder,
} from "../projects/api";
import type { DirEntry } from "../types";
import { Section } from "../design-system/controls";

export function ProjectsScreen(): React.ReactElement {
  const app = useAppStore();
  const project = useProjectStore();
  const [entries, setEntries] = useState<DirEntry[]>([]);

  const refresh = async () => {
    if (!app.paths) return;
    try {
      const list = await listDir(app.paths.projects);
      setEntries(list.filter((e) => !e.isDir && e.name.endsWith(".cavproj")));
    } catch {
      setEntries([]);
    }
  };

  useEffect(() => {
    void refresh();
  }, [app.paths]);

  return (
    <div className="screen">
      <div className="row" style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 20 }}>My Projects</h2>
        <div className="grow" />
        <button
          className="btn primary"
          onClick={() => void project.saveProject()}
          disabled={!project.audio && project.lyrics.lines.length === 0}
        >
          Save project
        </button>
        <button
          className="btn"
          onClick={async () => {
            const path = await pickProjectFile();
            if (path) await project.openProject(path);
            await refresh();
          }}
        >
          Open…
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
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <h3>Current project</h3>
        <table className="settings-table">
          <tbody>
            <tr>
              <td>Name</td>
              <td>
                <input
                  type="text"
                  value={project.name}
                  onChange={(e) =>
                    useProjectStore.setState({ name: e.target.value, dirty: true })
                  }
                />
              </td>
            </tr>
            <tr>
              <td>Location</td>
              <td>{project.projectPath ?? "Saved here once you choose Save"}</td>
            </tr>
            <tr>
              <td>Status</td>
              <td>
                {!project.projectPath ? (
                  <span style={{ color: "var(--warning)" }}>
                    New project - not saved yet
                  </span>
                ) : project.dirty ? (
                  <span style={{ color: "var(--warning)" }}>Unsaved changes</span>
                ) : (
                  <span style={{ color: "var(--success)" }}>All changes saved</span>
                )}
              </td>
            </tr>
            <tr>
              <td>Media</td>
              <td>
                {project.audio
                  ? project.collected
                    ? "Collected into project folder"
                    : "Referencing original file location"
                  : "No audio"}
              </td>
            </tr>
          </tbody>
        </table>
        <div className="row" style={{ marginTop: 12 }}>
          <button
            className="btn small"
            onClick={() => void project.collectMedia()}
            disabled={!project.projectPath || !project.audio}
            title="Copy the audio file into a .assets folder next to the project"
          >
            Collect media into project folder
          </button>
          <button
            className="btn small ghost"
            onClick={() => project.projectPath && void revealInFinder(project.projectPath)}
            disabled={!project.projectPath}
          >
            Show in Finder / Explorer
          </button>
          <button className="btn small ghost" onClick={() => void project.writeRecovery()}>
            Create backup
          </button>
        </div>
      </div>

      <Section title="Projects folder">
        {entries.length === 0 ? (
          <div className="empty-state">
            <div className="icon">📁</div>
            <h3>No projects yet</h3>
            <p>
              Your creative workspace is ready. Start a new project and bring
              your music to life.
            </p>
            <button
              className="btn primary"
              onClick={() => {
                project.newProject();
                app.setView("visualizer");
              }}
            >
              Create New Project
            </button>
          </div>
        ) : (
          entries.map((entry) => (
            <div className="list-row" key={entry.path}>
              <div className="grow">
                <div className="name">{fileNameOf(entry.path)}</div>
                <div className="sub">
                  {(entry.sizeBytes / 1024).toFixed(1)} KB ·{" "}
                  {new Date(entry.modifiedMs).toLocaleString()}
                </div>
              </div>
              <button
                className="btn small"
                onClick={async () => {
                  await project.openProject(entry.path);
                }}
              >
                Open
              </button>
              <button
                className="btn small ghost"
                onClick={() => void revealInFinder(entry.path)}
              >
                Show
              </button>
              <button
                className="btn small danger"
                onClick={async () => {
                  const ok = await confirmAction(
                    "Delete project",
                    `Delete ${entry.name} permanently? This cannot be undone.`,
                  );
                  if (ok) {
                    await deletePath(entry.path);
                    await refresh();
                  }
                }}
              >
                Delete
              </button>
            </div>
          ))
        )}
      </Section>

      <Section title="Recent projects">
        {app.recents.length === 0 ? (
          <div className="muted">
            Projects you open will be listed here for quick access.
          </div>
        ) : (
          app.recents.map((r) => (
            <div className="list-row" key={r.path}>
              <div className="grow">
                <div className="name">{r.name}</div>
                <div className="sub">{r.path}</div>
              </div>
              <button className="btn small" onClick={() => void project.openProject(r.path)}>
                Open
              </button>
            </div>
          ))
        )}
      </Section>
    </div>
  );
}
