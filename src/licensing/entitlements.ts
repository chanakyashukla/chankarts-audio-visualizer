// Centralised entitlement system for the ChankArts licensing model.
//
// The commercial model is a one-time licence purchase (processed in a future
// release). This module is the single enforcement point for feature gating:
//
//   free user        -> standard visualizers, watermarked exports
//   licensed user    -> premium visualizers, watermark removal
//
// There is no payment processing, no licence keys and no simulated purchases
// in this build. A future licence-verification system calls
// `applyEntitlements()` with a verified result - nothing else changes.
//
// For development and automated testing only, a controlled override exists
// (CAV_DEV_ENTITLEMENTS environment variable). It cannot be enabled by
// ordinary users because the override is resolved by the Rust backend at
// startup and ignored otherwise.

export type EntitlementKey = "premiumVisualizers" | "watermarkRemoval";

export interface Entitlements {
  tier: "free" | "licensed";
  premiumVisualizers: boolean;
  watermarkRemoval: boolean;
  /** Future premium features register here. */
  features: Record<string, boolean>;
}

const FREE_ENTITLEMENTS: Entitlements = {
  tier: "free",
  premiumVisualizers: false,
  watermarkRemoval: false,
  features: {},
};

let current: Entitlements = { ...FREE_ENTITLEMENTS, features: {} };
const listeners = new Set<() => void>();

function notify(): void {
  for (const cb of listeners) cb();
}

export function getEntitlements(): Entitlements {
  return current;
}

export function hasEntitlement(key: EntitlementKey): boolean {
  return current[key] === true;
}

export function subscribeEntitlements(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Apply a verified licence result. Called by the (future) licence
 * verification system and by the development override - never by UI code.
 */
export function applyEntitlements(
  partial: Partial<Entitlements>,
): void {
  current = {
    ...current,
    ...partial,
    features: { ...current.features, ...(partial.features ?? {}) },
  };
  notify();
}

export function resetEntitlements(): void {
  current = { ...FREE_ENTITLEMENTS, features: {} };
  notify();
}

/** Human-readable licence status for the About screen. */
export function entitlementsSummary(): string {
  return current.tier === "licensed"
    ? "Licensed - full premium access"
    : "Free edition - standard visualizers";
}
