// Portrait (9:16) compositions - intentionally designed for vertical video
// (Reels, Shorts, TikTok). These are not cropped landscape renderers.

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

/* P1. Portrait Frequency Waterfall ------------------------------------------ */

const waterfall: Visualizer = {
  id: "portrait-frequency-waterfall",
  name: "Frequency Waterfall",
  category: "Portrait & Vertical",
  description:
    "Spectral energy cascades down the full height of the frame like a luminous waterfall.",
  aspects: ["portrait"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "rainbow",
    barCount: 22,
    speed: 1,
    glow: 0.35,
    opacity: 0.92,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const cols = Math.max(10, Math.min(40, Math.round(settings.barCount)));
    const rows = 30;
    const values = barValues(frame, settings, cols);
    const cellW = (w * 0.92) / cols;
    const cellH = (h * 0.86) / rows;
    const scroll = (env.time * settings.speed * 6 * settings.motionIntensity) % cellH;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let c = 0; c < cols; c++) {
      const v = values[c];
      const trail = v * rows * 1.15;
      for (let r = 0; r < rows; r++) {
        const y = -h * 0.43 + r * cellH + scroll;
        const fade = 1 - r / rows;
        const level = Math.min(1, Math.max(0, trail / rows - r / rows) * 2.2) * fade;
        if (level <= 0.02) continue;
        const x = -w * 0.46 + c * cellW;
        ctx.fillStyle = alpha(colorAt(settings, (r / rows + c / cols) * 0.5), level * 0.85);
        roundedRectPath(ctx, x + cellW * 0.12, y, cellW * 0.76, cellH * 0.82, cellW * 0.2);
        ctx.fill();
      }
    }
    ctx.restore();
  },
};

/* P2. Portrait Spectrum Column ---------------------------------------------- */

const spectrumColumn: Visualizer = {
  id: "portrait-spectrum-column",
  name: "Vertical Spectrum Column",
  category: "Portrait & Vertical",
  description:
    "A central vertical column of mirrored bars squeezes and stretches with the music.",
  aspects: ["portrait"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    barCount: 26,
    glow: 0.55,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(12, Math.min(48, Math.round(settings.barCount)));
    const values = barValues(frame, settings, n);
    const colW = w * 0.3 * settings.scale;
    const segH = (h * 0.88) / n;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const y = -h * 0.44 + i * segH;
      const half = colW * (0.28 + v * 0.72 * (1 + env.beat * 0.1 * settings.beatResponse));
      const t = i / (n - 1);
      ctx.fillStyle = alpha(colorAt(settings, t), 0.9);
      ctx.fillRect(-half, y + segH * 0.08, half * 2, segH * 0.84);
      // side ticks
      ctx.fillStyle = alpha(colorAt(settings, t), 0.35);
      ctx.fillRect(-half - w * 0.06 - v * w * 0.16, y + segH * 0.28, v * w * 0.16, segH * 0.44);
      ctx.fillRect(half + w * 0.06, y + segH * 0.28, v * w * 0.16, segH * 0.44);
    }
    // core spine
    ctx.fillStyle = alpha(settings.color1, 0.5 + env.beat * 0.3);
    ctx.fillRect(-2, -h * 0.46, 4, h * 0.92);
    ctx.restore();
  },
};

/* P3. Portrait Circular Spectrum -------------------------------------------- */

