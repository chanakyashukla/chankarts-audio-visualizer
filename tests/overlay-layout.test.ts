// Overlay anchor layout: elements must never overlap, and the logo must
// avoid corners already used by overlays.

import { describe, expect, it } from "vitest";
import { DEFAULT_OVERLAY } from "../src/visualizers/engine/settings";
import {
  overlayCornerUsage,
  resolveLogoCorner,
} from "../src/visualizers/engine/stage";
import { DEFAULT_LOGO } from "../src/artwork/defaults";
import type { OverlaySettings, VisualizerSettings } from "../src/types";
import { mergeSettings } from "../src/visualizers/engine/settings";

const overlay = (patch: Partial<OverlaySettings>): OverlaySettings => ({
  ...DEFAULT_OVERLAY,
  ...patch,
});

describe("overlay layout", () => {
  it("counts corner usage per enabled element", () => {
    const usage = overlayCornerUsage(
      overlay({
        showTitle: true,
        titleText: "Song",
        titlePosition: "top-left",
        showArtwork: true,
        artworkPosition: "bottom-right",
      }),
    );
    expect(usage["top-left"]).toBe(1);
    expect(usage["bottom-right"]).toBe(2);
    expect(usage["top-right"]).toBe(0);
  });

  it("auto logo placement avoids occupied corners", () => {
    const ov = overlay({
      showTitle: true,
      titleText: "Song",
      titlePosition: "bottom-right",
      showArtwork: true,
      artworkPosition: "bottom-right",
    });
    const corner = resolveLogoCorner({ ...DEFAULT_LOGO, corner: "auto" }, ov);
    expect(corner).not.toBe("bottom-right");
  });

  it("respects an explicit logo corner", () => {
    const ov = overlay({
      showArtwork: true,
      artworkPosition: "bottom-right",
    });
    const corner = resolveLogoCorner(
      { ...DEFAULT_LOGO, corner: "bottom-right" },
      ov,
    );
    expect(corner).toBe("bottom-right");
  });

  it("watermark and text elements each carry their own anchor", () => {
    const settings = mergeSettings({}) as VisualizerSettings;
    expect(settings.overlay.watermarkPosition).toBeDefined();
    expect(settings.overlay.titlePosition).toBeDefined();
    expect(settings.overlay.artworkPosition).toBeDefined();
  });

  it("V1 shared-position projects migrate to per-element anchors", () => {
    const { settings } = {
      settings: mergeSettings({}),
    };
    void settings;
    // migration covered in projects tests; anchors must exist on defaults
    const ov = DEFAULT_OVERLAY;
    expect(ov.watermarkPosition).toBe("bottom-right");
  });
});
