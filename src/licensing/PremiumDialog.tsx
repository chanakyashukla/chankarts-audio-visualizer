// The "Go Premium" experience: side-by-side Free vs Premium comparison,
// Razorpay-ready Buy Now, purchase activation and the premium celebration.

import React, { useState } from "react";
import {
  PREMIUM_CHECKOUT,
  PREMIUM_ADDITIONS,
  SHARED_FEATURES,
  activateLicence,
  openCheckout,
} from "./checkout";
import { usePremiumUI } from "./premium-ui";
import { hasEntitlement } from "./entitlements";
import { activationId } from "./licence";

export function PremiumDialog(): React.ReactElement | null {
  const open = usePremiumUI((s) => s.dialogOpen);
  const close = usePremiumUI((s) => s.closeDialog);
  const showCelebration = usePremiumUI((s) => s.showCelebration);
  const [buyState, setBuyState] = useState<"idle" | "opened" | "link-pending" | "error">("idle");
  const [buyMessage, setBuyMessage] = useState("");
  const [showActivate, setShowActivate] = useState(false);
  const [code, setCode] = useState("");
  const [activateMessage, setActivateMessage] = useState("");
  const [activationIdValue, setActivationIdValue] = useState("");
  const licensed = hasEntitlement("premiumVisualizers");

  React.useEffect(() => {
    if (showActivate && !activationIdValue) {
      void activationId().then(setActivationIdValue, () => setActivationIdValue(""));
    }
  }, [showActivate, activationIdValue]);

  if (!open) return null;

  const onBuy = async () => {
    const result = await openCheckout();
    setBuyState(result.status === "opened" ? "opened" : result.status);
    setBuyMessage(
      result.status === "opened"
        ? "Checkout opened in your browser - complete the payment there, then return here and choose “I've completed my purchase”."
        : result.status === "link-pending"
          ? "The ChankArts store opens very soon - the one-click purchase will be live here the moment it does. Until then, email chankarts.official@gmail.com and we will set you up personally."
          : `Something went wrong opening the checkout: ${"message" in result ? result.message : ""}`,
    );
    if (result.status === "opened") setShowActivate(true);
  };

  const onActivate = async () => {
    const result = await activateLicence(code);
    setActivateMessage(result.status === "activated" ? "" : result.message);
    if (result.status === "activated") {
      // Entitlements were applied by the licence verification module.
      close();
      showCelebration();
    }
  };

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal premium-modal" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn premium-close" onClick={close} title="Close">
          ✕
        </button>

        <div className="premium-hero">
          <div className="premium-star">★</div>
          <h1>ChankArts Premium</h1>
          <p className="premium-tagline">
            One licence. Every visualizer. Yours forever.
          </p>
        </div>

        <div className="premium-compare">
          <div className="premium-col">
            <div className="premium-col-head">Included in every edition</div>
            {SHARED_FEATURES.map((f) => (
              <div key={f} className="premium-row">
                <span className="premium-mark">✓</span>
                <span>{f}</span>
              </div>
            ))}
          </div>
          <div className="premium-col premium-col-paid">
            <div className="premium-col-head">
              Premium adds <span className="premium-badge-mini">★</span>
            </div>
            {PREMIUM_ADDITIONS.map((f) => (
              <div key={f} className="premium-row">
                <span className="premium-mark premium-mark-hot">★</span>
                <span>{f}</span>
              </div>
            ))}
            <div className="premium-row" style={{ marginTop: 6 }}>
              <span className="premium-mark premium-mark-hot">★</span>
              <span>{PREMIUM_CHECKOUT.currencyNote}</span>
            </div>
          </div>
        </div>

        {licensed ? (
          <div className="premium-activated">
            ✓ Your Premium licence is active - enjoy every visualizer.
          </div>
        ) : (
          <>
            <div className="premium-buy">
              <div>
                <div className="premium-price">
                  {PREMIUM_CHECKOUT.priceLabel}
                  <span className="premium-note" style={{ marginLeft: 8 }}>
                    one-time
                  </span>
                </div>
                <div className="premium-note">{PREMIUM_CHECKOUT.currencyNote}</div>
              </div>
              <button className="btn primary premium-buy-btn" onClick={() => void onBuy()}>
                Buy Now
              </button>
              <button
                className="btn ghost"
                onClick={() => setShowActivate((v) => !v)}
                title="Already bought? Enter your licence code"
              >
                I&apos;ve completed my purchase
              </button>
            </div>

            {buyMessage ? (
              <div className={`premium-msg ${buyState === "error" ? "warn" : ""}`}>{buyMessage}</div>
            ) : null}

            {showActivate ? (
              <div className="premium-activate">
                <div className="field-label">
                  <span>Your Activation ID (include it in your purchase email)</span>
                </div>
                <div className="row">
                  <input
                    type="text"
                    readOnly
                    value={activationIdValue || "…"}
                    onFocus={(e) => e.currentTarget.select()}
                    title="Every computer has a unique Activation ID - licences are issued for it"
                  />
                </div>
                <div className="hint">
                  Your licence is issued for this computer only - that is what
                  stops a shared code from unlocking other machines. Changed
                  devices? Email us and we transfer your licence.
                </div>
                <div className="field-label">
                  <span>Licence code from your purchase email</span>
                </div>
                <div className="row">
                  <input
                    type="text"
                    value={code}
                    placeholder="CAVL1... (paste the licence code we emailed you)"
                    onChange={(e) => setCode(e.target.value)}
                  />
                  <button className="btn primary" onClick={() => void onActivate()}>
                    Activate
                  </button>
                </div>
                {activateMessage ? <div className="premium-msg">{activateMessage}</div> : null}
              </div>
            ) : null}
          </>
        )}

        <div className="premium-foot">
          Secure payment by Razorpay · Support: chankarts.official@gmail.com ·
          Made in India 🇮🇳
        </div>
      </div>
    </div>
  );
}

/** The graceful "you are premium" moment, shown when a licence activates. */
export function PremiumCelebration(): React.ReactElement | null {
  const visible = usePremiumUI((s) => s.celebrationVisible);
  const hide = usePremiumUI((s) => s.hideCelebration);
  if (!visible) return null;
  return (
    <div className="premium-celebration" onClick={hide}>
      <div className="premium-celebration-card">
        <div className="premium-star premium-star-big">★</div>
        <h1>Welcome to ChankArts Premium</h1>
        <p className="premium-tagline">Your studio just got bigger.</p>
        <p className="premium-thanks">
          Thank you for believing in independent craft software - proudly
          made in India 🇮🇳. All 66 visualizers are now yours, with every
          export unlocked. Create something unforgettable.
        </p>
        <button className="btn primary" onClick={hide}>
          Start Creating
        </button>
      </div>
    </div>
  );
}
