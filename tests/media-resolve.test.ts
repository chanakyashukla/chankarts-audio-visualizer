// Media sync resolution: the renderer must receive the images the user
// actually configured (imported artwork + Branding logo), not legacy fields.
// This is the regression guard for both v0.5.3 bug fixes.

import { describe, expect, it } from "vitest";
import { imageMimeType, resolveMediaPaths, type MediaSyncState } from "../src/media/resolve";

function state(patch: Partial<MediaSyncState>): MediaSyncState {
  return {
    settings: {
      background: { type: "none", imagePath: null },
      overlay: { logoPath: null },
    },
    composition: {
      artwork: { imagePath: null },
      logo: { imagePath: null },
    },
    audio: null,
    ...patch,
  };
}

describe("media path resolution", () => {
  it("prefers the user's imported artwork over the embedded audio cover", () => {
    const paths = resolveMediaPaths(
      state({
        composition: { artwork: { imagePath: "/art/HighRes.png" }, logo: { imagePath: null } },
        audio: { coverPath: "/cache/track-cover.jpg" },
      }),
    );
    expect(paths.artwork).toBe("/art/HighRes.png");
  });

  it("falls back to the embedded cover when no artwork was imported", () => {
    const paths = resolveMediaPaths(
      state({ audio: { coverPath: "/cache/track-cover.jpg" } }),
    );
    expect(paths.artwork).toBe("/cache/track-cover.jpg");
  });

  it("resolves artwork to null when neither source exists", () => {
    expect(resolveMediaPaths(state({})).artwork).toBeNull();
  });

  it("uses the Branding panel's composition logo, not the V1 overlay field", () => {
    const paths = resolveMediaPaths(
      state({
        composition: { artwork: { imagePath: null }, logo: { imagePath: "/brand/logo.png" } },
        settings: {
          background: { type: "none", imagePath: null },
          overlay: { logoPath: "/legacy/old-logo.png" },
        },
      }),
    );
    expect(paths.logo).toBe("/brand/logo.png");
  });

  it("keeps the V1 overlay logo path as a fallback for unmigrated projects", () => {
    const paths = resolveMediaPaths(
      state({
        settings: {
          background: { type: "none", imagePath: null },
          overlay: { logoPath: "/legacy/old-logo.png" },
        },
      }),
    );
    expect(paths.logo).toBe("/legacy/old-logo.png");
  });

  it("clears the logo when neither the composition nor legacy field is set", () => {
    expect(resolveMediaPaths(state({})).logo).toBeNull();
  });

  it("only loads a background file for image backgrounds", () => {
    expect(
      resolveMediaPaths(
        state({
          settings: {
            background: { type: "image", imagePath: "/bg/sky.png" },
            overlay: { logoPath: null },
          },
        }),
      ).background,
    ).toBe("/bg/sky.png");
    expect(
      resolveMediaPaths(
        state({
          settings: {
            background: { type: "solid", imagePath: "/bg/sky.png" },
            overlay: { logoPath: null },
          },
        }),
      ).background,
    ).toBeNull();
    // "artwork" backgrounds render through the artwork slot instead.
    expect(
      resolveMediaPaths(
        state({
          settings: {
            background: { type: "artwork", imagePath: null },
            overlay: { logoPath: null },
          },
          composition: { artwork: { imagePath: "/art/a.png" }, logo: { imagePath: null } },
        }),
      ).background,
    ).toBeNull();
  });
});

describe("image mime types (data-URL fallback loader)", () => {
  it("maps common extensions to real MIME types", () => {
    expect(imageMimeType("/x/logo.PNG")).toBe("image/png");
    expect(imageMimeType("/x/a.jpg")).toBe("image/jpeg");
    expect(imageMimeType("/x/a.jpeg")).toBe("image/jpeg");
    expect(imageMimeType("/x/a.webp")).toBe("image/webp");
    expect(imageMimeType("/x/a.gif")).toBe("image/gif");
    expect(imageMimeType("/x/a.bmp")).toBe("image/bmp");
  });

  it("maps SVG to image/svg+xml (a wrong type makes browsers refuse it)", () => {
    expect(imageMimeType("/brand/mark.svg")).toBe("image/svg+xml");
  });

  it("keeps an image/ prefix for unknown extensions", () => {
    expect(imageMimeType("/x/a.avif")).toBe("image/avif");
  });
});
