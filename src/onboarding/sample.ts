// The optional "ChankArts Showcase" sample project.
//
// Everything is generated locally and originally: a synthesized chord-pad
// track (see generate_sample_audio) and a generated artwork card. No third-
// party or personal media is bundled.

import { invoke } from "@tauri-apps/api/core";
import { importAudio, joinPath, writeFileB64, writeTextFile } from "../projects/api";
import { workspacePaths } from "../platform/storage";
import { buildProject, serializeProject, defaultTimeline } from "../projects/serialization";
import { mergeSettings } from "../visualizers/engine/settings";
import { DEFAULT_ARTWORK, DEFAULT_LOGO, DEFAULT_EXPORT } from "../artwork/defaults";
import { DEFAULT_TEXT_COMPOSITION } from "../typography/defaults";
import { DEFAULT_LYRICS_STATE } from "../lyrics/defaults";
import { visualizerById } from "../visualizers/registry";

function makeArtworkPng(): string {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 640;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 640, 640);
    g.addColorStop(0, "#12152a");
    g.addColorStop(0.55, "#2b1b52");
    g.addColorStop(1, "#0b2740");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 640);
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      for (let x = 0; x <= 640; x += 8) {
        const y =
          320 +
          Math.sin(x * 0.012 + i * 1.1) * (60 + i * 22) * Math.sin((x / 640) * Math.PI);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = ["#00e5ff", "#7a5cff", "#ff2d95", "#00ffa3", "#ffb020"][i] + "66";
      ctx.lineWidth = 10 - i * 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 72px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ChankArts", 320, 300);
    ctx.font = "500 30px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText("Showcase", 320, 350);
  }
  return c.toDataURL("image/png").split(",")[1];
}

/** Create (or refresh) the sample project and return its file path. */
export async function createSampleProject(): Promise<string> {
  const paths = await workspacePaths();
  const audioPath = joinPath(paths.mediaCache, "Imported", "chankarts-showcase.wav");
  const artworkPath = joinPath(paths.mediaCache, "Artwork", "chankarts-showcase.png");

  await invoke("generate_sample_audio", { path: audioPath });
  await writeFileB64(artworkPath, makeArtworkPng());

  const imported = await importAudio(audioPath);
  imported.metadata.title = "ChankArts Showcase";
  imported.metadata.artist = "ChankArts Digital Labs";
  imported.coverPath = artworkPath;

  const vis = visualizerById("vinyl-record");
  const project = buildProject(
    {
      audio: imported,
      visualizerId: "vinyl-record",
      settings: mergeSettings(vis?.defaultSettings),
      composition: {
        aspect: "landscape",
        artwork: {
          ...DEFAULT_ARTWORK,
          enabled: true,
          style: "blurred-center",
          imagePath: artworkPath,
          palette: ["#00e5ff", "#7a5cff", "#ff2d95"],
        },
        logo: { ...DEFAULT_LOGO, enabled: true, imagePath: null },
        text: {
          title: { ...DEFAULT_TEXT_COMPOSITION.title, enabled: true, text: "ChankArts Showcase" },
          artist: {
            ...DEFAULT_TEXT_COMPOSITION.artist,
            enabled: true,
            text: "ChankArts Digital Labs",
          },
        },
        export: { ...DEFAULT_EXPORT },
      },
      lyrics: JSON.parse(JSON.stringify(DEFAULT_LYRICS_STATE)),
      timeline: defaultTimeline(),
      customPresets: [],
      favoritePresetIds: [],
      colorThemes: [],
    },
    {
      name: "ChankArts Showcase — Sample Project",
      createdAt: new Date().toISOString(),
      appVersion: "0.4.0",
      sourcePath: audioPath,
      relativePath: null,
      collected: false,
    },
  );

  const projectPath = joinPath(paths.projects, "ChankArts Showcase - Sample Project.cavproj");
  await writeTextFile(projectPath, serializeProject(project));
  return projectPath;
}
