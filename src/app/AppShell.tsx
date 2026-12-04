// Application shell: navigation, workspace routing, global shortcuts,
// drag-drop import, autosave and toasts.

import React, { useEffect, useRef, useState } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { AppView } from "../types";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import { usePlayerStore } from "../state/player";
import { audioEngine } from "../audio/engine";
import { Transport } from "../components/Transport";
import { LiveStatusStrip } from "../live/StatusStrip";
import { HomeScreen } from "../screens/HomeScreen";
import { LiveStudio } from "../screens/LiveStudio";
import { useLiveStore } from "../live/store";
import { VisualizerStudio } from "../screens/VisualizerStudio";
import { LyricsStudio, tapSyncAtPlayhead } from "../screens/LyricsStudio";
import { PresetsScreen } from "../screens/PresetsScreen";
import { ProjectsScreen } from "../screens/ProjectsScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { setMediaImage } from "../media/images";
import { resolveMediaPaths } from "../media/resolve";
import { selfTestRequested, runExportSelfTest } from "../export/selftest";
import { applyEntitlements, hasEntitlement, subscribeEntitlements } from "../licensing/entitlements";
import { licenceRestoredAtStartup, restoreLicence } from "../licensing/licence";
import { PremiumCelebration, PremiumDialog } from "../licensing/PremiumDialog";
import { usePremiumUI } from "../licensing/premium-ui";
import { OnboardingFlow } from "../onboarding/OnboardingFlow";
import { HelpDialog, useHelpUI } from "../components/HelpDialog";
import { GuidedTour } from "../onboarding/GuidedTour";
import { loadOnboarding, saveOnboarding, replayOnboarding, firstRunPending, type OnboardingState } from "../onboarding/state";
import { createSampleProject } from "../onboarding/sample";
import { ensureWorkspaceFolders, workspacePaths } from "../platform/storage";
import { appendLog, fileNameOf } from "../projects/api";
import { invoke } from "@tauri-apps/api/core";

const NAV: { id: AppView; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "visualizer", label: "Visualizer Studio" },
  { id: "live", label: "Live Performance" },
  { id: "lyrics", label: "Lyrics Studio" },
  { id: "presets", label: "My Presets" },
  { id: "projects", label: "My Projects" },
  { id: "settings", label: "Settings" },
];

const AUDIO_EXT = /\.(mp3|wav|flac|m4a|aac|ogg|oga|aiff?|opus|wma|webm)$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp)$/i;

