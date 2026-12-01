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

## Licence purchases

The **Go Premium** button (top bar, preset lock badges, Settings →
Licensing) opens a side-by-side Free vs Premium comparison with a **Buy Now**
button that leads to the secure **Razorpay** checkout - one-time purchase,
no subscriptions.

- The Razorpay Payment Link is assigned in one place:
  `src/licensing/checkout.ts` → `PREMIUM_CHECKOUT.razorpayLink`. Until it is
  assigned, the button honestly states that the store opens soon and points
  to support.
- Purchases activate through `activateLicence` (licence code from the
  purchase email), which plugs into the existing entitlement system
  (`src/licensing/entitlements.ts`). A graceful celebration welcomes new
  Premium users.
- No payment is ever simulated and no licence is ever claimed as verified
  when it is not.

Entitlements are enforced centrally in application logic (the export engine
and library), not by hiding interface elements.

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
