// Category D - Particles & Atmosphere visualizers.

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
  "glow",
  "bloom",
  "strokeWidth",
  "scale",
  "posX",
  "posY",
  "rotation",
  "opacity",
  "blur",
  "radius",
]);
const ANIMATION = controlsFor([
  "speed",
  "rotationSpeed",
  "particleSpeed",
  "particleDensity",
  "motionIntensity",
  "smoothness",
  "bassSensitivity",
  "midSensitivity",
  "trebleSensitivity",
  "beatResponse",
]);

/* 19. Particle Explosion ---------------------------------------------------- */

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
}

interface BurstState {
  particles: BurstParticle[];
  lastBeat: number;
}

const particleExplosion: Visualizer = {
  id: "particle-explosion",
  name: "Particle Explosion",
  category: "Particles & Atmosphere",
  description:
    "Every beat detonates a burst of glowing sparks that fly outward and fade into the dark.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "rainbow",
    glow: 0.7,
    particleDensity: 1,
    particleSpeed: 1,
    beatResponse: 1,
  },
  createState(): BurstState {
    return { particles: [], lastBeat: 0 };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as BurstState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const targetCount = Math.round(220 * clamp(settings.particleDensity, 0.1, 3));

    if (env.beat > 0.8 && state.lastBeat <= 0.8) {
      const burst = Math.round(28 + frame.beat.strength * 42 * settings.beatResponse);
      for (let i = 0; i < burst && state.particles.length < targetCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = (0.25 + Math.random() * 0.85) * minDim * 0.55 * settings.particleSpeed;
        state.particles.push({
          x: 0,
          y: 0,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          life: 0,
          maxLife: 0.8 + Math.random() * 1.4,
          size: 1.2 + Math.random() * 2.6,
          hue: Math.random(),
        });
      }
    }
    state.lastBeat = env.beat;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (const p of state.particles) {
      p.life += env.dt;
      p.x += p.vx * env.dt;
      p.y += p.vy * env.dt;
      p.vx *= 1 - env.dt * 0.55;
      p.vy *= 1 - env.dt * 0.55;
      p.vy += minDim * 0.02 * env.dt; // gentle gravity
    }
    state.particles = state.particles.filter((p) => p.life < p.maxLife);
    for (const p of state.particles) {
      const t = 1 - p.life / p.maxLife;
      const c = colorAt(settings, p.hue);
      const restore = settings.glow > 0.01 ? applyGlow(ctx, settings, c) : () => undefined;
      ctx.fillStyle = alpha(c, t * 0.95);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + t), 0, Math.PI * 2);
      ctx.fill();
      restore();
      // motion trail
      ctx.strokeStyle = alpha(c, t * 0.3);
      ctx.lineWidth = p.size * 0.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* 20. Orbiting Particle Field ------------------------------------------------- */

interface OrbitParticle {
  radius: number;
  angle: number;
  speed: number;
  tilt: number;
  size: number;
  offset: number;
}

interface OrbitState {
  particles: OrbitParticle[];
}

const orbitingField: Visualizer = {
  id: "orbiting-particle-field",
  name: "Orbiting Particle Field",
  category: "Particles & Atmosphere",
  description:
    "Hundreds of particles orbit a luminous core on tilted ellipses, pulsing outward with the bass.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    glow: 0.55,
    particleDensity: 1,
    radius: 0.3,
  },
  createState(): OrbitState {
    const particles: OrbitParticle[] = [];
    for (let i = 0; i < 260; i++) {
      particles.push({
        radius: 0.25 + hash01(i * 3 + 1) * 0.75,
        angle: hash01(i * 7 + 2) * Math.PI * 2,
        speed: 0.12 + hash01(i * 11 + 3) * 0.55,
        tilt: (hash01(i * 13 + 4) - 0.5) * 1.1,
        size: 0.8 + hash01(i * 17 + 5) * 2,
        offset: hash01(i * 19 + 6) * Math.PI * 2,
      });
    }
    return { particles };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as OrbitState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const count = Math.round(state.particles.length * clamp(settings.particleDensity, 0.1, 3));
    const baseR = settings.radius * minDim;
    const push = 1 + frame.bass * settings.bassSensitivity * 0.5 + env.beat * 0.12 * settings.beatResponse;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const p = state.particles[i % state.particles.length];
      const a = p.angle + env.time * p.speed * settings.particleSpeed * (1 + frame.mid * settings.midSensitivity * 0.6);
      const r = baseR * p.radius * push;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * Math.cos(p.tilt) + Math.sin(a) * r * Math.sin(p.tilt) * 0.35;
      const depth = (Math.sin(a + p.offset) + 1) / 2;
      const c = colorAt(settings, p.radius);
      ctx.fillStyle = alpha(c, 0.25 + depth * 0.7);
      ctx.beginPath();
      ctx.arc(x, y, p.size * (0.7 + depth * 0.9 + env.beat * 0.3 * settings.beatResponse), 0, Math.PI * 2);
      ctx.fill();
    }
    // core
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, baseR * 0.5);
    grad.addColorStop(0, alpha(settings.color1, 0.5));
    grad.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

