// My Presets screen: saved visualizer presets and colour themes.

import React from "react";
import { useProjectStore } from "../state/project";
import { useAppStore } from "../state/app";
import { visualizerById } from "../visualizers/registry";
import { Section } from "../design-system/controls";
import { drawPresetThumbnail } from "../components/Stage";
import { mergeSettings } from "../visualizers/engine/settings";

export function PresetsScreen(): React.ReactElement {
  const customPresets = useProjectStore((s) => s.customPresets);
  const colorThemes = useProjectStore((s) => s.colorThemes);
  const applyCustomPreset = useProjectStore((s) => s.applyCustomPreset);
  const deleteCustomPreset = useProjectStore((s) => s.deleteCustomPreset);
  const saveCustomPreset = useProjectStore((s) => s.saveCustomPreset);
  const addColorTheme = useProjectStore((s) => s.addColorTheme);
  const deleteColorTheme = useProjectStore((s) => s.deleteColorTheme);
  const settings = useProjectStore((s) => s.settings);
  const patchSettings = useProjectStore((s) => s.patchSettings);
  const toast = useAppStore((s) => s.toast);

  return (
    <div className="screen">
      <div className="row" style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 20 }}>My Presets</h2>
        <div className="grow" />
        <button
          className="btn primary"
          onClick={() => {
            const name = window.prompt("Preset name", "My preset");
            if (name && name.trim()) saveCustomPreset(name.trim());
          }}
        >
          Save current as preset
        </button>
      </div>

      <Section title="Saved visualizer presets">
        {customPresets.length === 0 ? (
          <div className="empty-state">
            <div className="icon">✨</div>
            <h3>Your saved presets will appear here</h3>
            <p>
              Customise a visualizer and save your favourite settings for
              future projects - they stay with you on this drive.
            </p>
            <button
              className="btn primary"
              onClick={() => {
                const name = window.prompt("Preset name", "My preset");
                if (name && name.trim()) saveCustomPreset(name.trim());
              }}
            >
              Save current as preset
            </button>
          </div>
        ) : (
          <div className="grid-3">
            {customPresets.map((preset) => (
              <PresetTile
                key={preset.id}
                id={preset.id}
                name={preset.name}
                baseVisualizerId={preset.baseVisualizerId}
                settings={preset.settings}
                onApply={() => {
                  applyCustomPreset(preset.id);
                  toast("success", `Applied preset "${preset.name}"`);
                }}
                onDelete={async () => {
                  const ok = window.confirm(`Delete preset "${preset.name}"?`);
                  if (ok) deleteCustomPreset(preset.id);
                }}
              />
            ))}
          </div>
        )}
      </Section>

      <Section title="Colour themes">
        {colorThemes.length === 0 ? (
          <div className="empty-state">
            <div className="icon">🎨</div>
            <h3>No colour themes yet</h3>
            <p>
              Save the colours you love as a theme and reuse them across every
              visualizer with one click.
            </p>
            <button
              className="btn primary"
              onClick={() => {
                const name = window.prompt("Theme name", "My theme");
                if (name && name.trim()) {
                  addColorTheme(name.trim(), [settings.color1, settings.color2, settings.color3]);
                }
              }}
            >
              Save current colours
            </button>
          </div>
        ) : (
          <div className="row wrap" style={{ gap: 8 }}>
            {colorThemes.map((theme) => (
              <div key={theme.id} className="card" style={{ padding: 12, minWidth: 190 }}>
                <div className="row">
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 8,
                      background: `linear-gradient(135deg, ${theme.colors.join(", ")})`,
                    }}
                  />
                  <div className="grow">
                    <div className="name">{theme.name}</div>
                    <div className="sub">{theme.colors.join(" · ")}</div>
                  </div>
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <button
                    className="btn small"
                    onClick={() => {
                      patchSettings({
                        color1: theme.colors[0] ?? settings.color1,
                        color2: theme.colors[1] ?? settings.color2,
                        color3: theme.colors[2] ?? settings.color3,
                      });
                      toast("success", `Applied theme "${theme.name}"`);
                    }}
                  >
                    Apply
                  </button>
                  <button
                    className="btn small danger"
                    onClick={() => deleteColorTheme(theme.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
            <button
              className="chip"
              style={{ minHeight: 74 }}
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
        )}
      </Section>
    </div>
  );
}

function PresetTile(props: {
  id: string;
  name: string;
  baseVisualizerId: string;
  settings: Parameters<typeof mergeSettings>[0];
  onApply: () => void;
  onDelete: () => void;
}): React.ReactElement {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    drawPresetThumbnail(canvas, props.baseVisualizerId, mergeSettings(props.settings), 3.1);
  }, [props.id]);
  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <canvas ref={ref} width={320} height={180} style={{ width: "100%", display: "block" }} />
      <div style={{ padding: 12 }}>
        <div className="name">{props.name}</div>
        <div className="sub">{visualizerById(props.baseVisualizerId)?.name ?? props.baseVisualizerId}</div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn small primary" onClick={props.onApply}>
            Apply
          </button>
          <button className="btn small danger" onClick={props.onDelete}>
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
