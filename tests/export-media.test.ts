// Pre-export media validation: the export must fail with a customer-facing
// message when a configured image is not loaded, and must never block on
// images that are legitimately absent (embedded cover / placeholder).

import { describe, expect, it } from "vitest";
import {
  missingExportMedia,
  missingMediaMessage,
  type ExportMediaRequest,
} from "../src/export/media-check";

function request(patch: Partial<ExportMediaRequest> = {}): ExportMediaRequest {
  return {
    artwork: { enabled: false, imagePath: null },
    logo: { enabled: false, imagePath: null },
    settings: { background: { type: "none", imagePath: null } },
    ...patch,
  };
}

const loadedAll = () => true;
const loadedNone = () => false;

describe("export media validation", () => {
  it("passes when every configured image is loaded", () => {
    const missing = missingExportMedia(
      request({
        artwork: { enabled: true, imagePath: "/art/a.png" },
        logo: { enabled: true, imagePath: "/brand/logo.png" },
        settings: { background: { type: "image", imagePath: "/bg/b.png" } },
      }),
      loadedAll,
    );
    expect(missing).toEqual([]);
  });

  it("reports a configured logo that failed to load", () => {
    const missing = missingExportMedia(
      request({ logo: { enabled: true, imagePath: "/brand/logo.png" } }),
      loadedNone,
    );
    expect(missing).toEqual([{ slot: "logo", path: "/brand/logo.png" }]);
  });

  it("reports configured artwork and background that failed to load", () => {
    const missing = missingExportMedia(
      request({
        artwork: { enabled: true, imagePath: "/art/a.png" },
        settings: { background: { type: "image", imagePath: "/bg/b.png" } },
      }),
      loadedNone,
    );
    expect(missing.map((m) => m.slot)).toEqual(["artwork", "background"]);
  });

  it("does not block when artwork is enabled but no image was imported (cover/placeholder)", () => {
    expect(
      missingExportMedia(request({ artwork: { enabled: true, imagePath: null } }), loadedNone),
    ).toEqual([]);
  });

  it("does not block disabled layers even when a stale path is set", () => {
    expect(
      missingExportMedia(
        request({
          artwork: { enabled: false, imagePath: "/art/gone.png" },
          logo: { enabled: false, imagePath: "/brand/gone.png" },
        }),
        loadedNone,
      ),
    ).toEqual([]);
  });

  it("does not check background for non-image backgrounds", () => {
    expect(
      missingExportMedia(
        request({ settings: { background: { type: "gradient", imagePath: "/bg/b.png" } } }),
        loadedNone,
      ),
    ).toEqual([]);
  });

  it("builds a customer-facing message with labels and file names", () => {
    const missing = missingExportMedia(
      request({ logo: { enabled: true, imagePath: "/brand/my-logo.png" } }),
      loadedNone,
    );
    const message = missingMediaMessage(missing);
    expect(message).toContain("brand logo");
    expect(message).toContain("my-logo.png");
    expect(message).toContain("Re-import it");
    expect(message).not.toContain("/brand/"); // no raw paths leaked
  });

  it("uses plural wording when several images are missing", () => {
    const missing = missingExportMedia(
      request({
        logo: { enabled: true, imagePath: "/brand/logo.png" },
        artwork: { enabled: true, imagePath: "/art/a.png" },
      }),
      loadedNone,
    );
    expect(missingMediaMessage(missing)).toContain("Re-import them");
  });
});
