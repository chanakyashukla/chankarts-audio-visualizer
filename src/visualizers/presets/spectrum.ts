// Category A - Spectrum & Equalizer visualizers.

import type { AnalysisFrame, RenderEnv, Visualizer, VisualizerSettings } from "../../types";
import { clamp, fillFor } from "../../utils/color";
import {
  COLOR_CONTROLS,
  controlsFor,
} from "../engine/settings";
import {
  activeColors,
  alpha,
  applyCommonTransform,
  applyGlow,
  barValues,
  colorAt,
  hash01,
  roundedRectPath,
} from "../engine/helpers";

const APPEARANCE = controlsFor([
  "barCount",
  "barSpacing",
  "glow",
  "strokeWidth",
  "radius",
  "scale",
  "posX",
  "posY",
  "rotation",
  "opacity",
]);
const ANIMATION = controlsFor([
  "speed",
  "rotationSpeed",
  "motionIntensity",
  "smoothness",
  "bassSensitivity",
  "midSensitivity",
  "trebleSensitivity",
  "beatResponse",
]);

/* 1. Classic Spectrum Bars ---------------------------------------------- */

const classicBars: Visualizer = {
  id: "classic-spectrum-bars",
  name: "Classic Spectrum Bars",
  category: "Spectrum & Equalizer",
  description:
    "The timeless equalizer: rounded bars rising from a baseline with floor reflection and glow.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    barCount: 64,
    barSpacing: 2,
    glow: 0.6,
  },
  render(
    ctx: CanvasRenderingContext2D,
    frame: AnalysisFrame,
    settings: VisualizerSettings,
    env: RenderEnv,
  ): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(8, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const totalW = w * 0.86;
    const barW = (totalW - settings.barSpacing * (n - 1)) / n;
    const baseY = h * 0.22;
    const maxH = h * 0.52 * (1 + env.beat * 0.06 * settings.beatResponse);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const bh = Math.max(barW * 0.5, v * maxH);
      const x = -totalW / 2 + i * (barW + settings.barSpacing);
      const y = baseY - bh;
      const t = i / (n - 1);
      const rect = { x, y, w: barW, h: bh };
      const fill = fillFor(
        ctx,
        settings.colorMode,
        activeColors(settings),
        rect,
        settings.gradientAngle,
        t,
      );
      const restore = applyGlow(ctx, settings, colorAt(settings, t));
      ctx.fillStyle = fill;
      roundedRectPath(ctx, x, y, barW, bh, Math.min(barW / 2, 6));
      ctx.fill();
      // reflection
      ctx.globalAlpha = 0.18;
      roundedRectPath(ctx, x, baseY + 2, barW, bh * 0.45, Math.min(barW / 2, 6));
      ctx.fill();
      ctx.globalAlpha = 1;
      restore();
    }
    // baseline
    ctx.fillStyle = alpha(colorAt(settings, 0.5), 0.35);
    ctx.fillRect(-totalW / 2, baseY, totalW, 1.5);
    ctx.restore();
  },
};

/* 2. Mirrored Spectrum --------------------------------------------------- */

const mirroredSpectrum: Visualizer = {
  id: "mirrored-spectrum",
  name: "Mirrored Spectrum",
  category: "Spectrum & Equalizer",
  description:
    "Spectrum mirrored across a glowing centre line - bars bloom upward and downward in two colours.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "solid",
    color1: "#00ffa3",
    color2: "#ff2d95",
    barCount: 80,
    barSpacing: 1,
    glow: 0.5,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(8, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const totalW = w * 0.9;
    const barW = (totalW - settings.barSpacing * (n - 1)) / n;
    const up = h * 0.33;
    const down = h * 0.27;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const x = -totalW / 2 + i * (barW + settings.barSpacing);
      const t = i / (n - 1);
      const hu = v * up * (1 + env.beat * 0.05 * settings.beatResponse);
      const hd = v * down;
      const restore = applyGlow(ctx, settings, colorAt(settings, t));
      ctx.fillStyle = alpha(settings.color1, 0.95);
      ctx.fillRect(x, -hu, barW, hu);
      ctx.fillStyle = alpha(settings.color2, 0.85);
      ctx.fillRect(x, 0, barW, hd);
      restore();
    }
    const lineGrad = ctx.createLinearGradient(-totalW / 2, 0, totalW / 2, 0);
    lineGrad.addColorStop(0, alpha(settings.color1, 0));
    lineGrad.addColorStop(0.5, alpha(settings.color1, 0.9));
    lineGrad.addColorStop(1, alpha(settings.color2, 0));
    ctx.fillStyle = lineGrad;
    ctx.fillRect(-totalW / 2, -1.5, totalW, 3);
    ctx.restore();
  },
};

