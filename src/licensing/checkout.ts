// Premium checkout configuration and licence activation.
//
// The ChankArts premium model is a ONE-TIME licence purchase processed
// through the published Razorpay Payment Page (INR 499).
//
// ─────────────────────────────────────────────────────────────────────────
//  Payment verification is performed server-side against Razorpay payment
//  data before a licence is ever issued. This client can open the checkout
//  and collect a licence code - it can never verify a payment itself, and
//  it never grants entitlements from a purchase claim alone.
// ─────────────────────────────────────────────────────────────────────────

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
 * Activate a completed purchase by receipt/licence code.
 *
 * A successful payment is verified server-side against Razorpay payment
 * data before a licence is issued; until that automated check ships, every
 * payment is confirmed manually against the Razorpay dashboard and the
 * licence issued by email. This function only validates the code shape and
 * returns an honest status - it never reports a payment as verified and
 * never grants entitlements.
 */
export async function activateLicence(code: string): Promise<ActivationOutcome> {
  const trimmed = code.trim();
  if (trimmed.length < 6) {
    return { status: "invalid", message: "That licence code looks too short - copy it exactly from your purchase email." };
  }
  if (PREMIUM_CHECKOUT.razorpayLink) {
    return {
      status: "pending-verification",
      message:
        "Thank you! Your purchase is being confirmed against the Razorpay payment records - " +
        "your licence is then issued by email and premium access activates once that check " +
        "passes (usually within 24 hours). Need it sooner? Email chankarts.official@gmail.com " +
        "with your code and receipt.",
    };
  }
  return {
    status: "pending-verification",
    message:
      "Thank you for supporting ChankArts! Instant activation opens together with the store - " +
      "until then, email chankarts.official@gmail.com with this code and your receipt and we will " +
      "activate your premium access right away.",
  };
}
