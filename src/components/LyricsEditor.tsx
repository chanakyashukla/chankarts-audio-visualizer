// Lyrics editor: import/paste lyrics, edit lines and word timings, tap-sync,
// and full typography + animation control.

import React, { useState } from "react";
import type { LyricLine, LyricStyleId, LyricWord } from "../types";
import {
  CheckRow,
  Chips,
  ColorField,
  Section,
  SelectField,
  Slider,
} from "../design-system/controls";
import { LYRIC_STYLES, FONT_FAMILIES } from "../lyrics/defaults";
import { parseLRC, parsePlainText, parseSRT, serializeLRC } from "../lyrics/parse";
import { distributeWordTimes, setWordStart } from "../lyrics/timing";
import { useProjectStore } from "../state/project";
import { usePlayerStore } from "../state/player";
import { useAppStore } from "../state/app";
import { askSaveLyricPath, fileNameOf, pickLyricFile, readTextFile, writeTextFile } from "../projects/api";
import { formatTime, uid } from "../utils/format";

export function LyricsEditor(props: {
  selectedLineId: string | null;
  onSelectLine: (id: string | null) => void;
  tapSync: () => void;
}): React.ReactElement {
  const lyrics = useProjectStore((s) => s.lyrics);
  const setLyrics = useProjectStore((s) => s.setLyrics);
  const setTypography = useProjectStore((s) => s.setTypography);
  const setLines = useProjectStore((s) => s.setLines);
  const addLine = useProjectStore((s) => s.addLine);
  const removeLine = useProjectStore((s) => s.removeLine);
  const updateLine = useProjectStore((s) => s.updateLine);
  const moveLine = useProjectStore((s) => s.moveLine);
  const nudgeLineById = useProjectStore((s) => s.nudgeLineById);
  const setLineStartById = useProjectStore((s) => s.setLineStartById);
  const toast = useAppStore((s) => s.toast);
  const seek = usePlayerStore((s) => s.seek);
  const currentTime = usePlayerStore((s) => s.currentTime);

  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [selectedWordIndex, setSelectedWordIndex] = useState<number | null>(null);

  const selected = lyrics.lines.find((l) => l.id === props.selectedLineId) ?? null;

  const onImport = async () => {
    const path = await pickLyricFile();
    if (!path) return;
    try {
      const text = await readTextFile(path);
      const lower = path.toLowerCase();
      let lines: LyricLine[] = [];
      let offsetMs = 0;
      if (lower.endsWith(".lrc")) {
        const parsed = parseLRC(text);
        lines = parsed.lines;
        offsetMs = parsed.offsetMs;
      } else if (lower.endsWith(".srt")) {
        lines = parseSRT(text);
      } else {
        lines = parsePlainText(text);
      }
      if (lines.length === 0) {
        toast("warning", "No lyric lines found in that file");
        return;
      }
      setLines(lines);
      if (offsetMs !== 0) setLyrics({ globalOffset: offsetMs / 1000 });
      toast("success", `Imported ${lines.length} lines from ${fileNameOf(path)}`);
    } catch (e) {
      toast("error", `Import failed: ${String(e)}`);
    }
  };

  const onExport = async () => {
    if (lyrics.lines.length === 0) {
      toast("warning", "Nothing to export");
      return;
    }
    const path = await askSaveLyricPath(`${useProjectStore.getState().name || "lyrics"}`);
    if (!path) return;
    try {
      await writeTextFile(path, serializeLRC(lyrics.lines));
      toast("success", "Lyrics exported");
    } catch (e) {
      toast("error", `Export failed: ${String(e)}`);
    }
  };

  const onPasteSubmit = () => {
    const lines = parsePlainText(pasteText);
    if (lines.length === 0) {
      toast("warning", "Paste some lyric text first");
      return;
    }
    // Space pasted lines 4s apart from zero; tap-sync to fix real timings.
    const placed = lines.map((l, i) => ({ ...l, start: i * 4, end: (i + 1) * 4 }));
    setLines(placed);
    setShowPaste(false);
    setPasteText("");
    toast("success", `Added ${placed.length} lines. Use tap-sync (T) while playing to time them.`);
  };

  const onApplyWordTimes = () => {
    if (!selected) return;
    updateLine(selected.id, { words: distributeWordTimes(selected) });
  };

  const onSetWordStart = (index: number) => {
    if (!selected) return;
    updateLine(selected.id, { words: setWordStart(selected, index, currentTime).words });
  };

  const onSetSelectedWordEnd = () => {
    if (!selected || selectedWordIndex === null) return;
    const words = selected.words.map((w, i) =>
      i === selectedWordIndex ? { ...w, end: Math.max(w.start ?? selected.start, currentTime) } : w,
    );
    updateLine(selected.id, { words });
  };

  const onSetWordColor = (color: string) => {
    if (!selected || selectedWordIndex === null) return;
    const words = selected.words.map((w, i) =>
      i === selectedWordIndex
        ? { ...w, overrides: { ...(w.overrides ?? {}), highlightColor: color } }
        : w,
    );
    updateLine(selected.id, { words });
  };

  const onResetWordStyle = () => {
    if (!selected || selectedWordIndex === null) return;
    const words = selected.words.map((w, i) => {
      if (i !== selectedWordIndex) return w;
      const clean: LyricWord = { text: w.text, start: w.start, end: w.end };
      return clean;
    });
    updateLine(selected.id, { words });
  };

  const toggleLineOverride = (enabled: boolean) => {
    if (!selected) return;
    if (enabled) {
      updateLine(selected.id, { overrides: { ...lyrics.typography } });
    } else {
      updateLine(selected.id, { overrides: undefined });
    }
  };

  return (
    <div className="panel-body scroll-thin" style={{ maxHeight: "100%" }}>
      <div className="row wrap" style={{ marginBottom: 10 }}>
        <button className="btn small" onClick={() => void onImport()}>
          Import LRC / SRT
        </button>
        <button className="btn small ghost" onClick={() => setShowPaste(!showPaste)}>
          Paste lyrics
        </button>
        <button className="btn small ghost" onClick={() => void onExport()}>
          Export LRC
        </button>
        <button
          className="btn small primary"
          onClick={props.tapSync}
          title="Play the track and press T when each line starts"
        >
          ⏱ Tap sync (T)
        </button>
      </div>

      {showPaste ? (
        <div className="field">
          <textarea
            placeholder="Paste complete lyrics here - one line per row…"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn small primary" onClick={onPasteSubmit}>
              Create lyric lines
            </button>
            <button className="btn small ghost" onClick={() => setShowPaste(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <Section title="Presentation style">
        <div className="row wrap" style={{ gap: 6 }}>
          {LYRIC_STYLES.map((style) => (
            <button
              key={style.id}
              className={`chip${lyrics.style === style.id ? " active" : ""}`}
              title={style.description}
              onClick={() => setLyrics({ style: style.id as LyricStyleId })}
            >
              {style.name}
            </button>
          ))}
        </div>
        <div className="hint">
          {LYRIC_STYLES.find((s) => s.id === lyrics.style)?.description}
        </div>
        <div style={{ marginTop: 10 }}>
          <CheckRow
            label="Lyrics visible in preview"
            checked={lyrics.enabled}
            onChange={(v) => setLyrics({ enabled: v })}
          />
        </div>
      </Section>

      <Section title="Global timing">
        <Slider
          label="Global offset"
          value={lyrics.globalOffset}
          min={-15}
          max={15}
          step={0.05}
          unit="s"
          onChange={(v) => setLyrics({ globalOffset: v })}
        />
        <div className="hint">
          Positive values delay every lyric line. Use after importing slightly
          mistimed LRC files.
        </div>
      </Section>

      <Section title="Typography">
        <SelectField
          label="Font family"
          value={lyrics.typography.fontFamily}
          options={FONT_FAMILIES.map((f) => ({ value: f.value, label: f.label }))}
          onChange={(v) => setTypography({ fontFamily: v })}
        />
        <Slider label="Font size" value={lyrics.typography.fontSize} min={18} max={180} step={1} unit="px" onChange={(v) => setTypography({ fontSize: v })} />
        <Slider label="Font weight" value={lyrics.typography.fontWeight} min={100} max={900} step={50} onChange={(v) => setTypography({ fontWeight: v })} />
        <Slider label="Letter spacing" value={lyrics.typography.letterSpacing} min={-0.05} max={0.5} step={0.01} onChange={(v) => setTypography({ letterSpacing: v })} />
        <Slider label="Line spacing" value={lyrics.typography.lineHeight} min={0.8} max={2.4} step={0.05} onChange={(v) => setTypography({ lineHeight: v })} />
        <div className="field">
          <div className="field-label">
            <span>Alignment</span>
          </div>
          <Chips
            options={[
              { value: "left", label: "Left" },
              { value: "center", label: "Centre" },
              { value: "right", label: "Right" },
            ]}
            value={lyrics.typography.align}
            onChange={(v) => setTypography({ align: v as typeof lyrics.typography.align })}
          />
        </div>
        <Slider label="Position X" value={lyrics.typography.posX} min={-0.5} max={0.5} step={0.005} onChange={(v) => setTypography({ posX: v })} />
        <Slider label="Position Y" value={lyrics.typography.posY} min={-0.5} max={0.5} step={0.005} onChange={(v) => setTypography({ posY: v })} />
        <SelectField
          label="Text transform"
          value={lyrics.typography.textTransform}
          options={[
            { value: "none", label: "None" },
            { value: "uppercase", label: "UPPERCASE" },
            { value: "lowercase", label: "lowercase" },
          ]}
          onChange={(v) => setTypography({ textTransform: v as typeof lyrics.typography.textTransform })}
        />
        <ColorField label="Text colour" value={lyrics.typography.textColor} onChange={(v) => setTypography({ textColor: v })} />
        <CheckRow label="Gradient text" checked={lyrics.typography.gradientText} onChange={(v) => setTypography({ gradientText: v })} />
        {lyrics.typography.gradientText ? (
          <ColorField label="Gradient colour 2" value={lyrics.typography.gradientColor2} onChange={(v) => setTypography({ gradientColor2: v })} />
        ) : null}
        <Slider label="Outline" value={lyrics.typography.outline} min={0} max={4} step={0.1} onChange={(v) => setTypography({ outline: v })} />
        {lyrics.typography.outline > 0 ? (
          <ColorField label="Outline colour" value={lyrics.typography.outlineColor} onChange={(v) => setTypography({ outlineColor: v })} />
        ) : null}
        <Slider label="Shadow" value={lyrics.typography.shadow} min={0} max={2} step={0.05} onChange={(v) => setTypography({ shadow: v })} />
        <Slider label="Glow" value={lyrics.typography.glow} min={0} max={1} step={0.01} onChange={(v) => setTypography({ glow: v })} />
        {lyrics.typography.glow > 0 ? (
          <ColorField label="Glow colour" value={lyrics.typography.glowColor} onChange={(v) => setTypography({ glowColor: v })} />
        ) : null}
        <Slider label="Background box" value={lyrics.typography.backgroundBox} min={0} max={1} step={0.01} onChange={(v) => setTypography({ backgroundBox: v })} />
        {lyrics.typography.backgroundBox > 0 ? (
          <ColorField label="Box colour" value={lyrics.typography.backgroundColor} onChange={(v) => setTypography({ backgroundColor: v })} />
        ) : null}
      </Section>

      <Section title="Word & line animation">
        <Slider label="Animation speed" value={lyrics.typography.animationSpeed} min={0.25} max={3} step={0.05} onChange={(v) => setTypography({ animationSpeed: v })} />
        <Slider label="Transition duration" value={lyrics.typography.transitionDuration} min={0.05} max={2} step={0.05} unit="s" onChange={(v) => setTypography({ transitionDuration: v })} />
        <ColorField label="Highlight colour" value={lyrics.typography.highlightColor} onChange={(v) => setTypography({ highlightColor: v })} />
        <SelectField
          label="Highlight mode"
          value={lyrics.typography.highlightMode}
          options={[
            { value: "fill", label: "Fill" },
            { value: "underline", label: "Underline" },
            { value: "glow", label: "Glow" },
            { value: "box", label: "Box" },
          ]}
          onChange={(v) => setTypography({ highlightMode: v as typeof lyrics.typography.highlightMode })}
        />
        <Slider label="Inactive line opacity" value={lyrics.typography.inactiveOpacity} min={0} max={1} step={0.01} onChange={(v) => setTypography({ inactiveOpacity: v })} />
      </Section>

      <Section title="Lyric lines">
        <div className="row" style={{ marginBottom: 8 }}>
          <button className="btn small" onClick={addLine}>
            + Add line
          </button>
          <span className="hint">
            {lyrics.lines.length} lines · click ⏱ to set start at playhead
          </span>
        </div>
        <div className="lyric-list">
          {lyrics.lines.map((line, index) => (
            <div
              key={line.id}
              className={`lyric-row${props.selectedLineId === line.id ? " active" : ""}`}
              onClick={() => {
                props.onSelectLine(line.id);
                setSelectedWordIndex(null);
              }}
            >
              <button
                className="stamp"
                title="Seek to this line"
                onClick={(e) => {
                  e.stopPropagation();
                  seek(line.start);
                }}
              >
                {formatTime(line.start, true)}
              </button>
              <input
                type="text"
                value={line.text}
                onChange={(e) => {
                  const text = e.target.value;
                  updateLine(line.id, {
                    text,
                    words: text.split(/(\s+)/).filter((t) => t.length > 0).map((t) => ({ text: t, start: null, end: null })),
                  });
                }}
              />
              <button
                className="icon-btn"
                title="Set line start at playhead"
                onClick={(e) => {
                  e.stopPropagation();
                  setLineStartById(line.id, currentTime);
                }}
              >
                ⏱
              </button>
              <button
                className="icon-btn"
                title="Nudge −0.1s"
                onClick={(e) => {
                  e.stopPropagation();
                  nudgeLineById(line.id, -0.1);
                }}
              >
                −
              </button>
              <button
                className="icon-btn"
                title="Nudge +0.1s"
                onClick={(e) => {
                  e.stopPropagation();
                  nudgeLineById(line.id, 0.1);
                }}
              >
                +
              </button>
              <button
                className="icon-btn"
                title="Move up"
                onClick={(e) => {
                  e.stopPropagation();
                  moveLine(line.id, -1);
                }}
              >
                ↑
              </button>
              <button
                className="icon-btn"
                title="Move down"
                onClick={(e) => {
                  e.stopPropagation();
                  moveLine(line.id, 1);
                }}
              >
                ↓
              </button>
              <button
                className="icon-btn"
                title="Delete line"
                onClick={(e) => {
                  e.stopPropagation();
                  removeLine(line.id);
                  if (props.selectedLineId === line.id) props.onSelectLine(null);
                }}
              >
                ✕
              </button>
              {index === 0 ? null : null}
            </div>
          ))}
        </div>
      </Section>

      {selected ? (
        <Section title="Selected line">
          <div className="muted" style={{ marginBottom: 8 }}>
            “{selected.text || "(empty)"}” · starts {formatTime(selected.start, true)}
          </div>
          <CheckRow
            label="Custom style for this line"
            checked={Boolean(selected.overrides)}
            onChange={toggleLineOverride}
          />
          {selected.overrides ? (
            <>
              <ColorField
                label="Line text colour"
                value={selected.overrides.textColor ?? lyrics.typography.textColor}
                onChange={(v) => updateLine(selected.id, { overrides: { ...selected.overrides, textColor: v } })}
              />
              <Slider
                label="Line font size"
                value={selected.overrides.fontSize ?? lyrics.typography.fontSize}
                min={18}
                max={180}
                step={1}
                unit="px"
                onChange={(v) => updateLine(selected.id, { overrides: { ...selected.overrides, fontSize: v } })}
              />
            </>
          ) : null}

          <div className="section-title" style={{ marginTop: 12 }}>Words</div>
          <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
            {selected.words.map((w, i) => (
              <button
                key={`${w.text}-${i}`}
                className={`chip${selectedWordIndex === i ? " active" : ""}`}
                onClick={() => setSelectedWordIndex(i)}
                title={`start: ${w.start !== null ? formatTime(w.start, true) : "untimed"}`}
              >
                {w.text.trim() || "␣"}
              </button>
            ))}
          </div>
          <div className="row wrap">
            <button className="btn small ghost" onClick={onApplyWordTimes}>
              Distribute word times
            </button>
            {selectedWordIndex !== null ? (
              <>
                <button className="btn small" onClick={() => onSetWordStart(selectedWordIndex)}>
                  Set word start at playhead
                </button>
                <button className="btn small ghost" onClick={onSetSelectedWordEnd}>
                  Set word end at playhead
                </button>
              </>
            ) : null}
          </div>
          {selectedWordIndex !== null ? (
            <div className="row" style={{ marginTop: 8 }}>
              <div className="grow">
                <ColorField
                  label="Word highlight colour"
                  value={
                    selected.words[selectedWordIndex]?.overrides?.highlightColor ??
                    lyrics.typography.highlightColor
                  }
                  onChange={onSetWordColor}
                />
              </div>
              <button className="btn small ghost" onClick={onResetWordStyle}>
                Reset word style
              </button>
            </div>
          ) : null}
        </Section>
      ) : (
        <div className="hint" style={{ marginTop: 10 }}>
          Select a lyric line to edit its words, timing and per-line style.
        </div>
      )}
    </div>
  );
}

export function createEmptyLine(start: number): LyricLine {
  return {
    id: uid("line"),
    start,
    end: start + 3,
    text: "New lyric line",
    words: [{ text: "New lyric line", start: null, end: null }],
  };
}
