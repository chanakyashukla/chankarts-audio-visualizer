// Help dialog: replay the welcome experience or the guided tour any time,
// plus quick shortcuts and product info. Reachable from the top-bar "i"
// button, the Home screen and Settings.

import React from "react";
import { create } from "zustand";
import { replayOnboarding } from "../onboarding/state";
import { workspacePaths } from "../platform/storage";
import { useAppStore } from "../state/app";

interface HelpUIState {
  open: boolean;
  openHelp: () => void;
  closeHelp: () => void;
}

export const useHelpUI = create<HelpUIState>((set) => ({
  open: false,
  openHelp: () => set({ open: true }),
  closeHelp: () => set({ open: false }),
}));

export function HelpDialog(): React.ReactElement | null {
  const open = useHelpUI((s) => s.open);
  const close = useHelpUI((s) => s.closeHelp);
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ marginBottom: 4 }}>
          <h2 style={{ fontSize: 17 }}>Help & getting started</h2>
          <div className="grow" />
          <button className="icon-btn" onClick={close} title="Close">
            ✕
          </button>
        </div>
        <div className="muted" style={{ marginBottom: 14 }}>
          Revisit the introduction any time - nothing you have made is
          affected.
        </div>

        <button
          className="btn primary wide"
          style={{ marginBottom: 10 }}
          onClick={async () => {
            const paths = await workspacePaths();
            await replayOnboarding(paths);
            close();
            window.dispatchEvent(new CustomEvent("chankarts:show-onboarding"));
          }}
        >
          ▶ Replay the welcome experience
        </button>
        <button
          className="btn wide"
          style={{ marginBottom: 10 }}
          onClick={() => {
            close();
            window.dispatchEvent(new CustomEvent("chankarts:start-tour"));
          }}
        >
          ▶ Replay the guided tour
        </button>

        <div className="section-title">Keyboard shortcuts</div>
        <table className="settings-table">
          <tbody>
            <tr>
              <td>
                <kbd>Space</kbd>
              </td>
              <td>Play / pause (Live: freeze visuals)</td>
            </tr>
            <tr>
              <td>
                <kbd>T</kbd>
              </td>
              <td>Tap-sync lyric line</td>
            </tr>
            <tr>
              <td>
                <kbd>B</kbd> / <kbd>N</kbd> / <kbd>P</kbd>
              </td>
              <td>Live: blackout / next / previous visualizer</td>
            </tr>
            <tr>
              <td>
                <kbd>Esc</kbd>
              </td>
              <td>Exit fullscreen</td>
            </tr>
            <tr>
              <td>
                <kbd>H</kbd>
              </td>
              <td>Hide/show inspector</td>
            </tr>
            <tr>
              <td>
                <kbd>Cmd/Ctrl</kbd> + <kbd>S</kbd>
              </td>
              <td>Save project</td>
            </tr>
          </tbody>
        </table>

        <div
          className="muted"
          style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--border-soft)" }}
        >
          <b>ChankArts Audio Visualizer</b> — Feel the Sound. See the Music.
          <br />
          Developed by ChankArts Digital Labs · www.chankarts.com ·
          chankarts.official@gmail.com
          <br />© 2026 Chanakya Shukla. All Rights Reserved. · Made in India 🇮🇳
        </div>
      </div>
    </div>
  );
}

/** Show the welcome experience again immediately (AppShell listens). */
export async function replayWelcomeNow(): Promise<void> {
  const paths = await workspacePaths();
  await replayOnboarding(paths);
  window.dispatchEvent(new CustomEvent("chankarts:show-onboarding"));
  useAppStore.getState().toast("info", "Welcome experience restarted");
}