/* 3. Circular Radial Spectrum -------------------------------------------- */

const circularRadial: Visualizer = {
  id: "circular-radial-spectrum",
  name: "Circular Radial Spectrum",
  category: "Spectrum & Equalizer",
  description:
    "Bars radiate from a pulsing core circle while the whole ring turns with the music.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "rainbow",
    radius: 0.22,
    barCount: 120,
    glow: 0.55,
    rotationSpeed: 0.18,
    strokeWidth: 3,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(16, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const r = settings.radius * Math.min(w, h);
    const len = Math.min(w, h) * 0.2;
    const rot = env.time * settings.rotationSpeed;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.rotate(rot);
    ctx.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = values[i];
      const inner = r;
      const outer = r + v * len * (1 + env.beat * 0.12 * settings.beatResponse);
      const t = i / n;
      const restore = applyGlow(ctx, settings, colorAt(settings, t));
      ctx.strokeStyle = colorAt(settings, t);
      ctx.lineWidth = settings.strokeWidth;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      ctx.stroke();
      restore();
    }
    // pulsing core
    const coreR = r * (0.72 + frame.bass * settings.bassSensitivity * 0.22 + env.beat * 0.06 * settings.beatResponse);
    const grad = ctx.createRadialGradient(0, 0, coreR * 0.1, 0, 0, coreR);
    grad.addColorStop(0, alpha(settings.color1, 0.5));
    grad.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = alpha(settings.color2, 0.8);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  },
};

/* 4. Dual Ring Spectrum --------------------------------------------------- */

