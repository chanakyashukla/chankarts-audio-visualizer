// Square (1:1) compositions - designed for social posts and artwork cards.
// Centre-focused, symmetrical layouts that belong in a square frame.

import type { Visualizer } from "../../types";
import { SIMPLE_COLOR_CONTROLS, controlsFor } from "../engine/settings";
import {
  alpha,
  applyCommonTransform,
  barValues,
  colorAt,
  hash01,
  roundedRectPath,
  waveValues,
} from "../engine/helpers";

const MOTION = controlsFor([
  "glow",
  "bloom",
  "strokeWidth",
  "barCount",
  "radius",
  "scale",
  "posX",
  "posY",
  "rotation",
  "opacity",
  "speed",
  "rotationSpeed",
  "particleSpeed",
  "motionIntensity",
  "bassSensitivity",
  "midSensitivity",
  "trebleSensitivity",
  "beatResponse",
]);

/* S1. Symmetrical Radial Sound Structure --------------------------------------- */

const radialStructure: Visualizer = {
  id: "square-radial-structure",
  name: "Symmetrical Radial Structure",
  category: "Square & Social",
  description:
    "An eight-fold mirrored sound mandala: every quadrant reflects the others perfectly.",
  aspects: ["square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "rainbow",
    barCount: 96,
    radius: 0.16,
    rotationSpeed: 0.12,
    glow: 0.5,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = 24;
    const values = barValues(frame, settings, n);
    const R = settings.radius * Math.min(w, h);
    const amp = Math.min(w, h) * 0.26;
    const rot = env.time * settings.rotationSpeed;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let octant = 0; octant < 8; octant++) {
      ctx.save();
      ctx.rotate((octant / 8) * Math.PI * 2 + rot);
      if (octant % 2 === 1) ctx.scale(1, -1);
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1)) * (Math.PI / 4);
        const v = values[i];
        const r0 = R;
        const r1 = R + v * amp * (1 + env.beat * 0.1 * settings.beatResponse);
        ctx.strokeStyle = alpha(colorAt(settings, i / n), 0.75);
        ctx.lineWidth = settings.strokeWidth;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }
    // core diamond
    const core = R * (0.9 + frame.bass * settings.bassSensitivity * 0.3);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const x = Math.cos(a) * core;
      const y = Math.sin(a) * core;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = alpha(settings.color1, 0.2);
    ctx.fill();
    ctx.strokeStyle = alpha(settings.color2, 0.8);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  },
};

/* S2. Circular Frequency Display ------------------------------------------------ */

const frequencyCompass: Visualizer = {
  id: "square-circular-display",
  name: "Circular Frequency Display",
  category: "Square & Social",
  description:
    "A precision frequency compass: labelled rings, sweeping needle and dual-band dial.",
  aspects: ["square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    radius: 0.3,
    barCount: 72,
    glow: 0.45,
    rotationSpeed: 0.3,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const R = settings.radius * minDim;
    const n = Math.max(32, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // dial rings + tick marks
    for (let ring = 1; ring <= 3; ring++) {
      ctx.strokeStyle = alpha(settings.color1, 0.18 + ring * 0.08);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.5 + ring * 0.22), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const major = i % 4 === 0;
      const r0 = R * (major ? 1.12 : 1.16);
      const r1 = R * 1.2;
      ctx.strokeStyle = alpha(settings.color1, major ? 0.6 : 0.28);
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // radial spectrum inside the dial
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const v = values[i];
      const r0 = R * 0.52;
      const r1 = r0 + v * R * 0.58;
      ctx.strokeStyle = alpha(colorAt(settings, i / n), 0.5 + v * 0.5);
      ctx.lineWidth = (R / n) * 1.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // sweeping needle (mid energy)
    const sweep = env.time * settings.rotationSpeed;
    const needleLen = R * (0.9 + frame.mid * settings.midSensitivity * 0.35);
    ctx.save();
    ctx.rotate(sweep);
    const grad = ctx.createLinearGradient(0, 0, needleLen, 0);
    grad.addColorStop(0, alpha(settings.color2, 0.9));
    grad.addColorStop(1, alpha(settings.color2, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, -minDim * 0.006, needleLen, minDim * 0.012);
    ctx.restore();

    // centre readout
    ctx.fillStyle = alpha(settings.color1, 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = alpha(settings.color1, 0.95);
    ctx.font = `700 ${minDim * 0.05}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${Math.round(frame.energy * 100)}`, 0, -minDim * 0.012);
    ctx.font = `500 ${minDim * 0.022}px ui-monospace, monospace`;
    ctx.fillStyle = alpha(settings.color2, 0.8);
    ctx.fillText("ENERGY", 0, minDim * 0.032);
    ctx.restore();
  },
};

/* S3. Square Geometric Spectrum Field -------------------------------------------- */

const squareField: Visualizer = {
  id: "square-geometric-field",
  name: "Square Geometric Spectrum Field",
  category: "Square & Social",
  description:
    "A grid of squares inhales and exhales with the bands - brutalist geometry in motion.",
  aspects: ["square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#12203f",
    color2: "#00e5ff",
    barCount: 12,
    glow: 0.35,
    beatResponse: 1,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const grid = Math.max(5, Math.min(14, Math.round(settings.barCount)));
    const values = barValues(frame, settings, grid * grid);
    const cell = (Math.min(w, h) * 0.86) / grid;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const v = values[r * grid + c];
        const x = -((grid * cell) / 2) + c * cell;
        const y = -((grid * cell) / 2) + r * cell;
        const inset = cell * 0.5 * (1 - v * (0.55 + env.beat * 0.12 * settings.beatResponse));
        ctx.fillStyle = alpha(colorAt(settings, v), 0.2 + v * 0.7);
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2);
        if (v > 0.72) {
          ctx.strokeStyle = alpha("#ffffff", (v - 0.72) * 2.2);
          ctx.lineWidth = 1.4;
          ctx.strokeRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2);
        }
      }
    }
    ctx.restore();
  },
};

