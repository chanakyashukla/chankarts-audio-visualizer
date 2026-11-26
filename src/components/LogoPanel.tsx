// Branding panel: independent logo/watermark overlay with corner placement.

import React from "react";
import {
  CheckRow,
  Section,
  SelectField,
  Slider,
} from "../design-system/controls";
import { useProjectStore } from "../state/project";
import { useAppStore } from "../state/app";
import { fileNameOf, pickImageFile } from "../projects/api";

export function LogoPanel(): React.ReactElement {
  const logo = useProjectStore((s) => s.composition.logo);
  const patchLogo = useProjectStore((s) => s.patchLogo);
  const setLogoImage = useProjectStore((s) => s.setLogoImage);
  const toast = useAppStore((s) => s.toast);

  const onImport = async () => {
    const path = await pickImageFile();
    if (path) {
      setLogoImage(path);
      toast("success", "Logo set");
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 10 }}>
        <div className="panel-title">Branding & logo</div>
        <div className="muted" style={{ marginTop: 4 }}>
          An independent overlay layer - subtle, consistent in preview and export,
          never baked into other layers.
        </div>
      </div>

      <CheckRow
        label="Enable logo overlay"
        checked={logo.enabled}
        onChange={(v) => patchLogo({ enabled: v })}
      />

      <Section title="Logo image">
        <div className="row wrap">
          <button className="btn small primary" onClick={() => void onImport()}>
            Select logo…
          </button>
          <button
            className="btn small danger"
            onClick={() => setLogoImage(null)}
            disabled={!logo.imagePath}
          >
            Remove
          </button>
        </div>
        <div className="hint">
          {logo.imagePath
            ? `Current: ${fileNameOf(logo.imagePath)} (transparent PNG/WebP recommended)`
            : "No logo selected."}
        </div>
      </Section>

      <Section title="Placement">
        <SelectField
          label="Corner"
          value={logo.corner}
          options={[
            { value: "auto", label: "Auto - avoid overlays (default)" },
            { value: "bottom-right", label: "Bottom right" },
            { value: "bottom-left", label: "Bottom left" },
            { value: "top-right", label: "Top right" },
            { value: "top-left", label: "Top left" },
          ]}
          onChange={(v) => patchLogo({ corner: v as typeof logo.corner })}
        />
        <Slider label="Size" value={logo.size} min={12} max={320} step={1} unit="px" onChange={(v) => patchLogo({ size: v })} />
        <Slider label="Safe margin" value={logo.margin} min={0} max={160} step={1} unit="px" onChange={(v) => patchLogo({ margin: v })} />
        <Slider label="Opacity" value={logo.opacity} min={0} max={1} step={0.01} onChange={(v) => patchLogo({ opacity: v })} />
        <Slider label="Shadow" value={logo.shadow} min={0} max={2} step={0.01} onChange={(v) => patchLogo({ shadow: v })} />
        <Slider label="Glow" value={logo.glow} min={0} max={2} step={0.01} onChange={(v) => patchLogo({ glow: v })} />
        <div className="hint">
          With &quot;Auto&quot;, the logo moves to the corner least used by
          overlays so it never covers text or artwork. The logo keeps its
          original aspect ratio and scales with the output
          resolution, so it looks identical at 1080p and 480p.
        </div>
      </Section>
    </div>
  );
}