const dualRing: Visualizer = {
  id: "dual-ring-spectrum",
  name: "Dual Ring Spectrum",
  category: "Spectrum & Equalizer",
  description:
    "Two counter-rotating rings: bass drives the outer ring outward, treble drives the inner ring inward.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#7a5cff",
    color2: "#00e5ff",
    radius: 0.24,
    barCount: 96,
    rotationSpeed: 0.3,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(16, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const base = settings.radius * Math.min(w, h);
    const amp = Math.min(w, h) * 0.16;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.lineCap = "round";

    // outer ring (bass-weighted, clockwise)
    ctx.rotate(env.time * settings.rotationSpeed * 0.5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = clamp(values[i] * (0.6 + frame.bass * settings.bassSensitivity), 0, 1.2);
      const r0 = base * 1.18;
      const r1 = r0 + v * amp;
      ctx.strokeStyle = alpha(settings.color2, 0.9);
      ctx.lineWidth = settings.strokeWidth * 1.1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    // inner ring (treble-weighted, counter-clockwise)
    ctx.rotate(-env.time * settings.rotationSpeed * 1.4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = clamp(values[n - 1 - i] * (0.6 + frame.treble * settings.trebleSensitivity), 0, 1.2);
      const r0 = base * 0.82;
      const r1 = r0 - v * amp * 0.8;
      const restore = applyGlow(ctx, settings, settings.color1);
      ctx.strokeStyle = alpha(settings.color1, 0.9);
      ctx.lineWidth = settings.strokeWidth;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
      restore();
    }
    // ring outlines
    ctx.strokeStyle = alpha(settings.color1, 0.25);
    ctx.lineWidth = 1;
    for (const r of [base * 0.82, base * 1.18]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* 5. Frequency Mountain --------------------------------------------------- */

interface MountainState {
  layers: number[][];
}

const frequencyMountain: Visualizer = {
  id: "frequency-mountain",
  name: "Frequency Mountain",
  category: "Spectrum & Equalizer",
  description:
    "Three overlapping mountain ridges drift across the horizon, each layer driven by a different frequency band.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#12203f",
    color2: "#00e5ff",
    color3: "#7a5cff",
    barCount: 48,
    glow: 0.35,
  },
  createState(): MountainState {
    return { layers: [[], [], []] };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as MountainState;
    const w = env.width;
    const h = env.height;
    const n = Math.max(16, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const layerColors = [settings.color1, settings.color2, settings.color3];
    const drifts = [0.35, 0.62, 1.0];
    const scales = [0.42, 0.3, 0.2];

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let layer = 0; layer < 3; layer++) {
      const samples: number[] = [];
      for (let i = 0; i <= n; i++) {
        const idx = (i + Math.floor(env.time * drifts[layer] * 8 * settings.speed)) % n;
        const v = values[(idx + n) % n];
        // emphasize the frequency region for this layer
        const emphasis =
          layer === 0
            ? 0.5 + frame.bass * settings.bassSensitivity
            : layer === 1
              ? 0.5 + frame.mid * settings.midSensitivity
              : 0.5 + frame.treble * settings.trebleSensitivity;
        samples.push(v * scales[layer] * h * emphasis * 2);
      }
      state.layers[layer] = samples;
      const baseY = h * 0.34 - layer * h * 0.02;
      const stepX = w / n;
      const grad = ctx.createLinearGradient(0, baseY - h * 0.4, 0, baseY);
      grad.addColorStop(0, alpha(layerColors[layer], layer === 0 ? 0.95 : 0.7));
      grad.addColorStop(1, alpha(layerColors[layer], 0.12));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-w / 2, baseY);
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + i * stepX;
        const y = baseY - samples[i];
        if (i === 0) ctx.lineTo(x, y);
        else {
          const px = -w / 2 + (i - 1) * stepX;
          const py = baseY - samples[i - 1];
          ctx.quadraticCurveTo(px + stepX / 2, py, x, y);
        }
      }
      ctx.lineTo(w / 2, baseY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },
};

/* 6. Dot Matrix Spectrum --------------------------------------------------- */

const dotMatrix: Visualizer = {
  id: "dot-matrix-spectrum",
  name: "Dot Matrix Spectrum",
  category: "Spectrum & Equalizer",
  description:
    "A rising matrix of glowing dots: each column lights up row by row with the music, top dots brightest.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "rainbow",
    barCount: 40,
    glow: 0.4,
    speed: 0.6,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const cols = Math.max(12, Math.min(96, Math.round(settings.barCount)));
    const rows = 22;
    const values = barValues(frame, settings, cols);
    const cellW = (w * 0.88) / cols;
    const cellH = (h * 0.62) / rows;
    const size = Math.min(cellW, cellH) * 0.62;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let c = 0; c < cols; c++) {
      const v = values[c];
      const lit = v * rows;
      for (let r = 0; r < rows; r++) {
        const level = clamp(lit - r, 0, 1);
        if (level <= 0.02) continue;
        const x = -w * 0.44 + c * cellW + cellW / 2;
        const y = h * 0.31 - r * cellH - cellH / 2;
        const t = c / (cols - 1);
        const flicker = 0.9 + 0.1 * hash01(c * 31 + r * 7 + Math.floor(env.time * 3));
        const a = level * flicker;
        const color = colorAt(settings, t);
        const isTop = r === Math.floor(lit) - 1 || level >= 0.98;
        if (isTop && settings.glow > 0.01) {
          const restore = applyGlow(ctx, settings, color);
          ctx.fillStyle = alpha(color, Math.min(1, a));
          ctx.beginPath();
          ctx.arc(x, y, size * 0.62, 0, Math.PI * 2);
          ctx.fill();
          restore();
        } else {
          ctx.fillStyle = alpha(color, a * 0.85);
          ctx.beginPath();
          ctx.arc(x, y, size * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  },
};

export const SPECTRUM_VISUALIZERS: Visualizer[] = [
  classicBars,
  mirroredSpectrum,
  circularRadial,
  dualRing,
  frequencyMountain,
  dotMatrix,
];
