// v0.5.1 live UI regression tests: shortcuts, typing guard, display
// labelling and overlay auto-hide (pure logic - no DOM needed).

import { describe, expect, it } from "vitest";
import { handleLiveKey, isTypingTarget, shouldHideOverlay } from "../src/live/shortcuts";
import { labelDisplay, hasExternalDisplay } from "../src/live/output";
import type { DisplayInfo } from "../src/live/output";

function fakeTarget(tag: string, contentEditable = false): EventTarget {
  return { tagName: tag, isContentEditable: contentEditable } as unknown as EventTarget;
}

function apiLog() {
  const calls: string[] = [];
  return {
    calls,
    api: {
      next: () => calls.push("next"),
      prev: () => calls.push("prev"),
      blackout: () => calls.push("blackout"),
      freeze: () => calls.push("freeze"),
      exitFullscreen: () => calls.push("exit"),
    },
  };
}

describe("live keyboard shortcuts", () => {
  it("maps every documented shortcut", () => {
    const { calls, api } = apiLog();
    expect(handleLiveKey("Escape", "Escape", false, api)).toBe(true);
    expect(handleLiveKey("b", "KeyB", false, api)).toBe(true);
    expect(handleLiveKey("n", "KeyN", false, api)).toBe(true);
    expect(handleLiveKey("p", "KeyP", false, api)).toBe(true);
    expect(handleLiveKey(" ", "Space", false, api)).toBe(true);
    expect(calls).toEqual(["exit", "blackout", "next", "prev", "freeze"]);
  });

  it("never fires while the user is typing", () => {
    const { calls, api } = apiLog();
    expect(isTypingTarget(fakeTarget("INPUT"))).toBe(true);
    expect(isTypingTarget(fakeTarget("TEXTAREA"))).toBe(true);
    expect(isTypingTarget(fakeTarget("DIV", true))).toBe(true);
    expect(isTypingTarget(fakeTarget("DIV"))).toBe(false);
    expect(handleLiveKey("b", "KeyB", isTypingTarget(fakeTarget("INPUT")), api)).toBe(false);
    expect(handleLiveKey(" ", "Space", isTypingTarget(fakeTarget("TEXTAREA")), api)).toBe(false);
    expect(calls.length).toBe(0);
  });

  it("ignores unrelated keys", () => {
    const { calls, api } = apiLog();
    expect(handleLiveKey("x", "KeyX", false, api)).toBe(false);
    expect(calls.length).toBe(0);
  });
});

describe("display labelling", () => {
  const display = (patch: Partial<DisplayInfo>): DisplayInfo => ({
    index: 0,
    name: "Built-in Display",
    width: 1440,
    height: 900,
    x: 0,
    y: 0,
    isPrimary: true,
    isCurrent: true,
    ...patch,
  });

  it("labels the current display as This Screen with resolution", () => {
    expect(labelDisplay(display({}), 1)).toContain("This Screen");
    expect(labelDisplay(display({}), 1)).toContain("1440×900");
  });

  it("labels external displays clearly with name and resolution", () => {
    const label = labelDisplay(
      display({ isCurrent: false, isPrimary: false, name: "Epson PJ", width: 1920, height: 1080 }),
      2,
    );
    expect(label).toContain("External");
    expect(label).toContain("Epson PJ");
    expect(label).toContain("1920×1080");
    expect(label).not.toContain("This Screen");
  });

  it("detects whether any external display exists", () => {
    expect(hasExternalDisplay([display({})])).toBe(false);
    expect(hasExternalDisplay([display({}), display({ isCurrent: false, index: 1 })])).toBe(true);
  });
});

describe("fullscreen overlay auto-hide", () => {
  it("hides after inactivity and shows again on pointer move", () => {
    expect(shouldHideOverlay(1000, 2000, 2600)).toBe(false);
    expect(shouldHideOverlay(1000, 5000, 2600)).toBe(true);
    expect(shouldHideOverlay(5000, 5200)).toBe(false);
  });
});

describe("live regression guards", () => {
  it("mode switching must not touch audio or scene state (documented invariant)", async () => {
    const { useLiveStore } = await import("../src/live/store");
    useLiveStore.setState({
      running: true,
      captureInfo: { device: "Mic", channels: 2, sampleRate: 48000 },
      scenes: [
        {
          id: "s1",
          name: "Opening",
          visualizerId: "classic-spectrum-bars",
          settings: (await import("../src/visualizers/engine/settings")).mergeSettings({}),
          dsp: (await import("../src/live/types")).DEFAULT_LIVE_DSP,
          aspect: "landscape",
          artworkEnabled: false,
          logoEnabled: false,
          textEnabled: false,
        },
      ],
      thisScreenFullscreen: true,
    });
    // toggling display modes only flips the fullscreen flag
    useLiveStore.getState().setThisScreenFullscreen(false);
    const s = useLiveStore.getState();
    expect(s.running).toBe(true);
    expect(s.captureInfo?.device).toBe("Mic");
    expect(s.scenes.length).toBe(1);
    expect(s.thisScreenFullscreen).toBe(false);
  });
});
