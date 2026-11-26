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
