// Preset browser: thumbnails, categories, aspect filters, search,
// favorites and recents.

import React, { useEffect, useRef, useState } from "react";
import { mergeSettings } from "../visualizers/engine/settings";
import {
  CATEGORIES,
  browseVisualizers,
  visualizerAspects,
  visualizerById,
} from "../visualizers/registry";
import { drawPresetThumbnail } from "./Stage";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import { isPremiumVisualizer } from "../visualizers/registry";
import { hasEntitlement } from "../licensing/entitlements";
import { usePremiumUI } from "../licensing/premium-ui";
import type { Aspect, Visualizer, VisualizerCategory } from "../types";

const ASPECT_FILTERS: { value: Aspect | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "landscape", label: "16:9" },
  { value: "portrait", label: "9:16" },
  { value: "square", label: "1:1" },
];

function thumbSize(v: Visualizer): { w: number; h: number } {
  const aspects = visualizerAspects(v);
  if (aspects.length === 1 && aspects[0] === "portrait") return { w: 180, h: 320 };
  if (aspects.length === 1 && aspects[0] === "square") return { w: 256, h: 256 };
  return { w: 320, h: 180 };
}

function PresetCard(props: {
  visualizer: Visualizer;
  selected: boolean;
  favorite: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
}): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = thumbSize(props.visualizer);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const vis = props.visualizer;
    drawPresetThumbnail(canvas, vis.id, mergeSettings(vis.defaultSettings), 2.4 + (vis.name.length % 7) * 0.35);
    // Thumbnails are static previews - draw once per card.
  }, [props.visualizer.id]);

  const aspects = visualizerAspects(props.visualizer);
  return (
    <div
      className={`preset-card${props.selected ? " selected" : ""}`}
      onClick={props.onSelect}
      title={props.visualizer.description}
    >
      <canvas ref={canvasRef} width={size.w} height={size.h} style={{ height: "auto" }} />
      <div className="aspects">
        {isPremiumVisualizer(props.visualizer) ? (
          <span
            className="aspect-dot"
            style={{
              color: hasEntitlement("premiumVisualizers") ? "var(--success)" : "var(--warning)",
              letterSpacing: 0.8,
              fontWeight: 700,
            }}
            title={
              hasEntitlement("premiumVisualizers")
                ? "Premium visualizer - included in your licence"
                : "Premium visualizer - click to see what Premium unlocks"
            }
            onClick={(e) => {
              e.stopPropagation();
              if (!hasEntitlement("premiumVisualizers")) {
                usePremiumUI.getState().openDialog();
              }
            }}
          >
            {hasEntitlement("premiumVisualizers") ? "★ PREMIUM" : "🔒 PREMIUM"}
          </span>
        ) : null}
        {aspects.map((a) => (
          <span key={a} className="aspect-dot">
            {a === "landscape" ? "16:9" : a === "portrait" ? "9:16" : "1:1"}
          </span>
        ))}
      </div>
      <button
        className={`fav${props.favorite ? " on" : ""}`}
        onClick={(e) => {
          e.stopPropagation();
          props.onToggleFavorite();
        }}
        title={props.favorite ? "Remove from favorites" : "Add to favorites"}
      >
        {props.favorite ? "★" : "☆"}
      </button>
      <div className="info">
        <div className="title">{props.visualizer.name}</div>
        <div className="category">{props.visualizer.category}</div>
      </div>
    </div>
  );
}

export function PresetBrowser(props: {
  query: string;
  setQuery: (q: string) => void;
  category: VisualizerCategory | "all";
  setCategory: (c: VisualizerCategory | "all") => void;
}): React.ReactElement {
  const visualizerId = useProjectStore((s) => s.visualizerId);
  const favorites = useProjectStore((s) => s.favoritePresetIds);
  const toggleFavorite = useProjectStore((s) => s.toggleFavorite);
  const setVisualizerId = useProjectStore((s) => s.setVisualizerId);
  const recentPresetIds = useAppStore((s) => s.recentPresetIds);
  const addRecentPreset = useAppStore((s) => s.addRecentPreset);
  const [aspect, setAspect] = useState<Aspect | "all">("all");

  const select = (id: string) => {
    setVisualizerId(id);
    addRecentPreset(id);
  };

  const filtered = browseVisualizers({
    query: props.query,
    category: props.category,
    aspect,
  });

  const favoritesList = favorites
    .map((id) => visualizerById(id))
    .filter((v): v is Visualizer => v !== null);
  const recentList = recentPresetIds
    .map((id) => visualizerById(id))
    .filter((v): v is Visualizer => v !== null);

  const groups = CATEGORIES.map((cat) => ({
    cat,
    items: filtered.filter((v) => v.category === cat),
  })).filter((g) => g.items.length > 0);

  return (
    <div>
      <div className="row" style={{ marginBottom: 10 }}>
        <input
          type="text"
          placeholder="Search visualizers…"
          value={props.query}
          onChange={(e) => props.setQuery(e.target.value)}
        />
      </div>
      <div className="row wrap" style={{ marginBottom: 8, gap: 6 }}>
        <button
          className={`chip${props.category === "all" ? " active" : ""}`}
          onClick={() => props.setCategory("all")}
        >
          All
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            className={`chip${props.category === cat ? " active" : ""}`}
            onClick={() => props.setCategory(cat)}
          >
            {cat.split(" ")[0]}
          </button>
        ))}
      </div>
      <div className="row wrap" style={{ marginBottom: 12, gap: 6 }}>
        {ASPECT_FILTERS.map((f) => (
          <button
            key={f.value}
            className={`chip${aspect === f.value ? " active" : ""}`}
            onClick={() => setAspect(f.value)}
            title="Filter by composition format"
          >
            {f.label}
          </button>
        ))}
      </div>

      {recentList.length > 0 && props.query === "" && props.category === "all" && aspect === "all" ? (
        <div className="section">
          <div className="section-title">Recently used</div>
          <div className="preset-grid">
            {recentList.slice(0, 4).map((v) => (
              <PresetCard
                key={`recent-${v.id}`}
                visualizer={v}
                selected={visualizerId === v.id}
                favorite={favorites.includes(v.id)}
                onSelect={() => select(v.id)}
                onToggleFavorite={() => toggleFavorite(v.id)}
              />
            ))}
          </div>
        </div>
      ) : null}

      {favoritesList.length > 0 && props.query === "" && props.category === "all" && aspect === "all" ? (
        <div className="section">
          <div className="section-title">Favorites</div>
          <div className="preset-grid">
            {favoritesList.map((v) => (
              <PresetCard
                key={`fav-${v.id}`}
                visualizer={v}
                selected={visualizerId === v.id}
                favorite
                onSelect={() => select(v.id)}
                onToggleFavorite={() => toggleFavorite(v.id)}
              />
            ))}
          </div>
        </div>
      ) : null}

      {groups.map((g) => (
        <div className="section" key={g.cat}>
          <div className="section-title">{g.cat}</div>
          <div className="preset-grid">
            {g.items.map((v) => (
              <PresetCard
                key={v.id}
                visualizer={v}
                selected={visualizerId === v.id}
                favorite={favorites.includes(v.id)}
                onSelect={() => select(v.id)}
                onToggleFavorite={() => toggleFavorite(v.id)}
              />
            ))}
          </div>
        </div>
      ))}

      {filtered.length === 0 ? (
        <div className="muted" style={{ padding: "18px 0" }}>
          No visualizers match these filters.
        </div>
      ) : null}
    </div>
  );
}