export function AppShell(): React.ReactElement {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const dirty = useProjectStore((s) => s.dirty);
  const name = useProjectStore((s) => s.name);
  const projectPath = useProjectStore((s) => s.projectPath);
  const audioLoaded = useProjectStore((s) => Boolean(s.audio));
  const saveProject = useProjectStore((s) => s.saveProject);
  const [lyricsSelectedId, setLyricsSelectedId] = useState<string | null>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [onboarding, setOnboarding] = useState<OnboardingState | null>(null);
  const [tourActive, setTourActive] = useState(false);
  const appSettingsRef = useRef(useAppStore.getState().appSettings);

  /* bootstrap */
  useEffect(() => {
    const app = useAppStore.getState();
    void (async () => {
      await app.bootstrap();
      await ensureWorkspaceFolders();
      usePlayerStore.getState().init();
      await useProjectStore.getState().loadPresetLibrary();

      // first-run onboarding state (separate from project data)
      const paths = await workspacePaths();
      const ob = await loadOnboarding(paths);
      setOnboarding(ob);
      const settings = useAppStore.getState().appSettings;
      appSettingsRef.current = settings;
      audioEngine.setConfig({
        fftSize: settings.fftSize,
        smoothing: settings.smoothing,
        sensitivity: settings.sensitivity,
      });

      // Licensing: apply development-only entitlement overrides when the
      // process was started with CAV_DEV_ENTITLEMENTS (ignored otherwise).
      try {
        const overrides = await invoke<Record<string, boolean>>("dev_entitlements");
        if (Object.keys(overrides).length > 0) {
          applyEntitlements({
            tier: "licensed",
            premiumVisualizers: overrides.premiumVisualizers === true,
            watermarkRemoval: overrides.watermarkRemoval === true,
          });
          void appendLog("[licensing] development entitlement override applied");
        }
      } catch {
        /* production runs have no overrides */
      }

      // Restore a purchased licence (verified offline again: signature +
      // machine binding - the saved file is never trusted blindly).
      try {
        const licence = await restoreLicence();
        if (licence === "restored") {
          void appendLog("[licensing] premium licence restored");
        } else if (licence === "invalid") {
          useAppStore.getState().toast(
            "warning",
            "Your saved Premium licence could not be verified on this computer. " +
              "If you changed devices, email chankarts.official@gmail.com with your Activation ID " +
              "and we will transfer your licence.",
          );
        }
      } catch {
        /* licence restore is best-effort */
      }

      // QA harness: run the full export pipeline and record the result.
      try {
        const wanted = await selfTestRequested();
        const paths = useAppStore.getState().paths;
        if (wanted && paths) {
          const result = await runExportSelfTest(paths);
          void appendLog(
            `Self-test export ${result.status}${result.error ? `: ${result.error}` : ""}`,
          );
          window.close();
        }
      } catch {
        /* self-test is best-effort */
      }
    })();
  }, []);

  useEffect(() => {
    const startTour = () => setTourActive(true);
    const showOnboarding = () =>
      setOnboarding({
        completed: false,
        skipped: false,
        completedAt: null,
        tourCompleted: false,
        sampleProjectOffered: false,
      });
    window.addEventListener("chankarts:start-tour", startTour);
    window.addEventListener("chankarts:show-onboarding", showOnboarding);
    // The premium celebration plays only on a real licence activation.
    let wasLicensed = hasEntitlement("premiumVisualizers");
    const off = subscribeEntitlements(() => {
      const now = hasEntitlement("premiumVisualizers");
      if (now && !wasLicensed && !licenceRestoredAtStartup()) {
        usePremiumUI.getState().showCelebration();
      }
      wasLicensed = now;
    });
    return () => {
      window.removeEventListener("chankarts:start-tour", startTour);
      window.removeEventListener("chankarts:show-onboarding", showOnboarding);
      off();
    };
  }, []);

  /* sync background / logo / artwork images.
   * Source of truth is the CURRENT composition state (imported artwork /
   * Branding logo); legacy fields remain as fallbacks. See media/resolve.ts. */
  useEffect(() => {
    const failedNotified = new Set<string>();
    const syncSlot = (
      slot: "background" | "logo" | "artwork",
      path: string | null,
      label: string,
    ) => {
      void setMediaImage(slot, path).then((result) => {
        if (!path) return;
        if (result === "failed" && !failedNotified.has(path)) {
          failedNotified.add(path);
          useAppStore.getState().toast(
            "error",
            `Could not load the ${label} “${fileNameOf(path)}”. ` +
              "Check that the file still exists, then re-select it.",
          );
        } else if (result === "loaded") {
          failedNotified.delete(path);
        }
      });
    };
    const syncFromState = (state: ReturnType<typeof useProjectStore.getState>) => {
      const paths = resolveMediaPaths(state);
      syncSlot("background", paths.background, "background image");
      syncSlot("logo", paths.logo, "logo");
      syncSlot("artwork", paths.artwork, "artwork image");
    };
    syncFromState(useProjectStore.getState());
    return useProjectStore.subscribe(syncFromState);
  }, []);

  /* autosave loop */
  useEffect(() => {
    const timer = window.setInterval(() => {
      const app = useAppStore.getState();
      const project = useProjectStore.getState();
      if (project.dirty) void project.writeRecovery();
      void app;
    }, Math.max(10, useAppStore.getState().appSettings.autosaveIntervalSeconds) * 1000);
    return () => window.clearInterval(timer);
  }, []);

  /* Tauri captures window drops before the DOM sees them; see AppShell */
  useEffect(() => {
    const unlisten = getCurrentWebviewWindow().onDragDropEvent((event) => {
      if (event.payload.type !== "drop") return;
      const paths = event.payload.paths;
      const audioPaths = paths.filter((p) => AUDIO_EXT.test(p));
      const imagePaths = paths.filter((p) => IMAGE_EXT.test(p));
      if (audioPaths.length > 0) {
        void useProjectStore.getState().addAudioFiles(audioPaths);
        if (useAppStore.getState().view === "home") useAppStore.getState().setView("visualizer");
      }
      if (imagePaths.length > 0) {
        useProjectStore.getState().patchBackground({
          type: "image",
          imagePath: imagePaths[0],
          imageSource: null,
        });
        useAppStore.getState().toast("success", "Background image set");
      }
      if (audioPaths.length === 0 && imagePaths.length === 0) {
        useAppStore.getState().toast("warning", "Drop audio or image files only");
      }
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  /* keyboard shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void useProjectStore.getState().saveProject();
        return;
      }
      if (typing) return;
      if (e.code === "Space") {
        e.preventDefault();
        void usePlayerStore.getState().toggle();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const p = usePlayerStore.getState();
        p.seek(p.currentTime - (e.shiftKey ? 1 : 5));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        const p = usePlayerStore.getState();
        p.seek(p.currentTime + (e.shiftKey ? 1 : 5));
      } else if (e.key.toLowerCase() === "t") {
        e.preventDefault();
        tapSyncAtPlayhead(lyricsSelectedId, setLyricsSelectedId);
      } else if (e.key.toLowerCase() === "h") {
        e.preventDefault();
        setRightCollapsed((c) => !c);
      } else if (useAppStore.getState().view === "live") {
        const live = useLiveStore.getState();
        if (e.key.toLowerCase() === "b") {
          e.preventDefault();
          live.toggleBlackout();
        } else if (e.code === "Space") {
          e.preventDefault();
          live.toggleFreeze();
        } else if (e.key.toLowerCase() === "n" || e.key.toLowerCase() === "p") {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent("chankarts:live-preset", { detail: e.key.toLowerCase() === "n" ? 1 : -1 }),
          );
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lyricsSelectedId]);

  return (
    <div className="shell">
      <div className="topbar">
        <div className="brand">
          <div className="logo" />
          <div>
            <div className="name">
              ChankArts <em>Audio Visualizer</em>
            </div>
          </div>
          <div className="tagline">Feel the Sound. See the Music.</div>
        </div>
        <nav className="nav">
          {NAV.map((item) => (
            <button
              key={item.id}
              className={view === item.id ? "active" : ""}
              data-tour={`nav-${item.id}`}
              onClick={() => setView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        <div className="meta">
          <button
            className="icon-btn"
            data-tour="help"
            title="Help - replay the welcome tour, shortcuts and about"
            onClick={() => useHelpUI.getState().openHelp()}
          >
            ⓘ
          </button>
          {!hasEntitlement("premiumVisualizers") ? (
            <button
              className="btn small primary"
              data-tour="go-premium"
              onClick={() => usePremiumUI.getState().openDialog()}
              title="Unlock every visualizer"
            >
              ★ Go Premium
            </button>
          ) : (
            <span className="badge accent">★ Premium</span>
          )}
          <span title={projectPath ?? "Unsaved project"}>{name}</span>
          {dirty ? (
            <span className="dirty-dot" title="Unsaved changes" />
          ) : null}
          <button className="btn small primary" data-tour="save-project" onClick={() => void saveProject()}>
            Save
          </button>
        </div>
      </div>

      <div
        className={`workspace${leftCollapsed ? " compact-left" : ""}${rightCollapsed ? " compact-right" : ""}`}
      >
        {view === "home" ? (
          <div className="center" style={{ gridColumn: "1 / -1" }}>
            <HomeScreen />
          </div>
        ) : view === "visualizer" ? (
          <VisualizerStudio
            leftCollapsed={leftCollapsed}
            rightCollapsed={rightCollapsed}
            setLeftCollapsed={setLeftCollapsed}
            setRightCollapsed={setRightCollapsed}
          />
        ) : view === "live" ? (
          <div className="center" style={{ gridColumn: "1 / -1" }}>
            <LiveStudio />
          </div>
        ) : view === "lyrics" ? (
          <LyricsStudio
            selectedLineId={lyricsSelectedId}
            onSelectLine={setLyricsSelectedId}
            tapSync={() => tapSyncAtPlayhead(lyricsSelectedId, setLyricsSelectedId)}
            rightCollapsed={rightCollapsed}
          />
        ) : view === "presets" ? (
          <div className="center" style={{ gridColumn: "1 / -1" }}>
            <PresetsScreen />
          </div>
        ) : view === "projects" ? (
          <div className="center" style={{ gridColumn: "1 / -1" }}>
            <ProjectsScreen />
          </div>
        ) : (
          <div className="center" style={{ gridColumn: "1 / -1" }}>
            <SettingsScreen />
          </div>
        )}
      </div>

      {view === "live" ? (
        <LiveStatusStrip />
      ) : view === "visualizer" || view === "lyrics" || (view === "home" && audioLoaded) ? (
        <Transport />
      ) : null}

      <div className="toasts">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast ${t.kind}`}
            onClick={() => dismissToast(t.id)}
            title="Click to dismiss"
          >
            {t.text}
          </div>
        ))}
      </div>

      {onboarding && firstRunPending(onboarding) ? (
        <OnboardingFlow
          onFinish={async ({ skipped }) => {
            const paths = await workspacePaths();
            const next = await saveOnboarding(paths, {
              completed: !skipped,
              skipped,
              completedAt: skipped ? null : new Date().toISOString(),
            });
            setOnboarding(next);
            if (!skipped) setTourActive(true);
          }}
          onOpenSample={async () => {
            try {
              const paths = await workspacePaths();
              const samplePath = await createSampleProject();
              await saveOnboarding(paths, {
                completed: true,
                completedAt: new Date().toISOString(),
                sampleProjectOffered: true,
              });
              setOnboarding(await loadOnboarding(paths));
              await useProjectStore.getState().openProject(samplePath);
            } catch {
              useAppStore.getState().toast("warning", "Sample project could not be created - start with a blank project.");
            }
          }}
        />
      ) : null}

      {tourActive ? (
        <GuidedTour
          onDone={async (completed) => {
            setTourActive(false);
            const paths = await workspacePaths();
            setOnboarding(await saveOnboarding(paths, { tourCompleted: completed }));
          }}
        />
      ) : null}

      <PremiumDialog />
      <PremiumCelebration />
      <HelpDialog />
    </div>
  );
}

/** Replay helpers exposed to the Settings screen. */
export async function replayWelcome(): Promise<OnboardingState> {
  const paths = await workspacePaths();
  return replayOnboarding(paths);
}

export function startGuidedTour(): void {
  window.dispatchEvent(new CustomEvent("chankarts:start-tour"));
}
