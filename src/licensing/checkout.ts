// Premium checkout configuration and licence activation.
//
// The ChankArts premium model is a ONE-TIME licence purchase processed
// through the published Razorpay Payment Page (INR 499).
//
// ─────────────────────────────────────────────────────────────────────────
//  Payment verification is performed against Razorpay payment data before a
//  licence token is ever issued (manually via the dashboard until the
//  automated check ships). Tokens are signed + machine-bound and verified
//  offline by the Rust backend - this client can open the checkout and
//  activate a real token, but it can never verify a payment or forge one.
// ─────────────────────────────────────────────────────────────────────────

import { activateLicenceToken, looksLikeLicenceToken } from "./licence";

export const PREMIUM_CHECKOUT = {
  /** Published Razorpay Payment Page for the one-time premium licence. */
  razorpayLink: "https://rzp.io/rzp/lNSHSFo4" as string | null,
  /** The actual purchase price shown before checkout (matches the page). */
  priceLabel: "\u20b9499",
  currencyNote: "One-time purchase \u00b7 no subscriptions \u00b7 yours forever",
};

/** Everything both editions share - presented once, no repetition. */
export const SHARED_FEATURES: string[] = [
  "All 66 visualizers, each fully previewable",
  "Artwork Composition Studio (10 composition styles)",
  "Song title & artist typography",
  "Lyrics Studio with timeline editor",
  "Full-song MP4 video export up to 1080p",
  "Live Performance Mode",
  "Projects, presets & colour themes",
  "Fully offline - no accounts, no telemetry",
];

/** What the one-time Premium licence actually adds. */
export const PREMIUM_ADDITIONS: string[] = [
  "Export videos using the 10 Premium visualizers",
  "Priority email support",
];

export type CheckoutOutcome =
  | { status: "opened" }
  | { status: "link-pending" }
  | { status: "error"; message: string };

/** Open the Razorpay checkout (payment link) in the system browser. */
export async function openCheckout(): Promise<CheckoutOutcome> {
  const link = PREMIUM_CHECKOUT.razorpayLink;
  if (!link) return { status: "link-pending" };
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("reveal_url", { url: link });
    return { status: "opened" };
  } catch (e) {
    // Fallback: open in the default browser via a temporary anchor.
    try {
      window.open(link, "_blank", "noopener");
      return { status: "opened" };
    } catch {
      return { status: "error", message: String(e) };
    }
  }
}

export type ActivationOutcome =
  | { status: "activated" }
  | { status: "pending-verification"; message: string }
  | { status: "invalid"; message: string };

/**
 * Activate a completed purchase.
 *
 * A signed licence token (CAVL1...) is verified against this machine and
 * unlocks Premium immediately and permanently. Any other code follows the
 * manual path: the payment is confirmed against the Razorpay dashboard and
 * the licence token is then issued by email. A payment is never treated as
 * verified from a client-side action alone.
 */
export async function activateLicence(code: string): Promise<ActivationOutcome> {
  const trimmed = code.trim();
  if (looksLikeLicenceToken(trimmed)) {
    const result = await activateLicenceToken(trimmed);
    return result.status === "activated"
      ? { status: "activated" }
      : { status: "invalid", message: result.message };
  }
  if (trimmed.length < 6) {
    return { status: "invalid", message: "That licence code looks too short - copy it exactly from your purchase email." };
  }
  return {
    status: "pending-verification",
    message:
      "Thank you for supporting ChankArts! Your payment will be confirmed against the Razorpay " +
      "records and we will email your personal licence code - paste it here to unlock Premium. " +
      "Include your Activation ID (shown below) in your email to chankarts.official@gmail.com.",
  };
}
