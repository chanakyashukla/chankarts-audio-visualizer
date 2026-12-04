// Premium licence activation and persistence.
//
// A licence is a signed, machine-bound token (created offline by the owner
// with tools/gen-licence.mjs after confirming the payment in the Razorpay
// dashboard). Verification runs in the Rust backend (Ed25519 signature +
// hardware binding) - this module only orchestrates: verify -> save ->
// apply entitlements. It can never grant premium without a valid token.

import { invoke } from "@tauri-apps/api/core";
import { applyEntitlements } from "./entitlements";
import { fileExists, joinPath, readTextFile, writeTextFile } from "../projects/api";
import { workspacePaths } from "../platform/storage";

export interface VerifiedLicenceInfo {
  id: string;
  issued: string;
}

export type LicenceAction =
  | { status: "activated"; id: string }
  | { status: "invalid"; message: string };

/** Tokens are self-describing; anything else goes to the manual path. */
export function looksLikeLicenceToken(code: string): boolean {
  return code.trim().startsWith("CAVL1.");
}

/** One-way activation id for THIS computer (shown in Go Premium). */
export async function activationId(): Promise<string> {
  return invoke<string>("licence_activation_id");
}

async function licenceFilePath(): Promise<string> {
  const paths = await workspacePaths();
  return joinPath(paths.data, "licence.chankarts-licence");
}

function applyPremium(): void {
  applyEntitlements({
    tier: "licensed",
    premiumVisualizers: true,
    watermarkRemoval: true,
  });
}

/**
 * Verify a licence token against this machine (offline, in native code),
 * persist it and unlock Premium. Returns a customer-facing error when the
 * token is invalid or was issued for a different computer.
 */
export async function activateLicenceToken(token: string): Promise<LicenceAction> {
  const trimmed = token.trim();
  try {
    const verified = await invoke<VerifiedLicenceInfo>("verify_licence", { token: trimmed });
    await writeTextFile(await licenceFilePath(), trimmed);
    applyPremium();
    return { status: "activated", id: verified.id };
  } catch (e) {
    return { status: "invalid", message: typeof e === "string" ? e : String(e) };
  }
}

let restoredAtStartup = false;

/** True once a saved licence was restored at startup (not a fresh activation -
 *  the welcome celebration must not play on every launch). */
export function licenceRestoredAtStartup(): boolean {
  return restoredAtStartup;
}

/**
 * Re-verify the saved licence at startup so the unlock persists across
 * restarts - without ever trusting the file blindly (signature + machine
 * binding are checked again on this machine).
 */
export async function restoreLicence(): Promise<"none" | "restored" | "invalid"> {
  try {
    const path = await licenceFilePath();
    if (!(await fileExists(path))) return "none";
    const token = (await readTextFile(path)).trim();
    await invoke("verify_licence", { token });
    applyPremium();
    restoredAtStartup = true;
    return "restored";
  } catch {
    return "invalid";
  }
}
