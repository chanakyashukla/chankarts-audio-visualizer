// Category C - Geometric & Abstract visualizers.

import type { Visualizer } from "../../types";
import { clamp } from "../../utils/color";
import { COLOR_CONTROLS, controlsFor } from "../engine/settings";
import {
  alpha,
  applyCommonTransform,
  applyGlow,
  barValues,
  colorAt,
  hash01,
} from "../engine/helpers";

const APPEARANCE = controlsFor([
  "barCount",
  "radius",
  "strokeWidth",
  "glow",
  "bloom",
  "scale",
  "posX",
  "posY",
  "rotation",
  "opacity",
  "blur",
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

/** Smooth closed curve through points (midpoint quadratics). */
function smoothClosedPath(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
): void {
  const n = pts.length;
  if (n < 3) return;
  const mid = (a: [number, number], b: [number, number]): [number, number] => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
  ];
  const start = mid(pts[n - 1], pts[0]);
  ctx.beginPath();
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const next = pts[(i + 1) % n];
    const m = mid(pts[i], next);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  ctx.closePath();
}

/* 13. Audio Reactive Geometry ---------------------------------------------- */

const audioGeometry: Visualizer = {
  id: "audio-reactive-geometry",
  name: "Audio Reactive Geometry",
  category: "Geometric & Abstract",
  description:
    "Nested morphing star-polygons whose vertices breathe with individual frequency bands.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#00e5ff",
    color2: "#7a5cff",
    color3: "#ff2d95",
    radius: 0.3,
    barCount: 12,
    glow: 0.5,
    rotationSpeed: 0.2,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const verts = Math.max(5, Math.min(24, Math.round(settings.barCount)));
    const values = barValues(frame, settings, verts);
    const baseR = settings.radius * Math.min(w, h);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let layer = 2; layer >= 0; layer--) {
      const rot = env.time * settings.rotationSpeed * (layer % 2 === 0 ? 1 : -1.4) * 0.5;
      const scale = 1 - layer * 0.24;
      const pts: [number, number][] = [];
      for (let i = 0; i < verts; i++) {
        const a = (i / verts) * Math.PI * 2 + rot;
        const v = values[(i + layer * 3) % verts];
        const r =
          baseR *
          scale *
          (1 + v * 0.32 * settings.motionIntensity + env.beat * 0.05 * settings.beatResponse);
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      smoothClosedPath(ctx, pts);
      const t = layer / 2;
      ctx.fillStyle = alpha(colorAt(settings, t), 0.14 + layer * 0.06);
      ctx.fill();
      const restore = applyGlow(ctx, settings, colorAt(settings, t));
      ctx.strokeStyle = alpha(colorAt(settings, t), 0.9);
      ctx.lineWidth = settings.strokeWidth * (1 + layer * 0.2);
      ctx.stroke();
      restore();
    }
    ctx.restore();
  },
};

/* 14. Rotating Polygon Spectrum --------------------------------------------- */

