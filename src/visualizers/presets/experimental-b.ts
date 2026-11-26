// New visualizer concepts (part 2 of 2): liquid particles, fluid surfaces,
// ribbons, constellations, pulse fields, installations and advanced waveforms.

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
  "barSpacing",
  "radius",
  "scale",
  "posX",
  "posY",
  "rotation",
  "opacity",
  "speed",
  "rotationSpeed",
  "particleSpeed",
  "particleDensity",
  "motionIntensity",
  "bassSensitivity",
  "midSensitivity",
  "trebleSensitivity",
  "beatResponse",
]);

/* Liquid Particle Simulation -------------------------------------------------- */

interface LiquidPt {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface LiquidSimState {
  pts: LiquidPt[];
}

const liquidSim: Visualizer = {
  id: "liquid-particle-sim",
  name: "Liquid Particle Sim",
  category: "Particles & Atmosphere",
  description:
    "Particles flow through a swirling field and link into fluid strands near each other.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    particleDensity: 1,
    particleSpeed: 1,
    glow: 0.4,
  },
  createState(): LiquidSimState {
    const pts: LiquidPt[] = [];
    for (let i = 0; i < 240; i++) {
      pts.push({
        x: (hash01(i * 3 + 1) - 0.5) * 2,
        y: (hash01(i * 5 + 2) - 0.5) * 2,
        vx: 0,
        vy: 0,
      });
    }
    return { pts };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as LiquidSimState;
    const w = env.width;
    const h = env.height;
    const count = Math.round(state.pts.length * Math.min(2, settings.particleDensity));
    const energy = 0.4 + frame.energy * settings.motionIntensity + env.beat * 0.5 * settings.beatResponse;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // flow field update
    for (let i = 0; i < count; i++) {
      const p = state.pts[i % state.pts.length];
      const fx = Math.sin(p.y * 3 + env.time * settings.particleSpeed) * 0.5;
      const fy = Math.cos(p.x * 3 - env.time * settings.particleSpeed * 0.8) * 0.5;
      p.vx = p.vx * 0.92 + fx * 0.02 * energy;
      p.vy = p.vy * 0.92 + fy * 0.02 * energy;
      p.x += p.vx * env.dt * 3;
      p.y += p.vy * env.dt * 3;
      if (p.x > 1.05) p.x = -1.05;
      if (p.x < -1.05) p.x = 1.05;
      if (p.y > 1.05) p.y = -1.05;
      if (p.y < -1.05) p.y = 1.05;
    }

    ctx.globalCompositeOperation = "lighter";
    const linkDist = Math.min(w, h) * 0.13;
    for (let i = 0; i < count; i += 2) {
      const p = state.pts[i % state.pts.length];
      for (let j = i + 2; j < Math.min(count, i + 14); j += 2) {
        const q = state.pts[j % state.pts.length];
        const dx = ((p.x - q.x) * w) / 2;
        const dy = ((p.y - q.y) * h) / 2;
        const dist = Math.hypot(dx, dy);
        if (dist < linkDist) {
          ctx.strokeStyle = alpha(colorAt(settings, (p.x + 1) / 2), (1 - dist / linkDist) * 0.3);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo((p.x * w) / 2, (p.y * h) / 2);
          ctx.lineTo((q.x * w) / 2, (q.y * h) / 2);
          ctx.stroke();
        }
      }
    }
    for (let i = 0; i < count; i++) {
      const p = state.pts[i % state.pts.length];
      const speed = Math.hypot(p.vx, p.vy);
      const size = 1 + speed * 22 + frame.bass * settings.bassSensitivity * 1.6;
      ctx.fillStyle = alpha(colorAt(settings, (p.y + 1) / 2), 0.5 + speed * 4);
      ctx.beginPath();
      ctx.arc((p.x * w) / 2, (p.y * h) / 2, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

/* Audio-Reactive Fluid Surfaces ------------------------------------------------ */

const fluidSurface: Visualizer = {
  id: "fluid-surface-reactive",
  name: "Reactive Fluid Surface",
  category: "Particles & Atmosphere",
  description:
    "Layered oil-slick surfaces slide over each other with glossy highlights and swells.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#7a5cff",
    color2: "#00e5ff",
    color3: "#ff2d95",
    speed: 0.7,
    opacity: 0.9,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const layers = 6;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let li = 0; li < layers; li++) {
      const t = li / (layers - 1);
      const yBase = -h * 0.26 + t * h * 0.52;
      const phase = env.time * settings.speed * (0.6 + li * 0.16) + li * 1.9;
      const amp = h * 0.09 * (0.5 + t) * (0.6 + frame.mid * settings.midSensitivity * 0.9 + env.beat * 0.3 * settings.beatResponse);
      ctx.beginPath();
      ctx.moveTo(-w / 2, yBase);
      for (let i = 0; i <= 56; i++) {
        const x = -w / 2 + (i / 56) * w;
        const y =
          yBase +
          Math.sin(i * 0.14 + phase) * amp +
          Math.sin(i * 0.07 - phase * 1.3) * amp * 0.55 +
          Math.sin(i * 0.31 + phase * 0.6) * amp * 0.22;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w / 2, h);
      ctx.lineTo(-w / 2, h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, yBase - amp, 0, h / 2);
      const c = colorAt(settings, t);
      grad.addColorStop(0, alpha(c, 0.32));
      grad.addColorStop(1, alpha(c, 0.02));
      ctx.fillStyle = grad;
      ctx.fill();
      // glossy crest
      ctx.strokeStyle = alpha("#ffffff", 0.1 + frame.treble * settings.trebleSensitivity * 0.25);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 56; i++) {
        const x = -w / 2 + (i / 56) * w;
        const y =
          yBase +
          Math.sin(i * 0.14 + phase) * amp +
          Math.sin(i * 0.07 - phase * 1.3) * amp * 0.55 +
          Math.sin(i * 0.31 + phase * 0.6) * amp * 0.22;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* Cascading Ribbons ------------------------------------------------------------ */

const ribbonCascade: Visualizer = {
  id: "cascading-ribbons",
  name: "Cascading Ribbons",
  category: "Particles & Atmosphere",
  description:
    "Silk ribbons fall and sway like slow rain, thickening with the bass.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#ff2d95",
    color2: "#7a5cff",
    barCount: 14,
    speed: 0.8,
    glow: 0.35,
    opacity: 0.85,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const ribbons = Math.max(5, Math.min(20, Math.round(settings.barCount)));

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < ribbons; i++) {
      const t = i / (ribbons - 1);
      const x0 = -w * 0.44 + t * w * 0.88;
      const phase = env.time * settings.speed * (0.7 + t * 0.7) + i * 1.2;
      const sway = w * 0.045 * (1 + frame.mid * settings.midSensitivity) * settings.motionIntensity;
      const width = w * (0.012 + t * 0.02) * (1 + frame.bass * settings.bassSensitivity * 0.7 + env.beat * 0.25 * settings.beatResponse);
      const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      const c = colorAt(settings, t);
      grad.addColorStop(0, alpha(c, 0));
      grad.addColorStop(0.35, alpha(c, 0.5));
      grad.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const y = -h / 2 + (k / 24) * h;
        ctx.lineTo(x0 + Math.sin(phase + k * 0.32) * sway - width / 2, y);
      }
      for (let k = 24; k >= 0; k--) {
        const y = -h / 2 + (k / 24) * h;
        ctx.lineTo(x0 + Math.sin(phase + k * 0.32) * sway + width / 2, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },
};

/* Energy Constellation ----------------------------------------------------------- */

interface StarNode {
  x: number;
  y: number;
  size: number;
  tw: number;
}

interface ConstellationState {
  stars: StarNode[];
}

const constellation: Visualizer = {
  id: "energy-constellation",
  name: "Energy Constellation",
  category: "Particles & Atmosphere",
  description:
    "Stars link into constellations that pulse with the music's total energy.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#b0c4ff",
    color2: "#00e5ff",
    glow: 0.5,
    particleDensity: 1,
  },
  createState(): ConstellationState {
    const stars = [];
    for (let i = 0; i < 110; i++) {
      stars.push({
        x: (hash01(i * 3 + 1) - 0.5) * 2,
        y: (hash01(i * 5 + 2) - 0.5) * 2,
        size: 0.6 + hash01(i * 7 + 3) * 2,
        tw: hash01(i * 11 + 4) * Math.PI * 2,
      });
    }
    return { stars };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as ConstellationState;
    const w = env.width;
    const h = env.height;
    const count = Math.round(state.stars.length * Math.min(2, settings.particleDensity));
    const linkDist = Math.min(w, h) * 0.17 * (1 + frame.energy * 0.4 * settings.motionIntensity);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";

    for (let i = 0; i < count; i++) {
      const a = state.stars[i % state.stars.length];
      for (let j = i + 1; j < count; j++) {
        const b = state.stars[j % state.stars.length];
        const dx = ((a.x - b.x) * w) / 2;
        const dy = ((a.y - b.y) * h) / 2;
        const dist = Math.hypot(dx, dy);
        if (dist < linkDist) {
          ctx.strokeStyle = alpha(colorAt(settings, (a.x + b.x + 2) / 4), (1 - dist / linkDist) * (0.1 + frame.energy * 0.35 + env.beat * 0.25 * settings.beatResponse));
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo((a.x * w) / 2, (a.y * h) / 2);
          ctx.lineTo((b.x * w) / 2, (b.y * h) / 2);
          ctx.stroke();
        }
      }
    }
    for (let i = 0; i < count; i++) {
      const s = state.stars[i % state.stars.length];
      const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(env.time * 1.4 + s.tw));
      const r = s.size * (1 + frame.treble * settings.trebleSensitivity * 0.8) * (0.8 + tw * 0.5);
      ctx.fillStyle = alpha(colorAt(settings, (s.y + 1) / 2), tw * 0.9);
      ctx.beginPath();
      ctx.arc((s.x * w) / 2, (s.y * h) / 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

/* Cinematic Pulse Field ------------------------------------------------------------- */

const pulseField: Visualizer = {
  id: "cinematic-pulse-field",
  name: "Cinematic Pulse Field",
  category: "Cinematic & Creative",
  description:
    "Elliptical shockwaves roll across a dark plain toward the camera on every beat.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#12203f",
    strokeWidth: 2.5,
    beatResponse: 1.2,
    speed: 1,
    glow: 0.5,
  },
  createState(): { rings: { r: number; a: number }[]; last: number } {
    return { rings: [], last: 0 };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as { rings: { r: number; a: number }[]; last: number };
    const w = env.width;
    const h = env.height;

    if (env.beat > 0.82 && state.last <= 0.82) {
      state.rings.push({ r: 0.04, a: 1 });
      if (state.rings.length > 10) state.rings.shift();
    }
    state.last = env.beat;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    // ground fog
    const fog = ctx.createLinearGradient(0, 0, 0, h / 2);
    fog.addColorStop(0, alpha(settings.color1, 0.02 + frame.energy * 0.05));
    fog.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = fog;
    ctx.fillRect(-w / 2, -h / 2, w, h);

    for (const ring of state.rings) {
      ring.r += env.dt * 0.42 * settings.speed;
      ring.a -= env.dt * 0.34;
      if (ring.a <= 0) continue;
      ctx.strokeStyle = alpha(colorAt(settings, ring.r % 1), ring.a * 0.75);
      ctx.lineWidth = settings.strokeWidth * (0.4 + ring.a * 1.6);
      ctx.beginPath();
      ctx.ellipse(0, h * 0.32, ring.r * w * 0.85, ring.r * h * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    state.rings = state.rings.filter((r) => r.a > 0);

    // horizon line + ambient waves
    ctx.strokeStyle = alpha(settings.color1, 0.3);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const x = -w / 2 + (i / 64) * w;
      const y = h * 0.16 + Math.sin(i * 0.3 + env.time * settings.speed) * h * 0.012 * (1 + frame.mid * settings.midSensitivity * 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  },
};

/* Digital Installation Screens ---------------------------------------------------------- */

interface ScreenState {
  screens: { x: number; y: number; s: number; tilt: number; band: number }[];
}

const installationScreens: Visualizer = {
  id: "digital-installation-screens",
  name: "Digital Installation",
  category: "Cinematic & Creative",
  description:
    "Floating screens display fragments of the signal - a gallery built from the music.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#12203f",
    glow: 0.4,
    particleDensity: 1,
  },
  createState(): ScreenState {
    const screens = [];
    for (let i = 0; i < 9; i++) {
      screens.push({
        x: (hash01(i * 3 + 1) - 0.5) * 1.6,
        y: (hash01(i * 5 + 2) - 0.5) * 1.2,
        s: 0.16 + hash01(i * 7 + 3) * 0.2,
        tilt: (hash01(i * 11 + 4) - 0.5) * 0.5,
        band: Math.floor(hash01(i * 13 + 5) * 3),
      });
    }
    return { screens };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as ScreenState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const count = Math.round(state.screens.length * Math.min(1.6, settings.particleDensity));
    const energies = [frame.bass * settings.bassSensitivity, frame.mid * settings.midSensitivity, frame.treble * settings.trebleSensitivity];

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let i = 0; i < count; i++) {
      const s = state.screens[i % state.screens.length];
      const e = energies[s.band];
      const sw = s.s * minDim * (1 + e * 0.35 + env.beat * 0.1 * settings.beatResponse);
      const sh = sw * 0.62;
      const x = (s.x * w) / 2.2 + Math.sin(env.time * 0.3 + i * 1.7) * minDim * 0.02 * settings.motionIntensity;
      const y = (s.y * h) / 2.2 + Math.cos(env.time * 0.26 + i) * minDim * 0.018 * settings.motionIntensity;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.tilt + Math.sin(env.time * 0.2 + i) * 0.04);
      // panel
      ctx.fillStyle = "rgba(8,12,26,0.88)";
      roundedRectPath(ctx, -sw / 2, -sh / 2, sw, sh, sw * 0.03);
      ctx.fill();
      ctx.strokeStyle = alpha(colorAt(settings, s.band / 2), 0.45 + e * 0.5);
      ctx.lineWidth = 2;
      ctx.stroke();
      // mini signal inside
      ctx.save();
      roundedRectPath(ctx, -sw / 2, -sh / 2, sw, sh, sw * 0.03);
      ctx.clip();
      const grad = ctx.createLinearGradient(-sw / 2, -sh / 2, sw / 2, sh / 2);
      grad.addColorStop(0, alpha(colorAt(settings, s.band / 2), 0.12 + e * 0.3));
      grad.addColorStop(1, alpha(colorAt(settings, 0.5), 0.04));
      ctx.fillStyle = grad;
      ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
      // mini waveform
      const wave = frame.waveform;
      ctx.strokeStyle = alpha("#ffffff", 0.5 + e * 0.5);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k < 32; k++) {
        const px = -sw / 2 + (k / 31) * sw;
        const v = wave[Math.floor((k / 32) * wave.length)] ?? 0;
        const py = v * sh * 0.34 * (1 + e * 1.6);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  },
};

/* Advanced Waveform Weave ------------------------------------------------------------- */

const waveformWeave: Visualizer = {
  id: "advanced-waveform-weave",
  name: "Waveform Weave",
  category: "Waveform & Oscilloscope",
  description:
    "Phase-shifted waveform traces weave together into a shimmering moiré fabric.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#ff2d95",
    strokeWidth: 1.6,
    barCount: 16,
    glow: 0.35,
    speed: 1,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const traces = Math.max(5, Math.min(22, Math.round(settings.barCount)));
    const cols = 128;
    const wave = waveValues(frame, cols);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let t = 0; t < traces; t++) {
      const f = t / (traces - 1);
      const phase = env.time * settings.speed * (0.8 + f * 1.4) + t * 0.7;
      ctx.strokeStyle = alpha(colorAt(settings, f), 0.22 + 0.5 * Math.sin(f * Math.PI));
      ctx.lineWidth = settings.strokeWidth;
      ctx.beginPath();
      for (let i = 0; i < cols; i++) {
        const x = -w / 2 + (i / (cols - 1)) * w;
        const y =
          wave[i] * h * 0.24 * (1 + frame.rms * settings.motionIntensity) +
          Math.sin(i * 0.09 + phase) * h * 0.1 * (0.4 + f);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* Waveform Curtain ------------------------------------------------------------------- */

const waveformCurtain: Visualizer = {
  id: "waveform-curtain",
  name: "Waveform Curtain",
  category: "Waveform & Oscilloscope",
  description:
    "Vertical waveform strips flow downward like a silk curtain in the wind.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#7a5cff",
    color2: "#00e5ff",
    color3: "#ff2d95",
    barCount: 26,
    speed: 0.9,
    glow: 0.3,
    opacity: 0.88,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const strips = Math.max(10, Math.min(40, Math.round(settings.barCount)));
    const values = barValues(frame, settings, strips);
    const segs = 26;
    const stripW = (w * 0.9) / strips;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let i = 0; i < strips; i++) {
      const v = values[i];
      const x = -w * 0.45 + i * stripW + stripW * 0.5;
      const phase = env.time * settings.speed * (1 + v) + i * 0.6;
      ctx.strokeStyle = alpha(colorAt(settings, i / (strips - 1)), 0.3 + v * 0.55);
      ctx.lineWidth = stripW * 0.34;
      ctx.beginPath();
      for (let k = 0; k <= segs; k++) {
        const y = -h / 2 + (k / segs) * h;
        const sway = Math.sin(k * 0.32 + phase) * stripW * (0.4 + v * settings.motionIntensity) * (0.4 + k / segs);
        if (k === 0) ctx.moveTo(x + sway, y);
        else ctx.lineTo(x + sway, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* Circular Waveform Orbit ------------------------------------------------------------ */

const waveformOrbit: Visualizer = {
  id: "circular-waveform-orbit",
  name: "Circular Waveform Orbit",
  category: "Waveform & Oscilloscope",
  description:
    "The waveform wrapped into rotating petals - an oscilloscope rose in bloom.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "rainbow",
    radius: 0.26,
    strokeWidth: 2.5,
    rotationSpeed: 0.15,
    glow: 0.5,
    speed: 1,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const pts = 160;
    const wave = waveValues(frame, pts);
    const R = settings.radius * minDim;
    const rot = env.time * settings.rotationSpeed;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let layer = 0; layer < 3; layer++) {
      ctx.save();
      ctx.rotate(rot * (layer - 1) * 1.1 + layer * 0.8);
      const petals = 6 + layer * 2;
      ctx.beginPath();
      for (let i = 0; i <= pts; i++) {
        const idx = i % pts;
        const a = (i / pts) * Math.PI * 2;
        const petal = Math.abs(Math.sin((a * petals) / 2));
        const r = R * (1 + layer * 0.28) * (0.55 + petal * 0.45 + wave[idx] * 0.4 * settings.motionIntensity * (1 + env.beat * 0.15 * settings.beatResponse));
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = alpha(colorAt(settings, layer / 2), 0.75 - layer * 0.18);
      ctx.lineWidth = settings.strokeWidth * (1 - layer * 0.2);
      ctx.stroke();
      ctx.restore();
    }
    // core dot
    ctx.fillStyle = alpha(settings.color1, 0.5 + frame.rms);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.16 * (1 + env.beat * settings.beatResponse * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

/* Spectrum Mirror Lake --------------------------------------------------------------- */

const mirrorLake: Visualizer = {
  id: "spectrum-mirror-lake",
  name: "Spectrum Mirror Lake",
  category: "Cinematic & Creative",
  description:
    "A skyline of spectrum bars stands over rippling water that mirrors everything.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#12203f",
    barCount: 48,
    glow: 0.45,
    speed: 0.7,
    opacity: 0.95,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(16, Math.min(80, Math.round(settings.barCount)));
    const values = barValues(frame, settings, n);
    const waterY = h * 0.12;
    const usable = w * 0.88;
    const barW = usable / n;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // sky glow
    const sky = ctx.createLinearGradient(0, -h / 2, 0, waterY);
    sky.addColorStop(0, "#0a0d1c");
    sky.addColorStop(1, alpha(settings.color1, 0.12 + frame.energy * 0.1));
    ctx.fillStyle = sky;
    ctx.fillRect(-w / 2, -h / 2, w, h / 2 + waterY);

    // bars + mirrored reflection
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const bh = v * h * 0.34 * (1 + env.beat * 0.05 * settings.beatResponse);
      const x = -usable / 2 + i * barW;
      const grad = ctx.createLinearGradient(0, waterY - bh, 0, waterY);
      grad.addColorStop(0, alpha(colorAt(settings, i / n), 0.95));
      grad.addColorStop(1, alpha(colorAt(settings, i / n), 0.35));
      ctx.fillStyle = grad;
      ctx.fillRect(x + barW * 0.15, waterY - bh, barW * 0.7, bh);
      // reflection with ripple
      const ripple = Math.sin(i * 0.5 + env.time * settings.speed * 2.2) * 3;
      const refGrad = ctx.createLinearGradient(0, waterY, 0, waterY + bh * 0.8);
      refGrad.addColorStop(0, alpha(colorAt(settings, i / n), 0.3));
      refGrad.addColorStop(1, alpha(colorAt(settings, i / n), 0));
      ctx.fillStyle = refGrad;
      ctx.fillRect(x + barW * 0.15 + ripple, waterY + 2, barW * 0.7, bh * 0.8);
    }

    // water surface shimmer lines
    for (let k = 0; k < 8; k++) {
      const y = waterY + ((k + 1) / 9) * (h / 2 - waterY);
      ctx.strokeStyle = alpha("#ffffff", 0.05 + frame.treble * settings.trebleSensitivity * 0.06);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const x = -w / 2 + (i / 48) * w;
        const yy = y + Math.sin(i * 0.4 + env.time * settings.speed * 1.6 + k) * 3;
        if (i === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // water base
    const water = ctx.createLinearGradient(0, waterY, 0, h / 2);
    water.addColorStop(0, alpha(settings.color2, 0.25));
    water.addColorStop(1, "#05060f");
    ctx.fillStyle = water;
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillRect(-w / 2, waterY, w, h / 2 - waterY);
    ctx.restore();
  },
};

export const EXPERIMENTAL_B: Visualizer[] = [
  liquidSim,
  fluidSurface,
  ribbonCascade,
  constellation,
  pulseField,
  installationScreens,
  waveformWeave,
  waveformCurtain,
  waveformOrbit,
  mirrorLake,
];
