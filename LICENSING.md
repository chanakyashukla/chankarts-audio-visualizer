# Licensing & Editions

## The ChankArts model

ChankArts Audio Visualizer is moving to a **one-time licence purchase**
model. There are no subscriptions and no accounts.

| | Free edition | Licensed edition |
|---|---|---|
| Audio import & playback | ✓ | ✓ |
| Standard visualizers | ✓ | ✓ |
| Premium visualizers (10 designs) | Preview only | ✓ incl. export |
| Artwork Composition Studio | ✓ | ✓ |
| Song title & artist typography | ✓ | ✓ |
| Lyrics Studio | ✓ | ✓ |
| Projects, autosave, portable mode | ✓ | ✓ |
| Full-song MP4 export | ✓ with small ChankArts watermark | ✓ watermark-free |

## What "Premium" means

The one-time Premium licence costs **\u20b9499**. Ten high-value
visualizers are classified as Premium (marked with a ★/🔒 badge in the
library). They are fully implemented and can be previewed
and customized without a licence - only **exporting** a video with a premium
visualizer requires the licence.

Exports are never forced to carry a watermark. A completely optional
overlay watermark (custom text and position) is available in the Overlays
panel for artists who want their brand on the video - it appears in the
preview exactly as it will in the export. The watermark-removal entitlement
remains reserved for future licensing policy but nothing is imposed on
free users.

## Licence purchases & activation

The **Go Premium** button (top bar, preset lock badges, Settings →
Licensing) opens a side-by-side Free vs Premium comparison with a **Buy Now**
button that leads to the secure **Razorpay** checkout (published Payment
Page, one-time ₹499, no subscriptions).

- The Razorpay Payment Page is assigned in one place:
  `src/licensing/checkout.ts` → `PREMIUM_CHECKOUT.razorpayLink`.
- No payment is ever simulated and no licence is ever claimed as verified
  when it is not.

### How a purchase unlocks Premium

1. Customer pays on the Razorpay Payment Page (Buy Now opens it).
2. Customer clicks **"I've completed my purchase"** and notes their
   **Activation ID** (a one-way hash of this computer's hardware id,
   shown in the dialog). It is emailed to support together with the receipt.
3. Owner confirms the payment in the **Razorpay dashboard**, then issues a
   licence token with the offline signing tool:
   ```bash
   node tools/gen-licence.mjs sign --key chankarts-licence-private-key.pem \
        --id CHANK-0001 --machine <customer-activation-id>
   ```
4. The token (`CAVL1...`) is emailed to the customer, who pastes it into
   the same dialog. The app verifies it **offline in native code**
   (Ed25519 signature + machine binding), unlocks Premium, saves it and
   re-verifies it at every launch - the unlock is permanent on that machine.

### Piracy & key-reuse protection

- **Forgery is impossible**: tokens carry an Ed25519 signature; any edit
  (licence id, machine id, tier) invalidates it. Only the owner's private
  key can produce tokens.
- **Sharing is blocked**: each token is bound to the buyer's Activation ID.
  A shared token refuses to activate on any other computer with a clear,
  customer-friendly message (and a device-transfer path via support).
- **Reuse is contained**: one token per machine per licence id; support
  controls how many machines a purchase covers and can re-issue for the
  same licence id after a device change.
- **Offline-safe**: verification needs no account, no server call and no
  telemetry - the product's privacy promise is unchanged.
- Known limit (honest note): no offline scheme can stop a patched binary;
  this design stops the realistic vectors - key sharing, key forgery and
  key generators.

### Owner key management

- The private signing key lives OUTSIDE the repository at
  `ChankArts-Workspace/LICENCE-SIGNING-KEY/` (mode 0600). Keep an offline
  backup; never commit or share it. If it is ever lost or leaked, generate
  a new keypair (`node tools/gen-licence.mjs keygen`) and ship a build with
  the new public key (`src-tauri/src/licensing/mod.rs`).
- Tokens can be self-checked before emailing:
  `node tools/gen-licence.mjs verify --key ... --token CAVL1...`

Entitlements are enforced centrally in application logic (the export engine
and library), not by hiding interface elements. Only the licence
verification module (`src/licensing/licence.ts` + Rust
`src-tauri/src/licensing/`) ever grants them - never UI code.

## Development / QA override

For development and automated testing only, the application honours the
`CAV_DEV_ENTITLEMENTS` environment variable at launch, e.g.:

```bash
CAV_DEV_ENTITLEMENTS=premiumVisualizers,watermarkRemoval ./chankarts-audio-visualizer
```

This override is resolved by the backend and is inert in normal runs -
ordinary users can never enable it from inside the application.

## Third-party components

Our licence covers the ChankArts application only. Bundled third-party
components (FFmpeg encoder, Symphonia decoder, Tauri, React, …) remain under
their own licences - see THIRD_PARTY_NOTICES.md and the in-app
"Legal Notices & Third-Party Licences" section.

© 2026 Chanakya Shukla. All Rights Reserved.