/* 21. Cosmic Audio Nebula ------------------------------------------------------ */

interface NebulaState {
  stars: { x: number; y: number; size: number; twinkle: number }[];
}

const cosmicNebula: Visualizer = {
  id: "cosmic-audio-nebula",
  name: "Cosmic Audio Nebula",
  category: "Particles & Atmosphere",
  description:
    "Layered nebula clouds drift and swell while a dense starfield twinkles through the haze.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#7a5cff",
    color2: "#ff2d95",
    color3: "#00e5ff",
    glow: 0.35,
    bloom: 0.4,
    speed: 0.5,
  },
  createState(): NebulaState {
    const stars = [];
    for (let i = 0; i < 320; i++) {
      stars.push({
        x: hash01(i * 3 + 1),
        y: hash01(i * 5 + 2),
        size: 0.5 + hash01(i * 7 + 3) * 1.8,
        twinkle: hash01(i * 11 + 4) * Math.PI * 2,
      });
    }
    return { stars };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as NebulaState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const swell = 1 + frame.bass * settings.bassSensitivity * 0.35;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";

    // drifting cloud layers
    const layers = 5;
    for (let i = 0; i < layers; i++) {
      const t = env.time * settings.speed * 0.18 + i * 1.7;
      const cx = Math.sin(t * 0.7 + i * 2.1) * w * 0.22;
      const cy = Math.cos(t * 0.5 + i * 1.3) * h * 0.2;
      const r = minDim * (0.28 + 0.1 * i) * swell;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      const c = colorAt(settings, i / (layers - 1));
      grad.addColorStop(0, alpha(c, 0.16 + frame.energy * 0.12));
      grad.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // stars
    for (const s of state.stars) {
      const x = (s.x - 0.5) * w;
      const y = (s.y - 0.5) * h;
      const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(env.time * (0.8 + s.size) + s.twinkle));
      const boost = 1 + frame.treble * settings.trebleSensitivity * s.size * 0.6;
      ctx.fillStyle = alpha("#ffffff", tw * 0.9);
      ctx.beginPath();
      ctx.arc(x, y, s.size * boost, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

/* 22. Starfield Energy Pulse ---------------------------------------------------- */

interface Star {
  x: number;
  y: number;
  z: number;
}

interface StarfieldState {
  stars: Star[];
}

const starfield: Visualizer = {
  id: "starfield-energy-pulse",
  name: "Starfield Energy Pulse",
  category: "Particles & Atmosphere",
  description:
    "Warp-speed starfield: stars streak past faster as the music gets louder, bursting on beats.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#ffffff",
    color2: "#00e5ff",
    glow: 0.5,
    particleDensity: 1,
    particleSpeed: 1,
  },
  createState(): StarfieldState {
    const stars: Star[] = [];
    for (let i = 0; i < 340; i++) {
      stars.push({
        x: (hash01(i * 3 + 1) - 0.5) * 2,
        y: (hash01(i * 5 + 2) - 0.5) * 2,
        z: 0.05 + hash01(i * 7 + 3) * 0.95,
      });
    }
    return { stars };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as StarfieldState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const count = Math.round(state.stars.length * clamp(settings.particleDensity, 0.1, 3));
    const speed =
      (0.18 + frame.energy * 0.8 + env.beat * 0.45 * settings.beatResponse) *
      settings.particleSpeed;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const s = state.stars[i % state.stars.length];
      s.z -= speed * env.dt * 0.35;
      if (s.z <= 0.02) {
        s.x = (Math.random() - 0.5) * 2;
        s.y = (Math.random() - 0.5) * 2;
        s.z = 1;
      }
      const k = 0.5 / s.z;
      const x = s.x * k * minDim * 0.55;
      const y = s.y * k * minDim * 0.55;
      if (Math.abs(x) > w || Math.abs(y) > h) {
        s.z = 1;
        continue;
      }
      const prevK = 0.5 / Math.min(1, s.z + speed * env.dt * 0.35);
      const px = s.x * prevK * minDim * 0.55;
      const py = s.y * prevK * minDim * 0.55;
      const t = 1 - s.z;
      const c = colorAt(settings, t);
      const size = (0.4 + t * 2.6) * (1 + frame.treble * settings.trebleSensitivity * 0.35);
      const restore = settings.glow > 0.01 && t > 0.5 ? applyGlow(ctx, settings, c) : () => undefined;
      ctx.strokeStyle = alpha(c, 0.25 + t * 0.75);
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();
      restore();
    }
    ctx.restore();
  },
};

/* 23. Fluid Sound Waves -------------------------------------------------------- */

const fluidWaves: Visualizer = {
  id: "fluid-sound-waves",
  name: "Fluid Sound Waves",
  category: "Particles & Atmosphere",
  description:
    "Translucent sine surfaces glide over each other like slow-moving liquid light.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    opacity: 0.85,
    speed: 0.8,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const layers = 7;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let li = 0; li < layers; li++) {
      const t = li / (layers - 1);
      const yBase = -h * 0.3 + t * h * 0.6;
      const freq = 1.2 + li * 0.55;
      const speedPhase = env.time * settings.speed * (0.5 + li * 0.12);
      const amp =
        h *
        0.09 *
        (0.35 + t * 0.8) *
        (0.5 + frame.mid * settings.midSensitivity + env.beat * 0.22 * settings.beatResponse);
      ctx.beginPath();
      ctx.moveTo(-w / 2, yBase);
      for (let i = 0; i <= 72; i++) {
        const x = -w / 2 + (i / 72) * w;
        const y =
          yBase +
          Math.sin((i / 72) * Math.PI * 2 * freq + speedPhase) * amp +
          Math.sin((i / 72) * Math.PI * 2 * (freq * 0.5) - speedPhase * 0.7) * amp * 0.6;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w / 2, h / 2 + h * 0.6);
      ctx.lineTo(-w / 2, h / 2 + h * 0.6);
      ctx.closePath();
      const c = colorAt(settings, t);
      ctx.fillStyle = alpha(c, 0.1 + 0.12 * (1 - t));
      ctx.fill();
      ctx.strokeStyle = alpha(c, 0.5);
      ctx.lineWidth = settings.strokeWidth * 0.8;
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* 24. Aurora Spectrum ----------------------------------------------------------- */

interface AuroraState {
  offsets: number[];
}

const auroraSpectrum: Visualizer = {
  id: "aurora-spectrum",
  name: "Aurora Spectrum",
  category: "Particles & Atmosphere",
  description:
    "Vertical aurora curtains shimmer and ripple across the sky, driven band by band.",
  controls: [...COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "neon",
    neonPalette: "ice",
    glow: 0.5,
    bloom: 0.35,
    barCount: 26,
    speed: 0.7,
    opacity: 0.9,
  },
  createState(): AuroraState {
    return { offsets: [] };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as AuroraState;
    const w = env.width;
    const h = env.height;
    const curtains = Math.max(8, Math.min(36, Math.round(settings.barCount)));
    const values = barValues(frame, settings, curtains);
    if (state.offsets.length !== curtains) {
      state.offsets = Array.from({ length: curtains }, (_, i) => hash01(i * 3 + 1) * Math.PI * 2);
    }

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < curtains; i++) {
      const t = i / (curtains - 1);
      const x = -w / 2 + t * w;
      const v = values[i];
      const sway =
        Math.sin(env.time * settings.speed * 1.1 + state.offsets[i]) *
        w *
        0.035 *
        settings.motionIntensity;
      const top = -h * 0.42 + v * h * 0.1;
      const bottom = h * 0.1 + v * h * 0.38 * (1 + env.beat * 0.18 * settings.beatResponse);
      const grad = ctx.createLinearGradient(0, top, 0, bottom);
      const c = colorAt(settings, t);
      grad.addColorStop(0, alpha(c, 0));
      grad.addColorStop(0.35, alpha(c, 0.32 + v * 0.3));
      grad.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = grad;
      const cw = (w / curtains) * 1.7;
      ctx.beginPath();
      ctx.moveTo(x - cw / 2 + sway * 0.4, top);
      ctx.quadraticCurveTo(x + sway, (top + bottom) / 2, x - cw / 3 + sway * 1.2, bottom);
      ctx.lineTo(x + cw / 3 + sway * 1.2, bottom);
      ctx.quadraticCurveTo(x + cw / 2 + sway, (top + bottom) / 2, x + cw / 2 + sway * 0.4, top);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },
};

export const PARTICLE_VISUALIZERS: Visualizer[] = [
  particleExplosion,
  orbitingField,
  cosmicNebula,
  starfield,
  fluidWaves,
  auroraSpectrum,
];
