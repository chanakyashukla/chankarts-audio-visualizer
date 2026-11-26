// New visualizer concepts (part 1 of 2): 3D landscapes, layered radials,
// molecules, architecture, typography and abstract installations.

import type { Visualizer } from "../../types";
import { SIMPLE_COLOR_CONTROLS, controlsFor } from "../engine/settings";
import {
  alpha,
  applyCommonTransform,
  barValues,
  colorAt,
  hash01,
  roundedRectPath,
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

/* 3D Frequency Landscape ------------------------------------------------- */

const landscape3d: Visualizer = {
  id: "frequency-landscape-3d",
  name: "3D Frequency Landscape",
  category: "Geometric & Abstract",
  description:
    "A wireframe terrain of sound recedes to the horizon under a low sun, with depth fog.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#12203f",
    strokeWidth: 1.4,
    speed: 1,
    barCount: 30,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const cols = Math.max(12, Math.min(44, Math.round(settings.barCount)));
    const rows = 22;
    const values = barValues(frame, settings, cols);
    const offset = (env.time * settings.speed * 1.4) % 1;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // horizon glow
    const glowY = -h * 0.18;
    const sunGrad = ctx.createRadialGradient(0, glowY, 0, 0, glowY, w * 0.5);
    sunGrad.addColorStop(0, alpha(settings.color1, 0.32 + frame.bass * 0.2));
    sunGrad.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = sunGrad;
    ctx.fillRect(-w / 2, -h / 2, w, h * 0.6);

    const point = (c: number, r: number): [number, number] => {
      const depth = (r + offset) / rows;
      const persp = Math.pow(depth, 1.55);
      const spread = 0.16 + persp * 1.6;
      const x = ((c / cols) - 0.5) * w * spread;
      const lift = values[c % cols] * h * 0.16 * (1 - persp * 0.72);
      const y = h * 0.3 - persp * h * 0.66 - lift;
      return [x, y];
    };

    for (let r = 0; r < rows; r++) {
      const depth = r / rows;
      ctx.strokeStyle = alpha(colorAt(settings, depth), 0.12 + depth * 0.5);
      ctx.lineWidth = settings.strokeWidth * (0.6 + depth);
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const [x, y] = point(c, r);
        if (c === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let c = 0; c <= cols; c += 2) {
      ctx.strokeStyle = alpha(colorAt(settings, 0.25), 0.14);
      ctx.lineWidth = 1;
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

/* Oscillating Geometric Structures ---------------------------------------- */

interface GyroState {
  phase: number;
}

const gyroscope: Visualizer = {
  id: "oscillating-structures",
  name: "Oscillating Structures",
  category: "Geometric & Abstract",
  description:
    "A gyroscope of oscillating rings tumbles through space, axis driven by the beat.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#7a5cff",
    color2: "#00e5ff",
    strokeWidth: 3,
    radius: 0.3,
    rotationSpeed: 0.35,
    glow: 0.5,
  },
  createState(): GyroState {
    return { phase: 0 };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as GyroState;
    const minDim = Math.min(env.width, env.height);
    const R = settings.radius * minDim * (1 + frame.bass * settings.bassSensitivity * 0.12);
    state.phase = env.time * settings.rotationSpeed;

    ctx.save();
    applyCommonTransform(ctx, settings, env.width, env.height);
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const tilt = state.phase * (0.6 + i * 0.22) + i * (Math.PI / 4);
      const squash = Math.abs(Math.cos(tilt)) * 0.85 + 0.15;
      ctx.save();
      ctx.rotate(state.phase * (i % 2 === 0 ? 1 : -1.3));
      ctx.scale(1, squash);
      const restore = ctx.shadowColor !== undefined ? () => undefined : () => undefined;
      void restore;
      ctx.strokeStyle = alpha(colorAt(settings, i / 3), 0.85);
      ctx.lineWidth = settings.strokeWidth * (1 - i * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, R * (1 + i * 0.14), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // oscillating axis bars
    const n = 8;
    const values = barValues(frame, settings, n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + state.phase * 0.7;
      const len = R * (1.35 + values[i] * 0.5 * settings.motionIntensity);
      ctx.strokeStyle = alpha(colorAt(settings, i / n), 0.55 + env.beat * 0.3 * settings.beatResponse);
      ctx.lineWidth = settings.strokeWidth * 0.7;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.35, Math.sin(a) * R * 0.35);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    // core
    ctx.fillStyle = alpha(settings.color1, 0.22 + env.beat * 0.3);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.3 * (1 + env.beat * 0.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

/* Molecular Motion --------------------------------------------------------- */

interface MoleculeState {
  atoms: { x: number; y: number; vx: number; vy: number; size: number; band: number }[];
}

const molecules: Visualizer = {
  id: "molecular-motion",
  name: "Molecular Motion",
  category: "Geometric & Abstract",
  description:
    "Atoms drift and bond like a living molecule - bonds stretch, electrons orbit.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#00e5ff",
    color2: "#7a5cff",
    color3: "#ff2d95",
    glow: 0.5,
    particleDensity: 1,
    motionIntensity: 1,
  },
  createState(): MoleculeState {
    const atoms = [];
    for (let i = 0; i < 26; i++) {
      atoms.push({
        x: (hash01(i * 3 + 1) - 0.5) * 2,
        y: (hash01(i * 5 + 2) - 0.5) * 2,
        vx: (hash01(i * 7 + 3) - 0.5) * 0.12,
        vy: (hash01(i * 11 + 4) - 0.5) * 0.12,
        size: 0.5 + hash01(i * 13 + 5),
        band: Math.floor(hash01(i * 17 + 6) * 3),
      });
    }
    return { atoms };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as MoleculeState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const count = Math.round(state.atoms.length * Math.min(2, settings.particleDensity));
    const energies = [frame.bass * settings.bassSensitivity, frame.mid * settings.midSensitivity, frame.treble * settings.trebleSensitivity];

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // update + bonds
    for (let i = 0; i < count; i++) {
      const a = state.atoms[i % state.atoms.length];
      a.x += a.vx * env.dt * settings.speed * (0.5 + energies[a.band]);
      a.y += a.vy * env.dt * settings.speed * (0.5 + energies[a.band]);
      if (Math.abs(a.x) > 1.05) a.vx *= -1;
      if (Math.abs(a.y) > 1.05) a.vy *= -1;
    }
    const linkDist = minDim * 0.24;
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = state.atoms[i % state.atoms.length];
        const b = state.atoms[j % state.atoms.length];
        const dx = (a.x - b.x) * w * 0.5;
        const dy = (a.y - b.y) * h * 0.5;
        const dist = Math.hypot(dx, dy);
        if (dist < linkDist) {
          ctx.strokeStyle = alpha(colorAt(settings, (a.band + b.band) / 6), (1 - dist / linkDist) * 0.5);
          ctx.lineWidth = 1.2 + env.beat * settings.beatResponse * 1.2;
          ctx.beginPath();
          ctx.moveTo((a.x * w) / 2, (a.y * h) / 2);
          ctx.lineTo((b.x * w) / 2, (b.y * h) / 2);
          ctx.stroke();
        }
      }
    }
    // atoms
    for (let i = 0; i < count; i++) {
      const a = state.atoms[i % state.atoms.length];
      const x = (a.x * w) / 2;
      const y = (a.y * h) / 2;
      const r = minDim * 0.012 * a.size * (1 + energies[a.band] * 0.9 + env.beat * 0.25 * settings.beatResponse);
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
      const c = colorAt(settings, a.band / 2);
      grad.addColorStop(0, alpha(c, 0.95));
      grad.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      // electron
      const ea = env.time * (1.2 + a.size) + i;
      ctx.fillStyle = alpha("#ffffff", 0.8);
      ctx.beginPath();
      ctx.arc(x + Math.cos(ea) * r * 2, y + Math.sin(ea) * r * 2, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

/* Audio-Reactive Architecture ---------------------------------------------- */

const architecture: Visualizer = {
  id: "architectural-reactive",
  name: "Reactive Architecture",
  category: "Geometric & Abstract",
  description:
    "A skyline of luminous towers rises with the spectrum while windows flicker to the beat.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#0b1130",
    color2: "#00e5ff",
    barCount: 18,
    glow: 0.4,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(8, Math.min(30, Math.round(settings.barCount)));
    const values = barValues(frame, settings, n);
    const baseY = h * 0.34;
    const usable = w * 0.92;
    const slot = usable / n;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const towerW = slot * 0.72;
      const towerH = (h * 0.16 + v * h * 0.52) * (1 + env.beat * 0.04 * settings.beatResponse);
      const x = -usable / 2 + i * slot + (slot - towerW) / 2;
      const grad = ctx.createLinearGradient(0, baseY - towerH, 0, baseY);
      grad.addColorStop(0, alpha(colorAt(settings, 0.8), 0.15 + v * 0.55));
      grad.addColorStop(1, alpha(settings.color1, 0.85));
      ctx.fillStyle = grad;
      ctx.fillRect(x, baseY - towerH, towerW, towerH);
      // windows
      const rows = Math.floor(towerH / (towerW * 0.32));
      const cols = 3;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const lit = hash01(i * 131 + r * 17 + c * 7 + Math.floor(env.time * 2) * 3);
          if (lit > 0.62 - v * 0.25) {
            ctx.fillStyle = alpha("#ffe9a8", 0.35 + lit * 0.4);
            ctx.fillRect(
              x + towerW * 0.16 + c * towerW * 0.28,
              baseY - towerH + r * towerW * 0.32 + towerW * 0.1,
              towerW * 0.16,
              towerW * 0.18,
            );
          }
        }
      }
      // roof beacon on strong towers
      if (v > 0.66) {
        ctx.fillStyle = alpha("#ff4d5e", 0.5 + env.beat * 0.5);
        ctx.beginPath();
        ctx.arc(x + towerW / 2, baseY - towerH - 3, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // ground line
    ctx.fillStyle = alpha(settings.color2, 0.35);
    ctx.fillRect(-usable / 2, baseY, usable, 2);
    ctx.restore();
  },
};

/* Layered Radial Spectrum --------------------------------------------------- */

const layeredRadial: Visualizer = {
  id: "layered-radial-spectrum",
  name: "Layered Radial Spectrum",
  category: "Spectrum & Equalizer",
  description:
    "Three radial spectrum layers rotate at different depths like a sound mandala.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#00e5ff",
    color2: "#7a5cff",
    color3: "#ff2d95",
    barCount: 120,
    radius: 0.18,
    glow: 0.55,
    rotationSpeed: 0.2,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const n = Math.max(24, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const baseR = settings.radius * minDim;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.lineCap = "round";
    for (let layer = 0; layer < 3; layer++) {
      const rot = env.time * settings.rotationSpeed * (layer - 1) * 1.2;
      const r0 = baseR * (1 + layer * 0.42);
      const amp = minDim * (0.2 - layer * 0.045);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rot;
        const v = values[(i + layer * 8) % n];
        const r1 = r0 + v * amp * (1 + env.beat * 0.1 * settings.beatResponse);
        ctx.strokeStyle = alpha(colorAt(settings, (i / n + layer * 0.2) % 1), 0.32 + v * 0.58);
        ctx.lineWidth = minDim * 0.006 * (1 - layer * 0.22);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    // soft core
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, baseR * 1.1);
    grad.addColorStop(0, alpha(settings.color1, 0.35 + frame.rms * 0.3));
    grad.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

/* Organic Spectrum Rings ------------------------------------------------------ */

const organicRings: Visualizer = {
  id: "organic-spectrum-rings",
  name: "Organic Spectrum Rings",
  category: "Spectrum & Equalizer",
  description:
    "Blobby organic rings wobble like living membranes shaped by the frequency bands.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00ffa3",
    color2: "#7a5cff",
    barCount: 10,
    radius: 0.3,
    glow: 0.45,
    speed: 0.8,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const rings = Math.max(4, Math.min(14, Math.round(settings.barCount)));
    const pts = 64;
    const values = barValues(frame, settings, pts);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let ring = 0; ring < rings; ring++) {
      const t = ring / (rings - 1);
      const baseR = settings.radius * minDim * (0.25 + t * 0.75);
      ctx.beginPath();
      for (let i = 0; i <= pts; i++) {
        const idx = i % pts;
        const a = (i / pts) * Math.PI * 2;
        const wobble =
          Math.sin(a * 3 + env.time * settings.speed + ring * 1.3) * 0.08 +
          Math.sin(a * 5 - env.time * settings.speed * 1.4 + ring) * 0.05;
        const r =
          baseR *
          (1 + wobble * settings.motionIntensity + values[idx] * 0.3 * (1 + env.beat * 0.15 * settings.beatResponse));
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * 0.92;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = alpha(colorAt(settings, t), 0.35 + 0.5 * Math.sin(t * Math.PI));
      ctx.lineWidth = 2 + (1 - t) * 4;
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* Spectrum Tunnel 3D ---------------------------------------------------------- */

const tunnel3d: Visualizer = {
  id: "spectrum-tunnel-3d",
  name: "Spectrum Tunnel 3D",
  category: "Spectrum & Equalizer",
  description:
    "Rectangular spectrum rings rush past in perspective - a tunnel built from sound.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "rainbow",
    strokeWidth: 2.5,
    speed: 1,
    glow: 0.5,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const rings = 14;
    const travel = (env.time * settings.speed * 0.3) % 1;
    const values = barValues(frame, settings, 4);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let r = 0; r < rings; r++) {
      const depth = (r / rings + travel) % 1;
      const persp = Math.pow(depth, 1.7);
      const rw = w * (0.06 + persp * 0.92);
      const rh = h * (0.06 + persp * 0.92);
      const fade = Math.sin(depth * Math.PI) * 0.95;
      const swell = 1 + env.beat * 0.08 * settings.beatResponse * (1 - depth);
      ctx.strokeStyle = alpha(colorAt(settings, depth), fade);
      ctx.lineWidth = settings.strokeWidth * (0.5 + depth * 1.6);
      roundedRectPath(
        ctx,
        (-rw / 2) * swell,
        (-rh / 2) * swell,
        rw * swell,
        rh * swell,
        Math.min(rw, rh) * 0.18,
      );
      ctx.stroke();
    }
    // corner accents reacting to the four band regions
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const len = Math.min(w, h) * (0.06 + values[i] * 0.16);
      ctx.strokeStyle = alpha(colorAt(settings, i / 3), 0.7);
      ctx.lineWidth = settings.strokeWidth * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * len * 0.6, Math.sin(a) * len * 0.6);
      ctx.lineTo(Math.cos(a) * len * 1.6, Math.sin(a) * len * 1.6);
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* Frequency-Reactive Typography ---------------------------------------------- */

const frequencyType: Visualizer = {
  id: "frequency-typography",
  name: "Frequency Typography",
  category: "Cinematic & Creative",
  description:
    "The words BASS, MID, HIGH and BEAT scale and colour with their own frequency energy.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "rainbow",
    glow: 0.5,
    speed: 1,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const words: [string, number][] = [
      ["BASS", frame.bass * settings.bassSensitivity],
      ["MID", frame.mid * settings.midSensitivity],
      ["HIGH", frame.treble * settings.trebleSensitivity],
      ["BEAT", env.beat * settings.beatResponse],
    ];
    const baseSize = Math.min(w, h) * 0.115;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const total = words.length;
    for (let i = 0; i < total; i++) {
      const [word, energyRaw] = words[i];
      const energy = Math.min(1.2, energyRaw);
      const y = (i - (total - 1) / 2) * baseSize * 1.5;
      const skew = Math.sin(env.time * settings.speed * 1.1 + i * 1.4) * w * 0.014 * settings.motionIntensity;
      const size = baseSize * (1 + energy * 0.5);
      ctx.save();
      ctx.translate(skew, y);
      // ghost echo
      ctx.fillStyle = alpha(colorAt(settings, i / (total - 1)), 0.14);
      ctx.font = `800 ${size * 1.25}px system-ui, sans-serif`;
      ctx.fillText(word, 0, 0);
      // main word
      ctx.fillStyle = alpha(colorAt(settings, i / (total - 1)), 0.5 + energy * 0.5);
      ctx.font = `800 ${size}px system-ui, sans-serif`;
      ctx.shadowColor = colorAt(settings, i / (total - 1));
      ctx.shadowBlur = settings.glow * 40 * (0.3 + energy);
      ctx.fillText(word, 0, 0);
      ctx.shadowBlur = 0;
      // meter bar under word
      const meterW = baseSize * 3.4;
      ctx.fillStyle = alpha("#ffffff", 0.12);
      ctx.fillRect(-meterW / 2, size * 0.72, meterW, baseSize * 0.08);
      ctx.fillStyle = alpha(colorAt(settings, i / (total - 1)), 0.85);
      ctx.fillRect(-meterW / 2, size * 0.72, meterW * Math.min(1, energy), baseSize * 0.08);
      ctx.restore();
    }
    ctx.restore();
  },
};

/* Prismatic Shards ------------------------------------------------------------- */

interface ShardState {
  shards: { x: number; y: number; r: number; spin: number; size: number; hue: number }[];
}

const prismaticShards: Visualizer = {
  id: "prismatic-shards",
  name: "Prismatic Shards",
  category: "Geometric & Abstract",
  description:
    "Translucent glass shards rotate and refract colour, flashing light on the beat.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "rainbow",
    glow: 0.5,
    bloom: 0.35,
    particleDensity: 1,
    rotationSpeed: 0.3,
  },
  createState(): ShardState {
    const shards = [];
    for (let i = 0; i < 22; i++) {
      shards.push({
        x: (hash01(i * 3 + 1) - 0.5) * 1.8,
        y: (hash01(i * 5 + 2) - 0.5) * 1.8,
        r: hash01(i * 7 + 3) * Math.PI * 2,
        spin: (hash01(i * 11 + 4) - 0.5) * 1.4,
        size: 0.35 + hash01(i * 13 + 5) * 0.85,
        hue: hash01(i * 17 + 6),
      });
    }
    return { shards };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as ShardState;
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const count = Math.round(state.shards.length * Math.min(2, settings.particleDensity));

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const s = state.shards[i % state.shards.length];
      const a = s.r + env.time * s.spin * settings.rotationSpeed;
      const drift = Math.sin(env.time * 0.3 + i) * minDim * 0.03;
      const x = (s.x * w) / 2.4 + drift;
      const y = (s.y * h) / 2.4 + Math.cos(env.time * 0.24 + i) * minDim * 0.025;
      const size = s.size * minDim * 0.13 * (1 + frame.energy * settings.motionIntensity * 0.4 + env.beat * 0.12 * settings.beatResponse);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      const grad = ctx.createLinearGradient(-size, -size, size, size);
      const c = colorAt(settings, (s.hue + env.time * 0.04) % 1);
      grad.addColorStop(0, alpha(c, 0.32));
      grad.addColorStop(0.5, alpha("#ffffff", 0.16));
      grad.addColorStop(1, alpha(c, 0.14));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.62, size * 0.5);
      ctx.lineTo(-size * 0.72, size * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  },
};

/* Hex Pulse Grid --------------------------------------------------------------- */

const hexGrid: Visualizer = {
  id: "hex-pulse-grid",
  name: "Hex Pulse Grid",
  category: "Geometric & Abstract",
  description:
    "A honeycomb grid where hexagons light up in rippling waves from the centre.",
  aspects: ["landscape", "portrait", "square"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    barCount: 14,
    glow: 0.4,
    speed: 1,
    beatResponse: 1,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const cols = Math.max(6, Math.min(18, Math.round(settings.barCount)));
    const size = (minDim * 0.9) / cols;
    const rowH = size * 0.866;
    const rows = Math.ceil(h / rowH) + 2;
    const rippleT = (env.time * settings.speed * 0.7) % 2.4;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols + 1; c++) {
        const x = -(cols * size) / 2 + c * size * 1.5;
        const y = -(rows * rowH) / 2 + r * rowH + (c % 2 === 1 ? rowH / 2 : 0);
        const dist = Math.hypot(x, y) / (minDim * 0.75);
        const wave = Math.max(0, 1 - Math.abs(dist - rippleT) * 2.2);
        const band = Math.floor((c / cols) * 4);
        const energy = band === 0 ? frame.bass : band === 1 ? frame.mid : band === 2 ? frame.treble : frame.rms;
        const glow = wave * (0.4 + energy * settings.motionIntensity + env.beat * 0.25 * settings.beatResponse);
        const rr = size * 0.42;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
          const hx = x + Math.cos(a) * rr;
          const hy = y + Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        if (glow > 0.06) {
          ctx.fillStyle = alpha(colorAt(settings, c / cols), Math.min(0.85, glow * 0.75));
          ctx.fill();
        }
        ctx.strokeStyle = alpha(colorAt(settings, c / cols), 0.12 + glow * 0.6);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    ctx.restore();
  },
};

export const EXPERIMENTAL_A: Visualizer[] = [
  landscape3d,
  gyroscope,
  molecules,
  architecture,
  layeredRadial,
  organicRings,
  tunnel3d,
  frequencyType,
  prismaticShards,
  hexGrid,
];