const circularPortrait: Visualizer = {
  id: "portrait-circular-spectrum",
  name: "Portrait Circular Spectrum",
  category: "Portrait & Vertical",
  description:
    "A circular spectrum centred high in the frame with breathing rings and a bass halo.",
  aspects: ["portrait"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "neon",
    neonPalette: "cyber",
    radius: 0.32,
    barCount: 110,
    rotationSpeed: 0.15,
    glow: 0.6,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(24, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const cx = settings.posX * w;
    const cy = -h * 0.2 + settings.posY * h;
    const R = settings.radius * w;
    const rot = env.time * settings.rotationSpeed;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = values[i];
      const r0 = R;
      const r1 = R + v * w * 0.34 * (1 + env.beat * 0.12 * settings.beatResponse);
      ctx.strokeStyle = alpha(colorAt(settings, i / n), 0.35 + v * 0.6);
      ctx.lineWidth = (w / n) * 0.62;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    // inner breathing rings
    for (let k = 0; k < 3; k++) {
      const rr = R * (0.62 - k * 0.16) * (1 + frame.bass * settings.bassSensitivity * 0.12);
      ctx.strokeStyle = alpha(settings.color2, 0.5 - k * 0.13);
      ctx.lineWidth = 2.5 - k * 0.6;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // footer line of energy for the lower frame
    const wave = waveValues(frame, 64);
    ctx.strokeStyle = alpha(settings.color1, 0.4);
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const x = -w / 2 + (i / 63) * w;
      const y = h * 0.36 + wave[i] * h * 0.05;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  },
};

/* P4. Portrait Waveform Tunnel ---------------------------------------------- */

const verticalTunnel: Visualizer = {
  id: "portrait-waveform-tunnel",
  name: "Vertical Waveform Tunnel",
  category: "Portrait & Vertical",
  description:
    "Waveform rings recede upward through a vertical tunnel you fall into with the beat.",
  aspects: ["portrait"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#7a5cff",
    color2: "#00e5ff",
    strokeWidth: 2.5,
    speed: 1,
    glow: 0.5,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const rings = 12;
    const pts = 48;
    const wave = waveValues(frame, pts);
    const travel = (env.time * settings.speed * 0.25) % 1;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    for (let r = 0; r < rings; r++) {
      const depth = (r / rings + travel) % 1;
      const scale = 0.14 + depth * 1.15;
      const y = -h * 0.42 + depth * h * 0.85;
      const rx = w * 0.42 * scale;
      const ry = h * 0.075 * scale;
      const fade = Math.sin(depth * Math.PI) * 0.95;
      ctx.strokeStyle = alpha(colorAt(settings, depth), fade);
      ctx.lineWidth = settings.strokeWidth * (0.5 + depth);
      ctx.beginPath();
      for (let i = 0; i <= pts; i++) {
        const a = (i / pts) * Math.PI * 2;
        const v = wave[i % pts];
        const x = Math.cos(a) * rx * (1 + v * 0.3 * settings.motionIntensity);
        const yy = y + Math.sin(a) * ry * (1 + v * 0.5);
        if (i === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  },
};

/* P5. Portrait Floating Artwork ---------------------------------------------- */

const floatingArtPortrait: Visualizer = {
  id: "portrait-floating-art",
  name: "Floating Artwork Portrait",
  tier: "premium",
  category: "Portrait & Vertical",
  description:
    "The album cover floats centre-frame with reactive light beams above and particles below.",
  aspects: ["portrait"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#ff2d95",
    color2: "#7a5cff",
    glow: 0.55,
    barCount: 24,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const art = env.media.artwork;
    const size = w * 0.62 * settings.scale;
    const cy = -h * 0.02 + settings.posY * h + Math.sin(env.time * 0.8) * h * 0.012;
    const pulse = 1 + env.beat * 0.035 * settings.beatResponse;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    // light beams above
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 7; i++) {
      const x = (i / 6 - 0.5) * w * 0.85;
      const sway = Math.sin(env.time * settings.speed + i * 1.3) * w * 0.05;
      const grad = ctx.createLinearGradient(0, -h * 0.48, 0, cy - size / 2);
      grad.addColorStop(0, alpha(colorAt(settings, i / 7), 0.001));
      grad.addColorStop(1, alpha(colorAt(settings, i / 7), 0.14 + frame.energy * 0.22));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.02 + sway, -h * 0.48);
      ctx.lineTo(x + w * 0.02 + sway, -h * 0.48);
      ctx.lineTo(x + w * 0.09, cy - size * 0.4);
      ctx.lineTo(x - w * 0.09, cy - size * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // artwork card
    const s = size * pulse;
    if (art && art.complete && art.naturalWidth > 0) {
      ctx.save();
      ctx.shadowColor = alpha(settings.color1, 0.6);
      ctx.shadowBlur = 40 * settings.glow;
      roundedRectPath(ctx, -s / 2, cy - s / 2, s, s, s * 0.05);
      ctx.clip();
      ctx.drawImage(art, -s / 2, cy - s / 2, s, s);
      ctx.restore();
      ctx.strokeStyle = alpha(settings.color1, 0.7);
      ctx.lineWidth = 3;
      roundedRectPath(ctx, -s / 2, cy - s / 2, s, s, s * 0.05);
      ctx.stroke();
    } else {
      const grad = ctx.createLinearGradient(-s / 2, cy - s / 2, s / 2, cy + s / 2);
      grad.addColorStop(0, alpha(settings.color1, 0.6));
      grad.addColorStop(1, alpha(settings.color2, 0.35));
      ctx.fillStyle = grad;
      roundedRectPath(ctx, -s / 2, cy - s / 2, s, s, s * 0.05);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.font = `${s * 0.2}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♪", 0, cy);
    }

    // reactive bars below
    const n = Math.max(12, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const totalW = w * 0.8;
    const barW = totalW / n;
    const baseY = cy + s * 0.72;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const bh = v * h * 0.12;
      ctx.fillStyle = alpha(colorAt(settings, i / n), 0.85);
      ctx.fillRect(-totalW / 2 + i * barW, baseY, barW * 0.7, bh);
      ctx.fillStyle = alpha(colorAt(settings, i / n), 0.25);
      ctx.fillRect(-totalW / 2 + i * barW, baseY + 3, barW * 0.7, -bh * 0.38);
    }

    // particles below
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 36; i++) {
      const t = (env.time * 0.07 * settings.particleSpeed + hash01(i * 3)) % 1;
      const x = (hash01(i * 5 + 1) - 0.5) * w * 0.9;
      const y = h * 0.48 - t * h * 0.28;
      ctx.fillStyle = alpha(colorAt(settings, hash01(i * 7)), (1 - t) * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, 1 + hash01(i * 11) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  },
};

/* P6. Portrait Cascading Particles ------------------------------------------- */

const cascadingParticles: Visualizer = {
  id: "portrait-cascading-particles",
  name: "Cascading Particle Field",
  category: "Portrait & Vertical",
  description:
    "Streams of luminous particles rain down the frame, accelerating with the energy.",
  aspects: ["portrait"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "rainbow",
    glow: 0.5,
    particleDensity: 1.2,
    particleSpeed: 1,
  },
  createState(): { drops: { x: number; y: number; v: number; len: number; hue: number }[] } {
    const drops = [];
    for (let i = 0; i < 220; i++) {
      drops.push({
        x: hash01(i * 3 + 1),
        y: hash01(i * 5 + 2),
        v: 0.12 + hash01(i * 7 + 3) * 0.3,
        len: 0.02 + hash01(i * 11 + 4) * 0.06,
        hue: hash01(i * 13 + 5),
      });
    }
    return { drops };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as { drops: { x: number; y: number; v: number; len: number; hue: number }[] };
    const w = env.width;
    const h = env.height;
    const count = Math.round(state.drops.length * Math.min(2, settings.particleDensity));
    const speed = settings.particleSpeed * (0.6 + frame.energy * 1.6 + env.beat * 0.7 * settings.beatResponse);

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const d = state.drops[i % state.drops.length];
      d.y = (d.y + d.v * speed * env.dt * 2.2) % 1.15;
      const x = (d.x - 0.5) * w;
      const y = (d.y - 0.575) * h;
      const len = d.len * h * (0.6 + frame.rms * 1.2);
      const grad = ctx.createLinearGradient(x, y - len, x, y);
      const c = colorAt(settings, d.hue);
      grad.addColorStop(0, alpha(c, 0));
      grad.addColorStop(1, alpha(c, 0.8));
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.2 + frame.treble * settings.trebleSensitivity * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y - len);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  },
};

/* P7. Portrait Light Beams ---------------------------------------------------- */

const lightBeams: Visualizer = {
  id: "portrait-light-beams",
  name: "Vertical Light Beams",
  category: "Portrait & Vertical",
  description:
    "Full-height columns of light rise and fall with individual frequency bands.",
  aspects: ["portrait"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "multi",
    color1: "#00e5ff",
    color2: "#7a5cff",
    color3: "#ff2d95",
    barCount: 12,
    glow: 0.65,
    bloom: 0.35,
    opacity: 0.92,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const n = Math.max(5, Math.min(20, Math.round(settings.barCount)));
    const values = barValues(frame, settings, n);
    const usable = w * 0.86;
    const slot = usable / n;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const x = -usable / 2 + i * slot + slot * 0.5;
      const beamW = slot * (0.34 + v * 0.3);
      const top = -h * 0.47;
      const bottom = h * 0.47;
      const intensity = 0.16 + v * 0.6 * settings.motionIntensity;
      const grad = ctx.createLinearGradient(0, top, 0, bottom);
      const c = colorAt(settings, i / (n - 1));
      grad.addColorStop(0, alpha(c, 0));
      grad.addColorStop(0.42, alpha(c, intensity));
      grad.addColorStop(0.72, alpha(c, intensity * (1 + env.beat * settings.beatResponse * 0.6)));
      grad.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(x - beamW / 2, top, beamW, bottom - top);
      // bright core
      ctx.fillStyle = alpha("#ffffff", v * 0.22);
      ctx.fillRect(x - beamW * 0.1, top, beamW * 0.2, bottom - top);
    }
    ctx.restore();
    ctx.restore();
  },
};

/* P8. Portrait Cinematic Landscape --------------------------------------------- */

const portraitLandscape: Visualizer = {
  id: "portrait-cinematic-landscape",
  name: "Portrait Frequency Landscape",
  category: "Portrait & Vertical",
  description:
    "A cinematic horizon built for vertical framing: glowing sun, layered ridges, tall sky.",
  aspects: ["portrait"],
  controls: [...SIMPLE_COLOR_CONTROLS, ...MOTION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#ff8a00",
    color2: "#ff2d95",
    glow: 0.45,
    speed: 0.6,
    barCount: 28,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const horizon = h * 0.16;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    // sky
    const sky = ctx.createLinearGradient(0, -h / 2, 0, horizon);
    sky.addColorStop(0, "#0b0e1f");
    sky.addColorStop(0.62, alpha(settings.color2, 0.32));
    sky.addColorStop(1, alpha(settings.color1, 0.55));
    ctx.fillStyle = sky;
    ctx.fillRect(-w / 2, -h / 2, w, h / 2 + horizon);

    // sun (upper third for portrait balance)
    const sunR = w * (0.17 + frame.bass * settings.bassSensitivity * 0.05 + env.beat * 0.012 * settings.beatResponse);
    const sunY = horizon - sunR * 1.9;
    const sunGrad = ctx.createRadialGradient(0, sunY, sunR * 0.2, 0, sunY, sunR * 2.6);
    sunGrad.addColorStop(0, alpha(settings.color1, 0.95));
    sunGrad.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = sunGrad;
    ctx.fillRect(-w / 2, sunY - sunR * 2.6, w, sunR * 5.2);

    // layered ridges
    const n = Math.max(12, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    for (let layer = 0; layer < 3; layer++) {
      const baseY = horizon - layer * h * 0.045;
      const stepX = w / n;
      const grad = ctx.createLinearGradient(0, baseY - h * 0.14, 0, baseY);
      grad.addColorStop(0, alpha(layer === 2 ? settings.color1 : settings.color2, 0.8 - layer * 0.18));
      grad.addColorStop(1, alpha(layer === 2 ? settings.color1 : settings.color2, 0.1));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-w / 2, baseY);
      for (let i = 0; i <= n; i++) {
        const drift = Math.floor(env.time * settings.speed * 4 * (layer + 1));
        const v = values[(i + drift * (layer + 1)) % n];
        const x = -w / 2 + i * stepX;
        const y = baseY - v * h * (0.1 - layer * 0.018) * (1 + frame.mid * settings.midSensitivity * 0.6);
        if (i === 0) ctx.lineTo(x, y);
        else {
          const px = -w / 2 + (i - 1) * stepX;
          const py = baseY - values[(i - 1 + drift) % n] * h * (0.1 - layer * 0.018);
          ctx.quadraticCurveTo(px + stepX / 2, py, x, y);
        }
      }
      ctx.lineTo(w / 2, baseY);
      ctx.closePath();
      ctx.fill();
    }

    // water
    const water = ctx.createLinearGradient(0, horizon, 0, h / 2);
    water.addColorStop(0, alpha(settings.color2, 0.5));
    water.addColorStop(1, "#05060f");
    ctx.fillStyle = water;
    ctx.fillRect(-w / 2, horizon, w, h / 2 - horizon);
    for (let i = 0; i < 14; i++) {
      const t = i / 14;
      const y = horizon + Math.pow(t, 1.5) * (h / 2 - horizon);
      const spread = sunR * (0.4 + t * 2.2);
      const shimmer = Math.sin(env.time * settings.speed * 2 + i * 1.7) * spread * 0.16;
      ctx.fillStyle = alpha(settings.color1, (1 - t) * 0.3);
      ctx.fillRect(-spread / 2 + shimmer, y, spread, 3);
    }
    ctx.restore();
  },
};

export const PORTRAIT_VISUALIZERS: Visualizer[] = [
  waterfall,
  spectrumColumn,
  circularPortrait,
  verticalTunnel,
  floatingArtPortrait,
  cascadingParticles,
  lightBeams,
  portraitLandscape,
];
