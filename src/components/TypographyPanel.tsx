// Typography Studio panel: song title + artist text with independent styling,
// drag-to-position support, per-aspect layouts and fit-to-frame actions.

import React from "react";
import type { Aspect, TextElement } from "../types";
import {
  CheckRow,
  Chips,
  ColorField,
  Section,
  SelectField,
  Slider,
  TextField,
} from "../design-system/controls";
import { TITLE_FONTS } from "../typography/defaults";
import { isElementClipped, measureElementRect, type TextKind } from "../typography/render";
import { useProjectStore } from "../state/project";

const NOMINAL: Record<Aspect, [number, number]> = {
  landscape: [1920, 1080],
  portrait: [1080, 1920],
  square: [1080, 1080],
};

export function TypographyPanel(props: {
  textEditMode: boolean;
  setTextEditMode: (v: boolean) => void;
}): React.ReactElement {
  const composition = useProjectStore((s) => s.composition);
  const patchTextElement = useProjectStore((s) => s.patchTextElement);
  const patchTextLayout = useProjectStore((s) => s.patchTextLayout);
  const fitAllTextToFrame = useProjectStore((s) => s.fitAllTextToFrame);
  const [kind, setKind] = React.useState<TextKind>("title");

  const aspect = composition.aspect;
  const el = composition.text[kind];
  const layout = el.layouts[aspect];
  const [w, h] = NOMINAL[aspect];

  const clipped: Record<Aspect, boolean> = {
    landscape: isElementClipped(el, ...NOMINAL.landscape, "landscape"),
    portrait: isElementClipped(el, ...NOMINAL.portrait, "portrait"),
    square: isElementClipped(el, ...NOMINAL.square, "square"),
  };
  const hasClipping = clipped.landscape || clipped.portrait || clipped.square;

  const patch = (p: Partial<TextElement>) => patchTextElement(kind, p);

  return (
    <div>
      <div style={{ marginBottom: 10 }}>
        <div className="panel-title">Song title & artist</div>
        <div className="muted" style={{ marginTop: 4 }}>
          Professional typography with independent styling and safe placement
          for every aspect ratio.
        </div>
      </div>

      <div className="row" style={{ gap: 6, marginBottom: 12 }}>
        <button
          className={`chip${kind === "title" ? " active" : ""}`}
          onClick={() => setKind("title")}
        >
          Song title
        </button>
        <button
          className={`chip${kind === "artist" ? " active" : ""}`}
          onClick={() => setKind("artist")}
        >
          Artist name
        </button>
        <div className="grow" />
        <button
          className={`chip${props.textEditMode ? " active" : ""}`}
          onClick={() => props.setTextEditMode(!props.textEditMode)}
          title="Drag text directly on the preview canvas"
        >
          {props.textEditMode ? "✓ Drag on preview" : "Drag on preview"}
        </button>
      </div>

      <CheckRow
        label={`Show ${kind === "title" ? "song title" : "artist name"}`}
        checked={el.enabled}
        onChange={(v) => patch({ enabled: v })}
      />
      <TextField
        value={el.text}
        placeholder={kind === "title" ? "Song title" : "Artist name"}
        onChange={(v) => patch({ text: v })}
      />

      <Section title="Font & style">
        <SelectField
          label="Font family"
          value={el.fontFamily}
          options={TITLE_FONTS.map((f) => ({ value: f.value, label: f.label }))}
          onChange={(v) => patch({ fontFamily: v })}
        />
        <Slider label="Font size" value={el.fontSize} min={12} max={280} step={1} unit="px" onChange={(v) => patch({ fontSize: v })} />
        <Slider label="Font weight" value={el.fontWeight} min={100} max={900} step={50} onChange={(v) => patch({ fontWeight: v })} />
        <CheckRow label="Italic" checked={el.italic} onChange={(v) => patch({ italic: v })} />
        <ColorField label="Text colour" value={el.color} onChange={(v) => patch({ color: v })} />
        <Slider label="Letter spacing" value={el.letterSpacing} min={-0.1} max={0.8} step={0.01} onChange={(v) => patch({ letterSpacing: v })} />
        <Slider label="Line spacing" value={el.lineHeight} min={0.7} max={2.4} step={0.05} onChange={(v) => patch({ lineHeight: v })} />
        <div className="field">
          <div className="field-label"><span>Text alignment</span></div>
          <Chips
            options={[
              { value: "left", label: "Left" },
              { value: "center", label: "Centre" },
              { value: "right", label: "Right" },
            ]}
            value={el.align}
            onChange={(v) => patch({ align: v as TextElement["align"] })}
          />
        </div>
        <SelectField
          label="Text transform"
          value={el.transform}
          options={[
            { value: "none", label: "None" },
            { value: "uppercase", label: "UPPERCASE" },
            { value: "lowercase", label: "lowercase" },
          ]}
          onChange={(v) => patch({ transform: v as TextElement["transform"] })}
        />
      </Section>

      <Section title="Effects">
        <Slider label="Outline" value={el.outline} min={0} max={8} step={0.1} onChange={(v) => patch({ outline: v })} />
        {el.outline > 0 ? (
          <ColorField label="Outline colour" value={el.outlineColor} onChange={(v) => patch({ outlineColor: v })} />
        ) : null}
        <Slider label="Shadow" value={el.shadow} min={0} max={2} step={0.01} onChange={(v) => patch({ shadow: v })} />
        <ColorField label="Shadow colour" value={el.shadowColor} onChange={(v) => patch({ shadowColor: v })} />
        <Slider label="Glow" value={el.glow} min={0} max={2} step={0.01} onChange={(v) => patch({ glow: v })} />
        <ColorField label="Glow colour" value={el.glowColor} onChange={(v) => patch({ glowColor: v })} />
        <Slider label="Background panel" value={el.backgroundPanel} min={0} max={1} step={0.01} onChange={(v) => patch({ backgroundPanel: v })} />
        {el.backgroundPanel > 0 ? (
          <ColorField label="Panel colour" value={el.backgroundColor} onChange={(v) => patch({ backgroundColor: v })} />
        ) : null}
      </Section>

      <Section title="Size & wrapping">
        <Slider label="Maximum text width" value={el.maxWidth} min={0.15} max={1} step={0.01} onChange={(v) => patch({ maxWidth: v })} />
        <CheckRow label="Wrap long text" checked={el.wrap} onChange={(v) => patch({ wrap: v })} />
      </Section>

      <Section title={`Position (${aspect === "landscape" ? "16:9" : aspect === "portrait" ? "9:16" : "1:1"} layout)`}>
        <div className="hint" style={{ marginTop: -4, marginBottom: 8 }}>
          Each aspect ratio keeps its own placement - switching formats never
          throws text out of frame.
        </div>
        <Slider label="Position X" value={layout.x} min={-0.5} max={0.5} step={0.005} onChange={(v) => patchTextLayout(kind, { x: v })} />
        <Slider label="Position Y" value={layout.y} min={-0.5} max={0.5} step={0.005} onChange={(v) => patchTextLayout(kind, { y: v })} />
        <Slider label="Scale" value={layout.scale} min={0.15} max={2.5} step={0.01} onChange={(v) => patchTextLayout(kind, { scale: v })} />
        <div className="row wrap" style={{ gap: 6 }}>
          <button className="btn small ghost" onClick={() => patchTextLayout(kind, { x: 0 })}>
            Centre horizontally
          </button>
          <button className="btn small ghost" onClick={() => patchTextLayout(kind, { y: 0 })}>
            Centre vertically
          </button>
          <button
            className="btn small ghost"
            onClick={() => {
              patchTextElement(kind, { enabled: el.enabled });
              patchTextLayout(kind, { x: 0, y: kind === "title" ? -0.14 : 0.1, scale: 1 });
            }}
          >
            Reset position
          </button>
        </div>
      </Section>

      <Section title="Safe area">
        {hasClipping ? (
          <div className="hint" style={{ color: "var(--warning)", marginBottom: 8 }}>
            ⚠ Text is clipped in:{" "}
            {(["landscape", "portrait", "square"] as Aspect[])
              .filter((a) => clipped[a])
              .map((a) => (a === "landscape" ? "16:9" : a === "portrait" ? "9:16" : "1:1"))
              .join(", ")}
            . Use “Fit All Text to Frame” or adjust that layout.
          </div>
        ) : (
          <div className="hint" style={{ marginBottom: 8 }}>
            ✓ All text sits inside the safe area for every aspect ratio.
          </div>
        )}
        <button className="btn small primary wide" onClick={fitAllTextToFrame}>
          Fit All Text to Frame
        </button>
        <div className="hint">
          Recomputes title and artist placement and scale for 16:9, 9:16 and
          1:1 so nothing is ever clipped (measured box:{" "}
          {Math.round(measureElementRect(el, w, h, aspect)?.w ?? 0)} ×{" "}
          {Math.round(measureElementRect(el, w, h, aspect)?.h ?? 0)} px at{" "}
          {w}×{h}).
        </div>
      </Section>
    </div>
  );
}
