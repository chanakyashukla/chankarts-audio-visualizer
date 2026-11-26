// Category B - Waveform & Oscilloscope visualizers.

import type { Visualizer } from "../../types";
import { COLOR_CONTROLS, controlsFor } from "../engine/settings";
import {
  activeColors,
  alpha,
  applyCommonTransform,
  applyGlow,
  barValues,
  colorAt,
  waveValues,
} from "../engine/helpers";

const APPEARANCE = controlsFor([
  "strokeWidth",
  "glow",
  "bloom",
  "scale",
  "posX",
  "posY",
  "rotation",
  "opacity",
  "blur",
  "barCount",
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

function polyline(
  ctx: CanvasRenderingContext2D,
  xs: number[],
  ys: number[],
): void {
  ctx.beginPath();
  for (let i = 0; i < xs.length; i++) {
    if (i === 0) ctx.moveTo(xs[i], ys[i]);
    else ctx.lineTo(xs[i], ys[i]);
  }
}

/* 7. Classic Waveform ----------------------------------------------------- */

const classicWaveform: Visualizer = {
  id: "classic-waveform",
  name: "Classic Waveform",
  category: "Waveform & Oscilloscope",
  description:
    "A clean oscilloscope trace across the canvas with a soft glow trail and centre reference line.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    strokeWidth: 3,
    glow: 0.6,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(64, Math.round(settings.barCount) * 4);
    const values = waveValues(frame, n);
    const amp = h * 0.3 * (1 + frame.energy * 0.35 * settings.motionIntensity);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.strokeStyle = alpha(colorAt(settings, 0.5), 0.2);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(w / 2, 0);
    ctx.stroke();

    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < n; i++) {
      xs.push(-w / 2 + (i / (n - 1)) * w);
      ys.push(values[i] * amp);
    }
    const restore = applyGlow(ctx, settings, settings.color1);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = settings.strokeWidth;
    const grad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    const colors = activeColors(settings);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(1, colors[colors.length - 1]);
    ctx.strokeStyle = grad;
    polyline(ctx, xs, ys);
    ctx.stroke();
    restore();
    ctx.restore();
  },
};

/* 8. Dual Stereo Waveform -------------------------------------------------- */

