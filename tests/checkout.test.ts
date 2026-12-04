// Razorpay checkout wiring: the published Payment Page URL, the displayed
// price, Buy Now opening the system browser - and the guarantee that the
// checkout flow never touches licensing entitlements.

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

const RAZORPAY_URL = "https://rzp.io/rzp/lNSHSFo4";

beforeEach(() => {
  resetEntitlements();
  invokeMock.mockReset();
});

describe("razorpay payment page configuration", () => {
  it("points Buy Now at the published Razorpay Payment Page", async () => {
    const { PREMIUM_CHECKOUT } = await import("../src/licensing/checkout");
    expect(PREMIUM_CHECKOUT.razorpayLink).toBe(RAZORPAY_URL);
  });

  it("uses an https razorpay.io URL", async () => {
    const { PREMIUM_CHECKOUT } = await import("../src/licensing/checkout");
    const url = new URL(PREMIUM_CHECKOUT.razorpayLink as string);
    expect(url.protocol).toBe("https:");
    expect(url.hostname).toBe("rzp.io");
  });

  it("displays the same price as the published page: ₹499 one-time", async () => {
    const { PREMIUM_CHECKOUT } = await import("../src/licensing/checkout");
    expect(PREMIUM_CHECKOUT.priceLabel).toBe("₹499");
    expect(PREMIUM_CHECKOUT.priceLabel).toContain("499");
    expect(PREMIUM_CHECKOUT.currencyNote).toContain("One-time");
    // one-time licence - no recurring billing wording anywhere
    expect(PREMIUM_CHECKOUT.currencyNote).toContain("no subscriptions");
    expect(PREMIUM_CHECKOUT.currencyNote).not.toMatch(/per month|per year|\/mo|\/yr|monthly|yearly/i);
  });
});

describe("buy now", () => {
  it("opens the published Razorpay URL in the system browser", async () => {
    invokeMock.mockResolvedValue(undefined);
    const { openCheckout } = await import("../src/licensing/checkout");
    const result = await openCheckout();
    expect(result.status).toBe("opened");
    expect(invokeMock).toHaveBeenCalledWith("reveal_url", { url: RAZORPAY_URL });
  });

  it("falls back to the default browser if the native opener fails", async () => {
    invokeMock.mockRejectedValue(new Error("no opener"));
    const openSpy = vi.fn();
    const g = globalThis as { window?: unknown };
    const previous = g.window;
    g.window = { open: openSpy };
    try {
      const { openCheckout } = await import("../src/licensing/checkout");
      const result = await openCheckout();
      expect(result.status).toBe("opened");
      expect(openSpy).toHaveBeenCalledWith(RAZORPAY_URL, "_blank", "noopener");
    } finally {
      g.window = previous;
    }
  });

  it("does not modify licensing entitlements", async () => {
    invokeMock.mockResolvedValue(undefined);
    const { openCheckout } = await import("../src/licensing/checkout");
    const before = { ...getEntitlements() };
    await openCheckout();
    expect(getEntitlements()).toEqual(before);
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
  });
});

describe("licence activation (unchanged behaviour)", () => {
  it("rejects clearly-too-short codes", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence("ab");
    expect(result.status).toBe("invalid");
  });

  it("accepts a well-formed code as pending verification - never as verified", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence("CHANK-1234-5678");
    expect(result.status).toBe("pending-verification");
    expect(result.status).not.toBe("activated");
  });

  it("does not grant entitlements from a purchase claim alone", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    await activateLicence("CHANK-1234-5678");
    expect(hasEntitlement("premiumVisualizers")).toBe(false);
    expect(getEntitlements().tier).toBe("free");
  });

  it("points customers at support for manual payment confirmation", async () => {
    const { activateLicence } = await import("../src/licensing/checkout");
    const result = await activateLicence("CHANK-1234-5678");
    if ("message" in result) {
      expect(result.message).toContain("Razorpay");
      expect(result.message).toContain("chankarts.official@gmail.com");
    }
  });
});