/* S4. Centre-Focused Album Art --------------------------------------------------- */

const squareCenterArt: Visualizer = {
  id: "square-center-art",
  name: "Square Centre Art",
  category: "Square & Social",
  description:
    "The album cover as a centred card with corner energy arcs and a clean square rhythm strip.",
  aspects: ["square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#00e5ff",
    color2: "#7a5cff",
    color3: "#ff2d95",
    glow: 0.5,
    barCount: 32,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const art = env.media.artwork;
    const size = minDim * 0.56 * settings.scale;
    const pulse = 1 + env.beat * 0.03 * settings.beatResponse;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // corner energy arcs
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * Math.PI * 2 + env.time * settings.rotationSpeed * 0.5;
      ctx.strokeStyle = alpha(colorAt(settings, i / 3), 0.25 + frame.energy * 0.4);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, minDim * 0.44, a0, a0 + 0.7 + frame.mid * settings.midSensitivity * 0.5);
      ctx.stroke();
    }

    // artwork card
    const s = size * pulse;
    if (art && art.complete && art.naturalWidth > 0) {
      ctx.save();
      ctx.shadowColor = alpha(settings.color1, 0.5);
      ctx.shadowBlur = 38 * settings.glow;
      roundedRectPath(ctx, -s / 2, -s / 2, s, s, s * 0.045);
      ctx.clip();
      ctx.drawImage(art, -s / 2, -s / 2, s, s);
      ctx.restore();
    } else {
      const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
      grad.addColorStop(0, alpha(settings.color1, 0.55));
      grad.addColorStop(1, alpha(settings.color2, 0.3));
      ctx.fillStyle = grad;
      roundedRectPath(ctx, -s / 2, -s / 2, s, s, s * 0.045);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.font = `${s * 0.18}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♪", 0, 0);
    }
    ctx.strokeStyle = alpha(settings.color2, 0.65);
    ctx.lineWidth = 2;
    roundedRectPath(ctx, -s / 2, -s / 2, s, s, s * 0.045);
    ctx.stroke();

    // rhythm strip along the bottom edge
    const n = Math.max(16, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const totalW = minDim * 0.82;
    const barW = totalW / n;
    const baseY = minDim * 0.385;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      ctx.fillStyle = alpha(colorAt(settings, i / n), 0.85);
      ctx.fillRect(-totalW / 2 + i * barW, baseY, barW * 0.68, v * minDim * 0.07 + 1.5);
    }
    ctx.restore();
  },
};

/* S5. Concentric Reactive Rings --------------------------------------------------- */

const concentricRings: Visualizer = {
  id: "square-concentric-rings",
  name: "Concentric Reactive Rings",
  category: "Square & Social",
  description:
    "Perfect concentric rings breathe outward from the centre, each tied to its own band.",
  aspects: ["square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "neon",
    neonPalette: "sunset",
    barCount: 16,
    radius: 0.36,
    glow: 0.55,
    speed: 1,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const rings = Math.max(6, Math.min(24, Math.round(settings.barCount)));
    const values = barValues(frame, settings, rings);
    const maxR = settings.radius * minDim * 1.2;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let i = 0; i < rings; i++) {
      const v = values[i];
      const t = i / (rings - 1);
      const baseR = maxR * (0.12 + t * 0.88);
      const breathe = 1 + v * 0.22 * settings.motionIntensity + env.beat * 0.06 * settings.beatResponse * t;
      ctx.strokeStyle = alpha(colorAt(settings, t), 0.25 + v * 0.65);
      ctx.lineWidth = 1.5 + v * 7;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * breathe, 0, Math.PI * 2);
      ctx.stroke();
    }
    // pulsing core
    const coreR = maxR * 0.1 * (1 + frame.bass * settings.bassSensitivity * 0.6 + env.beat * 0.25);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, coreR * 2);
    grad.addColorStop(0, alpha(settings.color1, 0.85));
    grad.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

/* S6. Animated Square Waveform Grid ----------------------------------------------- */

const squareWaveGrid: Visualizer = {
  id: "square-waveform-grid",
  name: "Square Waveform Grid",
  category: "Square & Social",
  description:
    "Rows of waveform traces stack into a woven square grid that shifts with the stereo field.",
  aspects: ["square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#12203f",
    barCount: 18,
    strokeWidth: 1.6,
    glow: 0.3,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const rows = Math.max(8, Math.min(26, Math.round(settings.barCount)));
    const cols = 72;
    const wave = waveValues(frame, cols);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    const rowH = (Math.min(w, h) * 0.84) / rows;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const y0 = -(rows * rowH) / 2 + r * rowH + rowH / 2;
      ctx.strokeStyle = alpha(colorAt(settings, t), 0.28 + 0.5 * Math.sin(t * Math.PI));
      ctx.lineWidth = settings.strokeWidth;
      ctx.beginPath();
      for (let c = 0; c < cols; c++) {
        const x = -(Math.min(w, h) * 0.84) / 2 + (c / (cols - 1)) * Math.min(w, h) * 0.84;
        const phase = Math.sin(c * 0.24 + r * 0.7 + env.time * settings.speed * 1.3);
        const y = y0 + wave[c] * rowH * (0.9 + phase * 0.5 * settings.motionIntensity);
        if (c === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* S7. Square Kaleidoscope ------------------------------------------------------------ */

const kaleidoscope: Visualizer = {
  id: "square-kaleidoscope",
  name: "Kaleidoscope Spectrum",
  tier: "premium",
  category: "Square & Social",
  description:
    "Spectrum wedges mirrored through four rotating kaleidoscope segments.",
  aspects: ["square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "rainbow",
    barCount: 32,
    rotationSpeed: 0.18,
    glow: 0.4,
    radius: 0.4,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const n = 16;
    const values = barValues(frame, settings, n);
    const R = settings.radius * minDim;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    const spin = env.time * settings.rotationSpeed;
    for (let seg = 0; seg < 4; seg++) {
      ctx.save();
      ctx.rotate((seg / 4) * Math.PI * 2 + spin);
      if (seg % 2 === 1) ctx.scale(1, -1);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * (Math.PI / 2);
        const a1 = ((i + 1) / n) * (Math.PI / 2);
        const v = values[i];
        const r = R * (0.2 + v * 0.85 * (1 + env.beat * 0.08 * settings.beatResponse));
        ctx.fillStyle = alpha(colorAt(settings, i / n), 0.42 + v * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
        ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    // mirrored diamond border
    ctx.strokeStyle = alpha(settings.color2, 0.55);
    ctx.lineWidth = 2;
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-R * 0.72, -R * 0.72, R * 1.44, R * 1.44);
    ctx.restore();
  },
};

/* S8. Diamond Particle Mandala ------------------------------------------------------- */

const diamondMandala: Visualizer = {
  id: "square-diamond-mandala",
  name: "Diamond Particle Mandala",
  category: "Square & Social",
  description:
    "Particles orbiting in a diamond lattice flare outward on every beat.",
  aspects: ["square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#ff2d95",
    color2: "#7a5cff",
    color3: "#00e5ff",
    glow: 0.55,
    particleSpeed: 1,
  },
  createState(): { pts: { a: number; r: number; s: number; size: number; hue: number }[] } {
    const pts = [];
    for (let i = 0; i < 260; i++) {
      pts.push({
        a: hash01(i * 3 + 1) * Math.PI * 2,
        r: 0.12 + hash01(i * 5 + 2) * 0.88,
        s: 0.1 + hash01(i * 7 + 3) * 0.5,
        size: 0.7 + hash01(i * 11 + 4) * 1.9,
        hue: hash01(i * 13 + 5),
      });
    }
    return { pts };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as { pts: { a: number; r: number; s: number; size: number; hue: number }[] };
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const push = 1 + frame.bass * settings.bassSensitivity * 0.4 + env.beat * 0.16 * settings.beatResponse;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (const p of state.pts) {
      const a = p.a + env.time * p.s * settings.particleSpeed;
      // diamond radius: |cos| + |sin| metric
      const dR =
        (minDim * 0.42 * p.r * push) / (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)));
      const x = Math.cos(a) * dR;
      const y = Math.sin(a) * dR;
      const depth = 0.4 + 0.6 * Math.abs(Math.sin(a * 2 + env.time * 0.6));
      ctx.fillStyle = alpha(colorAt(settings, p.hue), 0.3 + depth * 0.6);
      ctx.beginPath();
      ctx.arc(x, y, p.size * (0.8 + depth), 0, Math.PI * 2);
      ctx.fill();
    }
    // diamond frame
    ctx.strokeStyle = alpha(settings.color2, 0.4);
    ctx.lineWidth = 2;
    const R = minDim * 0.42 * push;
    ctx.beginPath();
    ctx.moveTo(0, -R);
    ctx.lineTo(R, 0);
    ctx.lineTo(0, R);
    ctx.lineTo(-R, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  },
};

export const SQUARE_VISUALIZERS: Visualizer[] = [
  radialStructure,
  frequencyCompass,
  squareField,
  squareCenterArt,
  concentricRings,
  squareWaveGrid,
  kaleidoscope,
  diamondMandala,
];