const dualStereoWaveform: Visualizer = {
  id: "dual-stereo-waveform",
  name: "Dual Stereo Waveform",
  category: "Waveform & Oscilloscope",
  description:
    "Left and right channels drawn as separate mirrored traces - stereo width becomes visible shape.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "solid",
    color1: "#00ffa3",
    color2: "#ff2d95",
    strokeWidth: 2.5,
    glow: 0.45,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(64, Math.round(settings.barCount) * 4);
    const amp = h * 0.22 * (1 + frame.energy * 0.3 * settings.motionIntensity);
    const leftY = -h * 0.13;
    const rightY = h * 0.13;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (const [data, yBase, color] of [
      [frame.waveformL, leftY, settings.color1],
      [frame.waveformR, rightY, settings.color2],
    ] as [Float32Array, number, string][]) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < n; i++) {
        const idx = Math.floor((i / n) * data.length);
        xs.push(-w / 2 + (i / (n - 1)) * w);
        ys.push(yBase + (data[Math.min(idx, data.length - 1)] ?? 0) * amp);
      }
      const restore = applyGlow(ctx, settings, color);
      ctx.strokeStyle = alpha(color, 0.95);
      ctx.lineWidth = settings.strokeWidth;
      ctx.lineJoin = "round";
      polyline(ctx, xs, ys);
      ctx.stroke();
      restore();
    }
    // channel labels
    ctx.fillStyle = alpha(settings.color1, 0.4);
    ctx.font = `${Math.max(10, h * 0.022)}px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText("L", -w / 2 + 8, leftY - h * 0.06);
    ctx.fillStyle = alpha(settings.color2, 0.4);
    ctx.fillText("R", -w / 2 + 8, rightY + h * 0.085);
    ctx.restore();
  },
};

/* 9. Neon Oscilloscope (X-Y Lissajous) ------------------------------------- */

const neonOscilloscope: Visualizer = {
  id: "neon-oscilloscope",
  name: "Neon Oscilloscope",
  category: "Waveform & Oscilloscope",
  description:
    "A glowing X-Y oscilloscope: the waveform plotted against a phase-shifted copy of itself.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "rainbow",
    strokeWidth: 2.5,
    glow: 0.75,
    rotationSpeed: 0.12,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = 512;
    const wave = waveValues(frame, n);
    const size = Math.min(w, h) * 0.36;
    const phase = Math.floor(n * (0.12 + 0.1 * Math.sin(env.time * 0.7 * settings.speed)));

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.rotate(env.time * settings.rotationSpeed * 0.3);
    ctx.lineJoin = "round";
    const steps = n;
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps;
      const x = wave[i] * size;
      const y = wave[(i + phase) % n] * size;
      const x2 = wave[(i + 1) % n] * size;
      const y2 = wave[(i + 1 + phase) % n] * size;
      ctx.strokeStyle = colorAt(settings, t);
      ctx.lineWidth = settings.strokeWidth;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    // glow pass: redraw the full loop fatter and translucent
    const restore = applyGlow(ctx, settings, settings.color1);
    ctx.strokeStyle = alpha(settings.color1, 0.35);
    ctx.lineWidth = settings.strokeWidth * 2.2;
    ctx.beginPath();
    for (let i = 0; i < steps; i += 2) {
      const x = wave[i] * size;
      const y = wave[(i + phase) % n] * size;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    restore();
    ctx.restore();
  },
};

/* 10. Ribbon Waveform ------------------------------------------------------ */

const ribbonWaveform: Visualizer = {
  id: "ribbon-waveform",
  name: "Ribbon Waveform",
  category: "Waveform & Oscilloscope",
  description:
    "The waveform becomes a twisting ribbon: two phase-shifted edges filled with a translucent gradient.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#7a5cff",
    color2: "#00e5ff",
    color3: "#ff2d95",
    glow: 0.4,
    speed: 1,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = 128;
    const wave = waveValues(frame, n);
    const amp = h * 0.26;
    const twist = env.time * settings.speed;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    const top: [number, number][] = [];
    const bottom: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i / (n - 1)) * w;
      const s = Math.sin((i / n) * Math.PI * 3 + twist) * 0.5 + 0.5;
      const thick = amp * (0.35 + 0.65 * s);
      const yc = wave[i] * amp * settings.motionIntensity;
      top.push([x, yc - thick * 0.5]);
      bottom.push([x, yc + thick * 0.5]);
    }
    const grad = ctx.createLinearGradient(-w / 2, -amp, w / 2, amp);
    const colors = activeColors(settings);
    for (let i = 0; i < colors.length; i++) {
      grad.addColorStop(i / Math.max(1, colors.length - 1), alpha(colors[i], 0.75));
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(top[0][0], top[0][1]);
    for (const [x, y] of top) ctx.lineTo(x, y);
    for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i][0], bottom[i][1]);
    ctx.closePath();
    ctx.fill();
    // edges
    ctx.lineWidth = settings.strokeWidth;
    ctx.strokeStyle = alpha(colorAt(settings, 0.15), 0.9);
    polyline(ctx, top.map((p) => p[0]), top.map((p) => p[1]));
    ctx.stroke();
    ctx.strokeStyle = alpha(colorAt(settings, 0.85), 0.9);
    polyline(ctx, bottom.map((p) => p[0]), bottom.map((p) => p[1]));
    ctx.stroke();
    ctx.restore();
  },
};

/* 11. Frequency Flow Lines -------------------------------------------------- */

const frequencyFlowLines: Visualizer = {
  id: "frequency-flow-lines",
  name: "Frequency Flow Lines",
  category: "Waveform & Oscilloscope",
  description:
    "Layered horizontal stream lines displaced by the spectrum create a flowing contour of the sound.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#12203f",
    strokeWidth: 1.5,
    barCount: 36,
    glow: 0.3,
    speed: 0.8,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const lines = Math.max(10, Math.min(60, Math.round(settings.barCount) * 0.6));
    const segments = 96;
    const values = barValues(frame, settings, segments);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let li = 0; li < lines; li++) {
      const t = li / (lines - 1);
      const yBase = -h * 0.34 + t * h * 0.68;
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i <= segments; i++) {
        const x = -w / 2 + (i / segments) * w;
        const v = values[Math.min(i, segments - 1)];
        const disp =
          (v - 0.25) *
          h *
          0.22 *
          settings.motionIntensity *
          Math.sin(t * Math.PI * 2.2 + env.time * settings.speed * 1.4 + i * 0.16);
        xs.push(x);
        ys.push(yBase + disp);
      }
      ctx.strokeStyle = alpha(colorAt(settings, t), 0.35 + 0.5 * Math.sin(t * Math.PI));
      ctx.lineWidth = settings.strokeWidth;
      polyline(ctx, xs, ys);
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* 12. Symmetrical Waveform Tunnel ------------------------------------------- */

interface TunnelState {
  rings: number[];
}

const waveformTunnel: Visualizer = {
  id: "symmetrical-waveform-tunnel",
  name: "Symmetrical Waveform Tunnel",
  category: "Waveform & Oscilloscope",
  description:
    "Nested waveform rings recede into a tunnel, each ring scaled by the sound as it flies past.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#7a5cff",
    color2: "#00e5ff",
    strokeWidth: 2,
    glow: 0.5,
    speed: 1,
  },
  createState(): TunnelState {
    return { rings: [] };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as TunnelState;
    const w = env.width;
    const h = env.height;
    const ringCount = 14;
    const points = 72;
    const wave = waveValues(frame, points);

    // keep a stable ring depth order using time
    if (state.rings.length !== ringCount) {
      state.rings = Array.from({ length: ringCount }, (_, i) => i / ringCount);
    }
    const travel = (env.time * settings.speed * 0.22) % 1;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let r = 0; r < ringCount; r++) {
      const depth = ((r / ringCount + travel) % 1);
      const scale = 0.12 + depth * 1.05;
      const fade = Math.sin(depth * Math.PI) * 0.9;
      const baseR = Math.min(w, h) * 0.34 * scale;
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i <= points; i++) {
        const a = (i / points) * Math.PI * 2;
        const v = wave[i % points];
        const rr = baseR * (1 + v * 0.22 * settings.motionIntensity * (1 + env.beat * 0.15 * settings.beatResponse));
        xs.push(Math.cos(a) * rr);
        ys.push(Math.sin(a) * rr * 0.82);
      }
      ctx.strokeStyle = alpha(colorAt(settings, depth), fade);
      ctx.lineWidth = settings.strokeWidth;
      polyline(ctx, xs, ys);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  },
};

export const WAVEFORM_VISUALIZERS: Visualizer[] = [
  classicWaveform,
  dualStereoWaveform,
  neonOscilloscope,
  ribbonWaveform,
  frequencyFlowLines,
  waveformTunnel,
];
