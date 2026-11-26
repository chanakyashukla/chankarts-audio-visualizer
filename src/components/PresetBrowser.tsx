// Preset browser: thumbnails, categories, search, favorites and recents.

import React, { useEffect, useRef } from "react";
import { mergeSettings } from "../visualizers/engine/settings";
import {
  CATEGORIES,
  searchVisualizers,
  visualizerById,
} from "../visualizers/registry";
import { drawPresetThumbnail } from "./Stage";
import { useAppStore } from "../state/app";
import { useProjectStore } from "../state/project";
import type { Visualizer, VisualizerCategory } from "../types";

function PresetCard(props: {
  visualizer: Visualizer;
  selected: boolean;
  favorite: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
}): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const vis = props.visualizer;
    drawPresetThumbnail(canvas, vis.id, mergeSettings(vis.defaultSettings), 2.4 + (vis.name.length % 7) * 0.35);
    // Thumbnails are static previews - draw once per card.
  }, [props.visualizer.id]);

  return (
    <div
      className={`preset-card${props.selected ? " selected" : ""}`}
      onClick={props.onSelect}
      title={props.visualizer.description}
    >
      <canvas ref={canvasRef} width={320} height={180} />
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

  const select = (id: string) => {
    setVisualizerId(id);
    addRecentPreset(id);
  };

  const filtered =
    props.category === "all"
      ? searchVisualizers(props.query)
      : searchVisualizers(props.query).filter((v) => v.category === props.category);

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
      <div className="row wrap" style={{ marginBottom: 12, gap: 6 }}>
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

      {recentList.length > 0 && props.query === "" && props.category === "all" ? (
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

      {favoritesList.length > 0 && props.query === "" && props.category === "all" ? (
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
          No visualizers match “{props.query}”.
        </div>
      ) : null}
    </div>
  );
}
