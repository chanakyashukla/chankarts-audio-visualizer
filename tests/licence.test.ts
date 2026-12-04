// Premium licence activation: signed tokens unlock and persist; anything
// else stays on the manual verification path. Entitlements can only come
// from a verified token - never from a purchase claim.

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getEntitlements,
  hasEntitlement,
  resetEntitlements,
} from "../src/licensing/entitlements";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

type InvokeCall = [string, Record<string, unknown>?];
const calls = (): InvokeCall[] => invokeMock.mock.calls as InvokeCall[];

function mockBackend(overrides: Partial<Record<string, unknown>> = {}): void {
  invokeMock.mockImplementation((cmd: string) => {
    if (cmd === "resolve_paths") {
      return Promise.resolve({
        root: "/data-root",
        portable: true,
        data: "/data-root/Data",
        projects: "/data-root/Projects",
        presets: "/data-root/Presets",
        mediaCache: "/data-root/MediaCache",
        exportCache: "/data-root/ExportCache",
        logs: "/data-root/Logs",
      });
    }
    if (cmd === "licence_activation_id") return Promise.resolve("ab".repeat(32));
    if (cmd === "verify_licence") {
      if (overrides.verifyLicence instanceof Error) return Promise.reject(overrides.verifyLicence);
      return Promise.resolve({ id: "CHANK-0001", issued: "2026-12-04" });
    }
    if (cmd === "write_text_file") return Promise.resolve(undefined);
    if (cmd === "file_exists") return Promise.resolve(overrides.fileExists === true);
    if (cmd === "read_text_file") return Promise.resolve("CAVL1.saved.token");
    return Promise.reject(new Error(`unexpected invoke ${cmd}`));
  });
}

const TOKEN = "CAVL1.payload.segment";

beforeEach(() => {
  resetEntitlements();
  invokeMock.mockReset();
  mockBackend();
});

describe("licence tokens", () => {
  it("recognises signed licence tokens", async () => {
    const { looksLikeLicenceToken } = await import("../src/licensing/licence");
    expect(looksLikeLicenceToken("CAVL1.abc.def")).toBe(true);
    expect(looksLikeLicenceToken("  CAVL1.abc.def  ")).toBe(true);
    expect(looksLikeLicenceToken("CHANK-1234-5678")).toBe(false);
    expect(looksLikeLicenceToken("")).toBe(false);
  });

  it("shows the one-way activation id for this computer", async () => {
    const { activationId } = await import("../src/licensing/licence");
    expect(await activationId()).toBe("ab".repeat(32));
    expect(calls().some(([cmd]) => cmd === "licence_activation_id")).toBe(true);
  });

  it("a verified token unlocks Premium and is saved for future launches", async () => {
    const { activateLicenceToken } = await import("../src/licensing/licence");
    const result = await activateLicenceToken(TOKEN);
    expect(result).toEqual({ status: "activated", id: "CHANK-0001" });
    // verified in native code...
    expect(calls().some(([cmd]) => cmd === "verify_licence")).toBe(true);
    // ...persisted...
    const written = calls().find(([cmd]) => cmd === "write_text_file");
    expect(written?.[1]).toMatchObject({ contents: TOKEN });
    // ...and only then unlocked
    expect(hasEntitlement("premiumVisualizers")).toBe(true);
    expect(hasEntitlement("watermarkRemoval")).toBe(true);
    expect(getEntitlements().tier).toBe("licensed");
  });

  it("a token for another computer is refused with a customer-facing message", async () => {
    mockBackend({
      verifyLicence: new Error(
        "This licence was issued for a different computer. If you changed devices, email chankarts.official@gmail.com with your new Activation ID and we will transfer your licence.",
      ),
    });
    const { activateLicenceToken } = await import("../src/licensing/licence");
    const result = await activateLicenceToken(TOKEN);
    expect(result.status).toBe("invalid");
    if (result.status === "invalid") {
      expect(result.message).toContain("different computer");
    }
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
    expect(calls().some(([cmd]) => cmd === "write_text_file")).toBe(false);
  });
});

describe("licence persistence across launches", () => {
  it("no saved licence -> stays free", async () => {
    mockBackend({ fileExists: false });
    const { restoreLicence } = await import("../src/licensing/licence");
    expect(await restoreLicence()).toBe("none");
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
    expect(calls().some(([cmd]) => cmd === "verify_licence")).toBe(false);
  });

  it("saved licence is re-verified and restored silently", async () => {
    mockBackend({ fileExists: true });
    const { restoreLicence, licenceRestoredAtStartup } = await import("../src/licensing/licence");
    expect(await restoreLicence()).toBe("restored");
    expect(hasEntitlement("premiumVisualizers")).toBe(true);
    expect(licenceRestoredAtStartup()).toBe(true);
  });

  it("a saved licence that no longer verifies never unlocks", async () => {
    mockBackend({ fileExists: true, verifyLicence: new Error("bad signature") });
    const { restoreLicence } = await import("../src/licensing/licence");
    expect(await restoreLicence()).toBe("invalid");
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
  });
});

describe("checkout activation flow", () => {
  it("a pasted licence token activates immediately", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence(TOKEN);
    expect(result.status).toBe("activated");
    expect(hasEntitlement("premiumVisualizers")).toBe(true);
  });

  it("a broken/shared token is rejected and unlocks nothing", async () => {
    mockBackend({ verifyLicence: new Error("That licence code is not valid") });
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence(TOKEN);
    expect(result.status).toBe("invalid");
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
  });

  it("legacy purchase codes keep the manual verification path", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence("CHANK-1234-5678");
    expect(result.status).toBe("pending-verification");
    if ("message" in result) {
      expect(result.message).toContain("Activation ID");
      expect(result.message).toContain("chankarts.official@gmail.com");
    }
    // a purchase claim alone never unlocks anything
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
  });

  it("too-short codes are still rejected outright", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence("ab");
    expect(result.status).toBe("invalid");
  });
});
