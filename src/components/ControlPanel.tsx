// Control panel: contextual visualizer settings, colour, background,
// overlays and theme management. Every control maps to a real setting.

import React from "react";
import type { ControlSpec, VisualizerSettings } from "../types";
import {
  CheckRow,
  ColorField,
  Section,
  SelectField,
  Slider,
  TextField,
} from "../design-system/controls";
import { visualizerById } from "../visualizers/registry";
import { NEON_PALETTES, paletteColors } from "../utils/color";
import { useProjectStore } from "../state/project";
import { useAppStore } from "../state/app";
import { pickImageFile } from "../projects/api";

function ControlRenderer(props: {
  spec: ControlSpec;
  settings: VisualizerSettings;
  onChange: (patch: Partial<VisualizerSettings>) => void;
}): React.ReactElement | null {
  const { spec, settings } = props;
  const key = spec.key as keyof VisualizerSettings;
  if (spec.kind === "color") {
    return (
      <ColorField
        label={spec.label}
        value={String(settings[key] ?? "#ffffff")}
        onChange={(v) => props.onChange({ [key]: v } as Partial<VisualizerSettings>)}
      />
    );
  }
  if (spec.kind === "select" && spec.options) {
    return (
      <SelectField
        label={spec.label}
        value={String(settings[key] ?? spec.options[0].value)}
        options={spec.options}
        onChange={(v) => props.onChange({ [key]: v } as Partial<VisualizerSettings>)}
      />
    );
  }
  const value = Number(settings[key] ?? 0);
  return (
    <Slider
      label={spec.label}
      value={value}
      min={spec.min}
      max={spec.max}
      step={spec.step}
      unit={spec.unit}
      onChange={(v) => props.onChange({ [key]: v } as Partial<VisualizerSettings>)}
    />
  );
}

const ANCHOR_OPTIONS = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top centre" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom centre" },
  { value: "bottom-right", label: "Bottom right" },
];

const CORNER_OPTIONS = [
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-right", label: "Bottom right" },
  { value: "top-left", label: "Top left" },
  { value: "top-right", label: "Top right" },
];