const polygonSpectrum: Visualizer = {
  id: "rotating-polygon-spectrum",
  name: "Rotating Polygon Spectrum",
  category: "Geometric & Abstract",
  description:
    "Crisp rotating polygons: every side pushes outward with its band, creating a spinning beveled shield.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#12203f",
    color2: "#00e5ff",
    radius: 0.26,
    barCount: 8,
    strokeWidth: 3,
    rotationSpeed: 0.35,
    glow: 0.4,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const sides = Math.max(3, Math.min(16, Math.round(settings.barCount)));
    const values = barValues(frame, settings, sides);
    const baseR = settings.radius * Math.min(w, h);
    const rot = env.time * settings.rotationSpeed;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let ring = 0; ring < 3; ring++) {
      const scale = 1 + ring * 0.18;
      ctx.beginPath();
      for (let i = 0; i <= sides; i++) {
        const idx = i % sides;
        const a = (i / sides) * Math.PI * 2 + rot * (1 + ring * 0.15);
        const push = values[idx] * baseR * 0.42 * settings.motionIntensity;
        const r = baseR * scale + push;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const restore = applyGlow(ctx, settings, colorAt(settings, ring / 2));
      ctx.strokeStyle = alpha(colorAt(settings, ring / 2), 0.85 - ring * 0.22);
      ctx.lineWidth = settings.strokeWidth * (1 - ring * 0.24);
      ctx.stroke();
      if (ring === 0) {
        ctx.fillStyle = alpha(settings.color1, 0.07);
        ctx.fill();
      }
      restore();
    }
    // vertices
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + rot;
      const r = baseR + values[i] * baseR * 0.42 * settings.motionIntensity;
      ctx.fillStyle = alpha(colorAt(settings, i / sides), 0.95);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, settings.strokeWidth * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

/* 15. Audio Reactive Grid ---------------------------------------------------- */

interface GridState {
  offset: number;
}

const audioGrid: Visualizer = {
  id: "audio-reactive-grid",
  name: "Audio Reactive Grid",
  category: "Geometric & Abstract",
  description:
    "A perspective wireframe terrain rolls toward the viewer, its ridges lifted by the frequency spectrum.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    strokeWidth: 1.5,
    glow: 0.35,
    speed: 1,
    barCount: 24,
    opacity: 0.9,
  },
  createState(): GridState {
    return { offset: 0 };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as GridState;
    const w = env.width;
    const h = env.height;
    const cols = Math.max(10, Math.min(40, Math.round(settings.barCount)));
    const rows = 16;
    state.offset = (state.offset + env.dt * settings.speed * 0.7) % 1;
    const values = barValues(frame, settings, cols);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    const point = (c: number, r: number): [number, number] => {
      const depth = (r + state.offset) / rows; // 0 (near) .. 1 (far)
      const persp = Math.pow(depth, 1.7);
      const spread = 0.18 + persp * 1.35;
      const x = ((c / cols) - 0.5) * w * spread;
      const bandIdx = c % cols;
      const lift = values[bandIdx] * h * 0.14 * (1 - persp * 0.7) * settings.motionIntensity;
      const y = h * 0.32 - persp * h * 0.62 - lift;
      return [x, y];
    };
    // depth rows
    for (let r = 0; r < rows; r++) {
      const depth = r / rows;
      ctx.strokeStyle = alpha(colorAt(settings, depth), 0.16 + depth * 0.5);
      ctx.lineWidth = settings.strokeWidth;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const [x, y] = point(c, r);
        if (c === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // columns
    for (let c = 0; c <= cols; c += 2) {
      ctx.strokeStyle = alpha(colorAt(settings, c / cols), 0.22);
      ctx.lineWidth = settings.strokeWidth * 0.8;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        const [x, y] = point(c, r);
        if (r === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* 16. Liquid Morphing Shapes -------------------------------------------------- */

interface Blob {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

interface LiquidState {
  blobs: Blob[];
}

const liquidShapes: Visualizer = {
  id: "liquid-morphing-shapes",
  name: "Liquid Morphing Shapes",
  category: "Geometric & Abstract",
  description:
    "Metaball-like blobs of light merge and split as bass swells them - liquid colour in motion.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#7a5cff",
    color2: "#00e5ff",
    color3: "#ff2d95",
    glow: 0.45,
    bloom: 0.35,
    particleDensity: 1,
  },
  createState(): LiquidState {
    const blobs: Blob[] = [];
    for (let i = 0; i < 9; i++) {
      blobs.push({
        x: hash01(i * 3 + 1),
        y: hash01(i * 5 + 2),
        r: 0.1 + hash01(i * 7 + 3) * 0.12,
        phase: hash01(i * 11 + 4) * Math.PI * 2,
        speed: 0.25 + hash01(i * 13 + 5) * 0.5,
      });
    }
    return { blobs };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as LiquidState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const count = Math.max(3, Math.round(state.blobs.length * clamp(settings.particleDensity, 0.1, 2)));

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const b = state.blobs[i % state.blobs.length];
      const t = env.time * settings.speed;
      const x =
        (Math.sin(t * b.speed + b.phase) * 0.32 + (b.x - 0.5) * 0.7) * w * 0.5;
      const y =
        (Math.cos(t * b.speed * 0.8 + b.phase * 1.3) * 0.26 + (b.y - 0.5) * 0.62) * h * 0.5;
      const swell =
        1 +
        frame.bass * settings.bassSensitivity * 0.55 +
        env.beat * 0.22 * settings.beatResponse;
      const r = b.r * minDim * swell;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = colorAt(settings, (i / count + env.time * 0.06) % 1);
      grad.addColorStop(0, alpha(c, 0.55));
      grad.addColorStop(0.65, alpha(c, 0.18));
      grad.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

/* 17. Geometric Pulse Rings ---------------------------------------------------- */

interface PulseRing {
  r: number;
  alpha: number;
  speed: number;
  sides: number;
  hue: number;
}

interface PulseState {
  rings: PulseRing[];
  lastBeatPulse: number;
}

const pulseRings: Visualizer = {
  id: "geometric-pulse-rings",
  name: "Geometric Pulse Rings",
  category: "Geometric & Abstract",
  description:
    "Expanding polygonal rings spawn on every beat and dissolve as they fly outward.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#ff2d95",
    strokeWidth: 3,
    glow: 0.55,
    beatResponse: 1.2,
  },
  createState(): PulseState {
    return { rings: [], lastBeatPulse: 0 };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as PulseState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);

    // spawn on beat (envelope crossing) or on strong pulses
    const pulse = env.beat;
    if (pulse > 0.85 && state.lastBeatPulse <= 0.85) {
      state.rings.push({
        r: minDim * 0.08,
        alpha: 1,
        speed: minDim * (0.35 + frame.beat.strength * 0.4),
        sides: 3 + Math.floor(hash01(env.time * 100) * 6),
        hue: (env.time * 0.07) % 1,
      });
      if (state.rings.length > 14) state.rings.shift();
    }
    state.lastBeatPulse = pulse;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (const ring of state.rings) {
      ring.r += ring.speed * env.dt * settings.speed * (1 + settings.motionIntensity * 0.4);
      ring.alpha -= env.dt * 0.45;
      if (ring.alpha <= 0) continue;
      ctx.beginPath();
      for (let i = 0; i <= ring.sides; i++) {
        const a = (i / ring.sides) * Math.PI * 2 + env.time * settings.rotationSpeed * 0.4;
        const x = Math.cos(a) * ring.r;
        const y = Math.sin(a) * ring.r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const restore = applyGlow(ctx, settings, colorAt(settings, ring.hue));
      ctx.strokeStyle = alpha(colorAt(settings, ring.hue), ring.alpha * 0.9);
      ctx.lineWidth = settings.strokeWidth * (0.5 + ring.alpha);
      ctx.stroke();
      restore();
    }
    state.rings = state.rings.filter((r) => r.alpha > 0);
    // core polygon
    const values = barValues(frame, settings, 6);
    const coreR = minDim * 0.06 * (1 + frame.bass * settings.bassSensitivity * 0.8);
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2 - env.time * 0.6;
      const r = coreR * (0.8 + values[i % 6] * 0.6);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = alpha(settings.color1, 0.25);
    ctx.fill();
    ctx.strokeStyle = alpha(settings.color2, 0.8);
    ctx.lineWidth = settings.strokeWidth;
    ctx.stroke();
    ctx.restore();
  },
};

/* 18. Frequency Displacement Field --------------------------------------------- */

const displacementField: Visualizer = {
  id: "frequency-displacement-field",
  name: "Frequency Displacement Field",
  category: "Geometric & Abstract",
  description:
    "A field of short segments aligned by the spectrum's energy flow, like filings around a magnet.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#0b0e1f",
    color2: "#00e5ff",
    barCount: 30,
    strokeWidth: 2,
    glow: 0.25,
    speed: 0.7,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const cols = Math.max(10, Math.min(44, Math.round(settings.barCount)));
    const rows = Math.max(8, Math.round(cols * (h / w)));
    const values = barValues(frame, settings, cols);
    const cellW = w / cols;
    const cellH = h / rows;
    const len = Math.min(cellW, cellH) * 0.82;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.lineCap = "round";
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = -w / 2 + (c + 0.5) * cellW;
        const y = -h / 2 + (r + 0.5) * cellH;
        const v = values[c];
        const wavePhase =
          Math.sin(x * 0.006 + env.time * settings.speed * 1.2) +
          Math.cos(y * 0.008 - env.time * settings.speed);
        const angle = wavePhase * Math.PI * 0.5 + v * settings.motionIntensity * 1.4;
        const l = len * (0.3 + v * 0.7 + env.beat * 0.15 * settings.beatResponse) * 0.5;
        ctx.strokeStyle = alpha(colorAt(settings, v), 0.28 + v * 0.62);
        ctx.lineWidth = settings.strokeWidth;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(angle) * l, y - Math.sin(angle) * l);
        ctx.lineTo(x + Math.cos(angle) * l, y + Math.sin(angle) * l);
        ctx.stroke();
      }
    }
    ctx.restore();
  },
};

export const GEOMETRIC_VISUALIZERS: Visualizer[] = [
  audioGeometry,
  polygonSpectrum,
  audioGrid,
  liquidShapes,
  pulseRings,
  displacementField,
];
