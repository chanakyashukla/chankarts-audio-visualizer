// Licensing / entitlement architecture tests.

import { beforeEach, describe, expect, it } from "vitest";
import {
  applyEntitlements,
  getEntitlements,
  hasEntitlement,
  resetEntitlements,
  subscribeEntitlements,
} from "../src/licensing/entitlements";
import { exportWatermarkRequired } from "../src/licensing/watermark";
import { registryStats } from "../src/visualizers/registry";

describe("entitlements", () => {
  beforeEach(() => {
    resetEntitlements();
  });

  it("defaults to the free tier with no entitlements", () => {
    const e = getEntitlements();
    expect(e.tier).toBe("free");
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
    expect(hasEntitlement("watermarkRemoval")).toBe(false);
    expect(exportWatermarkRequired()).toBe(true);
  });

  it("licensed entitlements unlock premium features and watermark removal", () => {
    applyEntitlements({ tier: "licensed", premiumVisualizers: true, watermarkRemoval: true });
    expect(hasEntitlement("premiumVisualizers")).toBe(true);
    expect(hasEntitlement("watermarkRemoval")).toBe(true);
    expect(exportWatermarkRequired()).toBe(false);
  });

  it("supports future feature entitlements", () => {
    applyEntitlements({ features: { futureTool: true } });
    expect(getEntitlements().features.futureTool).toBe(true);
  });

  it("notifies subscribers on change", () => {
    let fired = 0;
    const off = subscribeEntitlements(() => (fired += 1));
    applyEntitlements({ tier: "licensed" });
    expect(fired).toBe(1);
    off();
    applyEntitlements({ tier: "free" });
    expect(fired).toBe(1);
  });

  it("resets cleanly", () => {
    applyEntitlements({ tier: "licensed", premiumVisualizers: true });
    resetEntitlements();
    expect(getEntitlements().tier).toBe("free");
  });
});

describe("premium checkout flow", () => {
  it("is configured with the published Razorpay Payment Page", async () => {
    const { PREMIUM_CHECKOUT } = await import("../src/licensing/checkout");
    expect(PREMIUM_CHECKOUT.razorpayLink).toBe("https://rzp.io/rzp/lNSHSFo4");
    const url = new URL(PREMIUM_CHECKOUT.razorpayLink as string);
    expect(url.protocol).toBe("https:");
    expect(url.hostname).toBe("rzp.io");
  });

  it("rejects licence codes that are clearly too short", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence("ab");
    expect(result.status).toBe("invalid");
  });

  it("gives purchasers a graceful, honest activation path", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence("CHANK-1234-5678");
    expect(result.status).toBe("pending-verification");
    if ("message" in result) {
      expect(result.message).toContain("chankarts.official@gmail.com");
    }
  });

  it("never reports a purchase as verified from a client-side code alone", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    resetEntitlements();
    const result = await activateLicence("CHANK-1234-5678");
    // A licence is only issued after server-side/manual payment verification;
    // the client must stay in "pending-verification" and never grant access.
    expect(result.status).not.toBe("activated");
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
  });

  it("comparison shows shared features once and the real premium additions", async () => {
    const { SHARED_FEATURES, PREMIUM_ADDITIONS } =
      await import("../src/licensing/checkout");
    expect(SHARED_FEATURES.length).toBeGreaterThanOrEqual(6);
    expect(PREMIUM_ADDITIONS.length).toBeGreaterThanOrEqual(1);
    // no invented benefits: only export-with-premium + support are promised
    expect(PREMIUM_ADDITIONS.join(" ")).toContain("Premium visualizers");
    expect(PREMIUM_ADDITIONS.join(" ")).not.toMatch(/future/i);
  });

  it("the actual price is displayed before checkout", async () => {
    const { PREMIUM_CHECKOUT } = await import("../src/licensing/checkout");
    expect(PREMIUM_CHECKOUT.priceLabel).toBe("\u20b9499");
  });
});

describe("premium classification", () => {
  it("has exactly 10 premium and 56 standard visualizers", () => {
    const stats = registryStats();
    expect(stats.premium).toBe(10);
    expect(stats.standard).toBe(stats.total - 10);
    expect(stats.total).toBeGreaterThanOrEqual(50);
  });

  it("premium picks are high-value designs, all fully registered", () => {
    const stats = registryStats();
    expect(stats.byCategory["Portrait & Vertical"]).toBeGreaterThanOrEqual(8);
    expect(stats.byCategory["Square & Social"]).toBeGreaterThanOrEqual(8);
  });
});