export function ControlPanel(): React.ReactElement {
  const visualizerId = useProjectStore((s) => s.visualizerId);
  const settings = useProjectStore((s) => s.settings);
  const patchSettings = useProjectStore((s) => s.patchSettings);
  const patchBackground = useProjectStore((s) => s.patchBackground);
  const patchOverlay = useProjectStore((s) => s.patchOverlay);
  const resetSettings = useProjectStore((s) => s.resetSettings);
  const saveCustomPreset = useProjectStore((s) => s.saveCustomPreset);
  const colorThemes = useProjectStore((s) => s.colorThemes);
  const addColorTheme = useProjectStore((s) => s.addColorTheme);
  const deleteColorTheme = useProjectStore((s) => s.deleteColorTheme);
  const toast = useAppStore((s) => s.toast);

  const vis = visualizerById(visualizerId);
  const groups = ["Colour", "Appearance", "Animation"] as const;

  const onSavePreset = () => {
    const name = window.prompt("Preset name", `${vis?.name ?? "Visualizer"} preset`);
    if (name && name.trim()) saveCustomPreset(name.trim());
  };

  const onPickBackgroundImage = async () => {
    const path = await pickImageFile();
    if (path) {
      patchBackground({ type: "image", imagePath: path, imageSource: null });
    }
  };

  return (
    <div>
      <div className="panel-header" style={{ paddingLeft: 0, paddingRight: 0 }}>
        <div>
          <div className="panel-title">Visualizer settings</div>
          <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>{vis?.name ?? "—"}</div>
        </div>
      </div>
      <div className="muted" style={{ marginBottom: 10 }}>
        {vis?.description}
      </div>
      <div className="row" style={{ marginBottom: 6 }}>
        <button className="btn ghost small" onClick={resetSettings} title="Reset this visualizer to its default settings">
          Reset to default
        </button>
        <button className="btn small" onClick={onSavePreset} title="Save the current configuration as a reusable preset">
          Save preset
        </button>
      </div>

      {vis
        ? groups.map((group) => {
            const specs = vis.controls.filter((c) => c.group === group);
            if (specs.length === 0) return null;
            return (
              <Section key={group} title={group}>
                {specs.map((spec) => (
                  <ControlRenderer
                    key={String(spec.key)}
                    spec={spec}
                    settings={settings}
                    onChange={patchSettings}
                  />
                ))}
              </Section>
            );
          })
        : null}

      <Section title="Background">
        <SelectField
          label="Background type"
          value={settings.background.type}
          options={[
            { value: "gradient", label: "Gradient" },
            { value: "solid", label: "Solid colour" },
            { value: "image", label: "Imported image" },
            { value: "artwork", label: "Album artwork" },
            { value: "none", label: "None (transparent)" },
          ]}
          onChange={(v) => patchBackground({ type: v as typeof settings.background.type })}
        />
        {settings.background.type === "solid" ? (
          <ColorField
            label="Background colour"
            value={settings.background.color}
            onChange={(v) => patchBackground({ color: v })}
          />
        ) : null}
        {settings.background.type === "gradient" ? (
          <>
            <ColorField
              label="Gradient from"
              value={settings.background.color}
              onChange={(v) => patchBackground({ color: v })}
            />
            <ColorField
              label="Gradient to"
              value={settings.background.color2}
              onChange={(v) => patchBackground({ color2: v })}
            />
            <Slider
              label="Gradient angle"
              value={settings.background.gradientAngle}
              min={0}
              max={360}
              step={1}
              unit="deg"
              onChange={(v) => patchBackground({ gradientAngle: v })}
            />
          </>
        ) : null}
        {settings.background.type === "image" ? (
          <>
            <button className="btn wide" onClick={() => void onPickBackgroundImage()}>
              {settings.background.imagePath ? "Change background image…" : "Choose background image…"}
            </button>
            {settings.background.imagePath ? (
              <div className="hint">{settings.background.imagePath.split(/[\\/]/).pop()}</div>
            ) : null}
            <Slider
              label="Image blur"
              value={settings.background.blur}
              min={0}
              max={30}
              step={0.5}
              onChange={(v) => patchBackground({ blur: v })}
            />
          </>
        ) : null}
        {settings.background.type !== "none" ? (
          <>
            <Slider
              label="Darken"
              value={settings.background.dim}
              min={0}
              max={1}
              step={0.01}
              onChange={(v) => patchBackground({ dim: v })}
            />
            <Slider
              label="Vignette"
              value={settings.background.vignette}
              min={0}
              max={1}
              step={0.01}
              onChange={(v) => patchBackground({ vignette: v })}
            />
          </>
        ) : null}
      </Section>

      <Section title="Overlays">
        <CheckRow
          label="Show song title"
          checked={settings.overlay.showTitle}
          onChange={(v) => patchOverlay({ showTitle: v })}
        />
        {settings.overlay.showTitle ? (
          <>
            <TextField
              value={settings.overlay.titleText}
              placeholder="Song title"
              onChange={(v) => patchOverlay({ titleText: v })}
            />
            <SelectField
              label="Title position"
              value={settings.overlay.titlePosition}
              options={ANCHOR_OPTIONS}
              onChange={(v) => patchOverlay({ titlePosition: v as typeof settings.overlay.titlePosition })}
            />
          </>
        ) : null}
        <CheckRow
          label="Show artist name"
          checked={settings.overlay.showArtist}
          onChange={(v) => patchOverlay({ showArtist: v })}
        />
        {settings.overlay.showArtist ? (
          <>
            <TextField
              value={settings.overlay.artistText}
              placeholder="Artist"
              onChange={(v) => patchOverlay({ artistText: v })}
            />
            <SelectField
              label="Artist position"
              value={settings.overlay.artistPosition}
              options={ANCHOR_OPTIONS}
              onChange={(v) => patchOverlay({ artistPosition: v as typeof settings.overlay.artistPosition })}
            />
          </>
        ) : null}
        <CheckRow
          label="Show album title"
          checked={settings.overlay.showAlbum}
          onChange={(v) => patchOverlay({ showAlbum: v })}
        />
        {settings.overlay.showAlbum ? (
          <>
            <TextField
              value={settings.overlay.albumText}
              placeholder="Album"
              onChange={(v) => patchOverlay({ albumText: v })}
            />
            <SelectField
              label="Album position"
              value={settings.overlay.albumPosition}
              options={ANCHOR_OPTIONS}
              onChange={(v) => patchOverlay({ albumPosition: v as typeof settings.overlay.albumPosition })}
            />
          </>
        ) : null}
        <CheckRow
          label="Show custom text"
          checked={settings.overlay.showCustomText}
          onChange={(v) => patchOverlay({ showCustomText: v })}
        />
        {settings.overlay.showCustomText ? (
          <>
            <TextField
              value={settings.overlay.customText}
              placeholder="Custom text"
              onChange={(v) => patchOverlay({ customText: v })}
            />
            <SelectField
              label="Custom text position"
              value={settings.overlay.customPosition}
              options={ANCHOR_OPTIONS}
              onChange={(v) => patchOverlay({ customPosition: v as typeof settings.overlay.customPosition })}
            />
          </>
        ) : null}
        <CheckRow
          label="Show artwork"
          checked={settings.overlay.showArtwork}
          onChange={(v) => patchOverlay({ showArtwork: v })}
        />
        {settings.overlay.showArtwork ? (
          <SelectField
            label="Artwork position (left / right)"
            value={settings.overlay.artworkPosition}
            options={CORNER_OPTIONS}
            onChange={(v) => patchOverlay({ artworkPosition: v as typeof settings.overlay.artworkPosition })}
          />
        ) : null}
        <CheckRow
          label="Show watermark"
          checked={settings.overlay.showWatermark}
          onChange={(v) => patchOverlay({ showWatermark: v })}
        />
        {settings.overlay.showWatermark ? (
          <>
            <TextField
              value={settings.overlay.watermarkText}
              placeholder="Watermark text"
              onChange={(v) => patchOverlay({ watermarkText: v })}
            />
            <SelectField
              label="Watermark position"
              value={settings.overlay.watermarkPosition}
              options={ANCHOR_OPTIONS}
              onChange={(v) => patchOverlay({ watermarkPosition: v as typeof settings.overlay.watermarkPosition })}
            />
          </>
        ) : null}
        <div className="hint">
          Each element owns its own position slot - overlays stack cleanly and
          never cover each other. Place your logo from the Branding tab.
        </div>
        <Slider
          label="Overlay font size"
          value={settings.overlay.fontSize}
          min={10}
          max={48}
          step={1}
          unit="px"
          onChange={(v) => patchOverlay({ fontSize: v })}
        />
        <Slider
          label="Overlay opacity"
          value={settings.overlay.opacity}
          min={0.05}
          max={1}
          step={0.01}
          onChange={(v) => patchOverlay({ opacity: v })}
        />
        <ColorField
          label="Overlay text colour"
          value={settings.overlay.textColor}
          onChange={(v) => patchOverlay({ textColor: v })}
        />
      </Section>

      <Section title="Colour themes">
        <div className="row wrap" style={{ gap: 6 }}>
          {colorThemes.map((theme) => (
            <button
              key={theme.id}
              className="chip"
              title={theme.colors.join(", ")}
              onClick={() => {
                patchSettings({
                  color1: theme.colors[0] ?? settings.color1,
                  color2: theme.colors[1] ?? settings.color2,
                  color3: theme.colors[2] ?? settings.color3,
                });
                toast("success", `Applied theme "${theme.name}"`);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                deleteColorTheme(theme.id);
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: `linear-gradient(135deg, ${theme.colors.join(", ")})`,
                  display: "inline-block",
                }}
              />
              {theme.name}
            </button>
          ))}
          <button
            className="chip"
            onClick={() => {
              const name = window.prompt("Theme name", "My theme");
              if (name && name.trim()) {
                addColorTheme(name.trim(), [settings.color1, settings.color2, settings.color3]);
              }
            }}
          >
            + Save current colours
          </button>
        </div>
        <div className="hint">Right-click a theme to delete it.</div>
      </Section>

      <Section title="Neon palettes">
        <div className="row wrap" style={{ gap: 6 }}>
          {Object.entries(NEON_PALETTES).map(([id, palette]) => (
            <button
              key={id}
              className={`chip${settings.neonPalette === id ? " active" : ""}`}
              onClick={() => patchSettings({ colorMode: "neon", neonPalette: id })}
              title={palette.colors.join(", ")}
            >
              {palette.name}
            </button>
          ))}
        </div>
        <div className="hint">
          Palette in use: {paletteColors(settings.neonPalette).join(" · ")}
        </div>
      </Section>
    </div>
  );
}
