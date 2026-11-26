// Artwork Composition Studio panel: import, crop, effects, blending and the
// ten composition styles.

import React from "react";
import type { ArtworkSettings, BlendMode } from "../types";
import {
  CheckRow,
  Chips,
  ColorField,
  Section,
  SelectField,
  Slider,
} from "../design-system/controls";
import { ARTWORK_STYLES, BLEND_MODES } from "../artwork/defaults";
import { extractPalette } from "../artwork/palette";
import { useProjectStore } from "../state/project";
import { useAppStore } from "../state/app";
import { fileNameOf, pickImageFile } from "../projects/api";

export function ArtworkPanel(): React.ReactElement {
  const artwork = useProjectStore((s) => s.composition.artwork);
  const patchArtwork = useProjectStore((s) => s.patchArtwork);
  const setArtworkImage = useProjectStore((s) => s.setArtworkImage);
  const applyArtworkPalette = useProjectStore((s) => s.applyArtworkPalette);
  const audio = useProjectStore((s) => s.audio);
  const toast = useAppStore((s) => s.toast);

  const onImport = async () => {
    const path = await pickImageFile();
    if (path) {
      await setArtworkImage(path);
      toast("success", "Artwork imported");
    }
  };

  const onUseEmbedded = async () => {
    if (!audio?.coverPath) {
      toast("warning", "No embedded artwork detected for this track");
      return;
    }
    await setArtworkImage(audio.coverPath);
    toast("success", "Using embedded album artwork");
  };

  const onRefreshPalette = async () => {
    if (!artwork.imagePath) return;
    try {
      const palette = await extractPalette(artwork.imagePath);
      patchArtwork({ palette });
      toast("success", `Extracted ${palette.length} colours`);
    } catch (e) {
      toast("error", `Palette extraction failed: ${String(e)}`);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 10 }}>
        <div className="panel-title">Artwork composition</div>
        <div className="muted" style={{ marginTop: 4 }}>
          Combine album artwork with the visualizer as one designed composition.
        </div>
      </div>

      <CheckRow
        label="Enable artwork composition"
        checked={artwork.enabled}
        onChange={(v) => patchArtwork({ enabled: v })}
      />

      <Section title="Image">
        <div className="row wrap">
          <button className="btn small primary" onClick={() => void onImport()}>
            Import artwork…
          </button>
          <button
            className="btn small"
            onClick={() => void onUseEmbedded()}
            disabled={!audio?.coverPath}
            title={audio?.coverPath ? "Use the cover embedded in the audio file" : "No embedded artwork found"}
          >
            Use embedded artwork
          </button>
          <button
            className="btn small danger"
            onClick={() => void setArtworkImage(null)}
            disabled={!artwork.imagePath}
          >
            Remove
          </button>
        </div>
        <div className="hint">
          {artwork.imagePath ? `Current: ${fileNameOf(artwork.imagePath)}` : "No artwork selected (a placeholder is shown)."}
        </div>
      </Section>

      <Section title="Composition style">
        <div className="row wrap" style={{ gap: 6 }}>
          {ARTWORK_STYLES.map((style) => (
            <button
              key={style.id}
              className={`chip${artwork.style === style.id ? " active" : ""}`}
              title={style.description}
              onClick={() => patchArtwork({ style: style.id })}
            >
              {style.name}
            </button>
          ))}
        </div>
        <div className="hint">
          {ARTWORK_STYLES.find((s) => s.id === artwork.style)?.description}
        </div>
      </Section>

      <Section title="Transform">
        <Slider label="Scale" value={artwork.scale} min={0.05} max={2} step={0.01} onChange={(v) => patchArtwork({ scale: v })} />
        <Slider label="Position X" value={artwork.posX} min={-0.5} max={0.5} step={0.005} onChange={(v) => patchArtwork({ posX: v })} />
        <Slider label="Position Y" value={artwork.posY} min={-0.5} max={0.5} step={0.005} onChange={(v) => patchArtwork({ posY: v })} />
        <Slider label="Rotation" value={artwork.rotation} min={-180} max={180} step={1} unit="deg" onChange={(v) => patchArtwork({ rotation: v })} />
        <Slider label="Crop zoom" value={artwork.cropZoom} min={1} max={4} step={0.02} onChange={(v) => patchArtwork({ cropZoom: v })} />
        <Slider label="Crop offset X" value={artwork.cropX} min={-1} max={1} step={0.01} onChange={(v) => patchArtwork({ cropX: v })} />
        <Slider label="Crop offset Y" value={artwork.cropY} min={-1} max={1} step={0.01} onChange={(v) => patchArtwork({ cropY: v })} />
      </Section>

      <Section title="Shape & effects">
        <CheckRow label="Circular mask" checked={artwork.circularMask} onChange={(v) => patchArtwork({ circularMask: v })} />
        <Slider label="Rounded corners" value={artwork.cornerRadius} min={0} max={0.5} step={0.01} onChange={(v) => patchArtwork({ cornerRadius: v })} />
        <Slider label="Border" value={artwork.border} min={0} max={40} step={0.5} unit="px" onChange={(v) => patchArtwork({ border: v })} />
        {artwork.border > 0 ? (
          <ColorField label="Border colour" value={artwork.borderColor} onChange={(v) => patchArtwork({ borderColor: v })} />
        ) : null}
        <Slider label="Shadow" value={artwork.shadow} min={0} max={2} step={0.01} onChange={(v) => patchArtwork({ shadow: v })} />
        <Slider label="Glow" value={artwork.glow} min={0} max={2} step={0.01} onChange={(v) => patchArtwork({ glow: v })} />
        <Slider label="Image blur" value={artwork.blur} min={0} max={30} step={0.5} onChange={(v) => patchArtwork({ blur: v })} />
        <Slider label="Opacity" value={artwork.opacity} min={0} max={1} step={0.01} onChange={(v) => patchArtwork({ opacity: v })} />
      </Section>

      <Section title="Environment & blending">
        <SelectField
          label="Blend mode"
          value={artwork.blend}
          options={BLEND_MODES.map((b) => ({ value: b.value, label: b.label }))}
          onChange={(v) => patchArtwork({ blend: v as BlendMode })}
        />
        <Slider label="Background dim" value={artwork.backgroundDim} min={0} max={1} step={0.01} onChange={(v) => patchArtwork({ backgroundDim: v })} />
        <Slider label="Background blur" value={artwork.backgroundBlur} min={0} max={40} step={0.5} onChange={(v) => patchArtwork({ backgroundBlur: v })} />
        <Slider label="Parallax depth" value={artwork.parallax} min={0} max={1} step={0.01} onChange={(v) => patchArtwork({ parallax: v })} />
        <CheckRow label="Audio-reactive movement" checked={artwork.audioReactive} onChange={(v) => patchArtwork({ audioReactive: v })} />
      </Section>

      <Section title="Artwork palette">
        <div className="row" style={{ gap: 6, marginBottom: 8 }}>
          {artwork.palette.length === 0 ? (
            <span className="muted">No palette extracted yet.</span>
          ) : (
            artwork.palette.map((color) => (
              <span
                key={color}
                title={color}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 6,
                  background: color,
                  border: "1px solid var(--border)",
                  display: "inline-block",
                }}
              />
            ))
          )}
        </div>
        <div className="row">
          <button className="btn small ghost" onClick={() => void onRefreshPalette()} disabled={!artwork.imagePath}>
            Extract colours
          </button>
          <button className="btn small" onClick={applyArtworkPalette} disabled={artwork.palette.length === 0}>
            Use as visualizer colours
          </button>
        </div>
      </Section>
    </div>
  );
}

export function artSettingsOf(raw: unknown): ArtworkSettings {
  void raw;
  return useProjectStore.getState().composition.artwork;
}
