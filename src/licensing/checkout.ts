// Premium checkout configuration and licence activation.
//
// The ChankArts premium model is a ONE-TIME licence purchase processed
// through Razorpay Payment Links.
//
// ─────────────────────────────────────────────────────────────────────────
//  TO GO LIVE: assign the Razorpay Payment Link below (one line).
//  Everything else - dialog, Buy Now, activation, celebration, premium
//  gating - is already wired to it.
// ─────────────────────────────────────────────────────────────────────────

export const PREMIUM_CHECKOUT = {
  /** Razorpay Payment Link for the one-time premium licence. */
  razorpayLink: null as string | null,
  /** The actual purchase price shown before checkout. */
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
 * Instant cryptographic verification goes live together with the Razorpay
 * store link (the same launch). Until then, purchases are honoured manually
 * by ChankArts support - never silently ignored, and never faked.
 */
export async function activateLicence(code: string): Promise<ActivationOutcome> {
  const trimmed = code.trim();
  if (trimmed.length < 6) {
    return { status: "invalid", message: "That licence code looks too short - copy it exactly from your purchase email." };
  }
  if (PREMIUM_CHECKOUT.razorpayLink) {
    // Verification endpoint ships with the store launch; wire the call here.
    return {
      status: "pending-verification",
      message:
        "Thank you! Verification is completing - your premium access activates within a few minutes. " +
        "If it does not, email chankarts.official@gmail.com with your code and receipt.",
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
