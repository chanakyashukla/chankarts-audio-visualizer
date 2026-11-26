// Category E - Cinematic & Creative visualizers.

import type { Visualizer } from "../../types";
import { SIMPLE_COLOR_CONTROLS, controlsFor } from "../engine/settings";
import {
  alpha,
  applyCommonTransform,
  applyGlow,
  barValues,
  colorAt,
  hash01,
  roundedRectPath,
} from "../engine/helpers";

const APPEARANCE = controlsFor([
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
  "blur",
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

/* 25. Cinematic Audio Horizon -------------------------------------------------- */

const cinematicHorizon: Visualizer = {
  id: "cinematic-audio-horizon",
  name: "Cinematic Audio Horizon",
  category: "Cinematic & Creative",
  description:
    "A widescreen dawn: a glowing sun rises with the bass over a mirror-still horizon.",
  controls: [...SIMPLE_COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#ff8a00",
    color2: "#ff2d95",
    glow: 0.5,
    speed: 0.5,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const horizon = h * 0.08;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // sky gradient
    const sky = ctx.createLinearGradient(0, -h / 2, 0, horizon);
    sky.addColorStop(0, "#0b0e1f");
    sky.addColorStop(1, alpha(settings.color2, 0.5));
    ctx.fillStyle = sky;
    ctx.fillRect(-w / 2, -h / 2, w, h / 2 + horizon);

    // sun
    const sunR =
      Math.min(w, h) *
      (0.1 + frame.bass * settings.bassSensitivity * 0.05 + env.beat * 0.012 * settings.beatResponse);
    const sunY = horizon - sunR * 0.35;
    const sunGrad = ctx.createRadialGradient(0, sunY, sunR * 0.1, 0, sunY, sunR * 2.4);
    sunGrad.addColorStop(0, alpha(settings.color1, 1));
    sunGrad.addColorStop(0.35, alpha(settings.color1, 0.55));
    sunGrad.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(0, sunY, sunR * 2.4, 0, Math.PI * 2);
    ctx.fill();
    // sun disc with band slicing
    const discGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    discGrad.addColorStop(0, "#ffe6a1");
    discGrad.addColorStop(1, settings.color1);
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(0, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(11,14,31,0.35)";
    for (let i = 0; i < 5; i++) {
      const y = sunY - sunR + (i + 1) * (sunR * 0.36);
      ctx.fillRect(-sunR, y, sunR * 2, sunR * 0.055 * (1 + frame.mid * settings.midSensitivity));
    }
    ctx.restore();

    // water: mirrored sun streaks
    const water = ctx.createLinearGradient(0, horizon, 0, h / 2);
    water.addColorStop(0, alpha(settings.color2, 0.55));
    water.addColorStop(1, "#05060f");
    ctx.fillStyle = water;
    ctx.fillRect(-w / 2, horizon, w, h / 2 - horizon);
    const streaks = 26;
    for (let i = 0; i < streaks; i++) {
      const t = i / streaks;
      const y = horizon + Math.pow(t, 1.6) * (h / 2 - horizon);
      const spread = sunR * (0.5 + t * 3.4);
      const shimmer =
        Math.sin(env.time * settings.speed * 2 + i * 1.7) * spread * 0.18 +
        Math.sin(env.time * settings.speed * 3.3 + i * 0.9) * spread * 0.08;
      ctx.fillStyle = alpha(settings.color1, (1 - t) * 0.32 * (0.6 + frame.energy));
      ctx.fillRect(-spread / 2 + shimmer, y, spread, Math.max(1, (h / 2 - horizon) / streaks * 0.42));
    }

    // stars
    for (let i = 0; i < 90; i++) {
      const sx = (hash01(i * 3 + 1) - 0.5) * w;
      const sy = -h / 2 + hash01(i * 5 + 2) * (h / 2 + horizon - sunR * 2) * 0.85;
      const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(env.time * (0.6 + hash01(i * 7)) + i));
      ctx.fillStyle = alpha("#ffffff", tw);
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }

    // horizontal spectrum line on horizon
    const n = 64;
    const values = barValues(frame, settings, n);
    ctx.strokeStyle = alpha(settings.color1, 0.8);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i / (n - 1)) * w;
      const y = horizon - values[i] * h * 0.05;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  },
};

/* 26. Album Artwork with Reactive Spectrum ---------------------------------------- */

const artworkSpectrum: Visualizer = {
  id: "album-artwork-reactive",
  name: "Album Artwork Spectrum",
  category: "Cinematic & Creative",
  description:
    "The album cover floats centre stage with a reactive mirrored spectrum and drifting sparks.",
  controls: [...SIMPLE_COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#00e5ff",
    color2: "#7a5cff",
    glow: 0.5,
    barCount: 64,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const artSize = minDim * 0.42;
    const art = env.media.artwork;
    const pulse = 1 + env.beat * 0.03 * settings.beatResponse + frame.bass * settings.bassSensitivity * 0.02;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // glow frame behind artwork
    const frameSize = artSize * pulse;
    const glowGrad = ctx.createRadialGradient(0, 0, frameSize * 0.3, 0, 0, frameSize * 1.15);
    glowGrad.addColorStop(0, alpha(settings.color1, 0.28 + frame.energy * 0.22));
    glowGrad.addColorStop(1, alpha(settings.color1, 0));
    ctx.fillStyle = glowGrad;
    ctx.fillRect(-frameSize * 1.15, -frameSize * 1.15, frameSize * 2.3, frameSize * 2.3);

    const ax = -frameSize / 2;
    const ay = -frameSize / 2 - h * 0.03;
    ctx.save();
    roundedRectPath(ctx, ax, ay, frameSize, frameSize, frameSize * 0.06);
    ctx.clip();
    if (art && art.complete && art.naturalWidth > 0) {
      ctx.drawImage(art, ax, ay, frameSize, frameSize);
    } else {
      // honest placeholder when no artwork is loaded
      ctx.fillStyle = "#141a33";
      ctx.fillRect(ax, ay, frameSize, frameSize);
      const grad = ctx.createLinearGradient(ax, ay, ax + frameSize, ay + frameSize);
      grad.addColorStop(0, alpha(settings.color1, 0.25));
      grad.addColorStop(1, alpha(settings.color2, 0.25));
      ctx.fillStyle = grad;
      ctx.fillRect(ax, ay, frameSize, frameSize);
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.font = `${frameSize * 0.16}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♪", 0, ay + frameSize / 2);
    }
    ctx.restore();
    ctx.strokeStyle = alpha(settings.color1, 0.6);
    ctx.lineWidth = 2;
    roundedRectPath(ctx, ax, ay, frameSize, frameSize, frameSize * 0.06);
    ctx.stroke();

    // mirrored spectrum beneath
    const n = Math.max(16, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const totalW = frameSize * 1.35;
    const barW = totalW / n;
    const baseY = frameSize / 2 - h * 0.03 + minDim * 0.06;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const bh = v * minDim * 0.14;
      const x = -totalW / 2 + i * barW;
      ctx.fillStyle = alpha(colorAt(settings, i / (n - 1)), 0.9);
      ctx.fillRect(x + barW * 0.15, baseY, barW * 0.7, bh);
      ctx.fillStyle = alpha(colorAt(settings, i / (n - 1)), 0.28);
      ctx.fillRect(x + barW * 0.15, baseY + 2, barW * 0.7, -bh * 0.4);
    }

    // drifting sparks
    for (let i = 0; i < 40; i++) {
      const t = (env.time * settings.particleSpeed * 0.12 + hash01(i * 3)) % 1;
      const x = (hash01(i * 5 + 2) - 0.5) * w * 0.9;
      const y = h / 2 - t * h * 0.9;
      ctx.fillStyle = alpha(colorAt(settings, hash01(i * 7)), (1 - t) * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + hash01(i * 11) * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
};

/* 27. Retro CRT Visualizer --------------------------------------------------------- */

const retroCrt: Visualizer = {
  id: "retro-crt",
  name: "Retro CRT Visualizer",
  category: "Cinematic & Creative",
  description:
    "A phosphor-green CRT monitor: scanlines, screen glow and an equalizer from 1982.",
  controls: [...SIMPLE_COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "mono",
    color1: "#33ff66",
    barCount: 24,
    glow: 0.6,
    speed: 0.8,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const screenW = w * 0.82;
    const screenH = h * 0.72;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // bezel
    ctx.fillStyle = "#101319";
    roundedRectPath(ctx, -screenW / 2 - 18, -screenH / 2 - 18, screenW + 36, screenH + 36, 26);
    ctx.fill();
    ctx.fillStyle = "#1a1f29";
    roundedRectPath(ctx, -screenW / 2 - 8, -screenH / 2 - 8, screenW + 16, screenH + 16, 18);
    ctx.fill();

    // screen
    const flicker = 0.92 + 0.08 * Math.sin(env.time * 60 * settings.speed) * Math.sin(env.time * 13);
    const screenGrad = ctx.createRadialGradient(0, 0, screenH * 0.1, 0, 0, screenW * 0.72);
    screenGrad.addColorStop(0, `rgba(8, 20, 12, ${flicker})`);
    screenGrad.addColorStop(1, "rgba(3, 8, 5, 1)");
    ctx.fillStyle = screenGrad;
    roundedRectPath(ctx, -screenW / 2, -screenH / 2, screenW, screenH, 14);
    ctx.fill();

    // EQ bars with phosphor persistence feel
    const n = Math.max(8, Math.min(48, Math.round(settings.barCount)));
    const values = barValues(frame, settings, n);
    const usableW = screenW * 0.86;
    const barW = usableW / n;
    const baseY = screenH * 0.32;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      const segH = screenH * 0.022;
      const segs = Math.max(1, Math.round(v * 16));
      for (let s = 0; s < segs; s++) {
        const y = baseY - s * segH * 1.35;
        const fade = s / 16;
        const restore = applyGlow(ctx, settings, settings.color1);
        ctx.fillStyle = alpha(settings.color1, 0.35 + fade * 0.65);
        ctx.fillRect(-usableW / 2 + i * barW + barW * 0.18, y, barW * 0.64, segH);
        restore();
      }
    }

    // scanlines
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    for (let y = -screenH / 2; y < screenH / 2; y += 3.2) {
      ctx.fillRect(-screenW / 2, y, screenW, 1.4);
    }
    // rolling bright band
    const rollY = ((env.time * settings.speed * 0.22) % 1) * screenH * 1.2 - screenH * 0.6;
    const rollGrad = ctx.createLinearGradient(0, rollY - 26, 0, rollY + 26);
    rollGrad.addColorStop(0, "rgba(255,255,255,0)");
    rollGrad.addColorStop(0.5, "rgba(255,255,255,0.06)");
    rollGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = rollGrad;
    roundedRectPath(ctx, -screenW / 2, -screenH / 2, screenW, screenH, 14);
    ctx.fill();

    // corner glow + vignette
    const vign = ctx.createRadialGradient(0, 0, screenH * 0.3, 0, 0, screenW * 0.72);
    vign.addColorStop(0, "rgba(0,0,0,0)");
    vign.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vign;
    roundedRectPath(ctx, -screenW / 2, -screenH / 2, screenW, screenH, 14);
    ctx.fill();

    // brand text
    ctx.fillStyle = alpha(settings.color1, 0.5);
    ctx.font = `600 ${screenH * 0.032}px "Courier New", monospace`;
    ctx.textAlign = "left";
    ctx.fillText("CHANKARTS VISION-80", -screenW / 2 + 16, screenH / 2 - 12);
    ctx.restore();
  },
};

/* 28. Glitch Spectrum ---------------------------------------------------------------- */

interface GlitchState {
  slices: { y: number; h: number; dx: number; life: number }[];
}

const glitchSpectrum: Visualizer = {
  id: "glitch-spectrum",
  name: "Glitch Spectrum",
  category: "Cinematic & Creative",
  description:
    "Bars tear apart with RGB channel split and datamosh slices that detonate on the beat.",
  controls: [...SIMPLE_COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "solid",
    color1: "#00e5ff",
    color2: "#ff2d95",
    barCount: 56,
    glow: 0.35,
    beatResponse: 1.4,
  },
  createState(): GlitchState {
    return { slices: [] };
  },
  render(ctx, frame, settings, env, stateRaw): void {
    const state = stateRaw as GlitchState;
    const w = env.width;
    const h = env.height;
    const n = Math.max(16, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const totalW = w * 0.84;
    const barW = totalW / n;
    const baseY = h * 0.3;

    if (env.beat > 0.75) {
      for (let i = 0; i < 3; i++) {
        state.slices.push({
          y: (Math.random() - 0.5) * h * 0.7,
          h: 6 + Math.random() * 26,
          dx: (Math.random() - 0.5) * w * 0.12 * settings.motionIntensity,
          life: 0.18 + Math.random() * 0.22,
        });
      }
      if (state.slices.length > 24) state.slices.splice(0, state.slices.length - 24);
    }

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    const drawBars = (offsetX: number, color: string, alphaMul: number, blend: GlobalCompositeOperation) => {
      ctx.globalCompositeOperation = blend;
      for (let i = 0; i < n; i++) {
        const v = values[i] * (0.85 + 0.3 * hash01(i + Math.floor(env.time * 14)));
        const bh = Math.max(3, v * h * 0.5);
        ctx.fillStyle = alpha(color, alphaMul);
        ctx.fillRect(-totalW / 2 + i * barW + offsetX, baseY - bh, barW * 0.82, bh);
      }
      ctx.globalCompositeOperation = "source-over";
    };

    const split = (2 + frame.energy * 10) * settings.motionIntensity;
    drawBars(-split, settings.color2, 0.75, "lighter");
    drawBars(split, settings.color1, 0.8, "lighter");
    drawBars(0, "#ffffff", 0.5 + env.beat * 0.3, "lighter");

    // glitch slices displace copies of strips
    for (const s of state.slices) {
      s.life -= env.dt;
      if (s.life <= 0) continue;
      ctx.fillStyle = `rgba(255,255,255,${s.life * 0.22})`;
      ctx.fillRect(-totalW / 2 + s.dx, s.y, totalW, s.h);
      ctx.fillStyle = alpha(settings.color1, s.life * 0.35);
      ctx.fillRect(-totalW / 2 - s.dx * 1.6, s.y + 2, totalW, s.h * 0.4);
    }
    state.slices = state.slices.filter((s) => s.life > 0);

    // noise blocks
    const noiseCount = Math.round(6 + frame.treble * settings.trebleSensitivity * 14);
    for (let i = 0; i < noiseCount; i++) {
      const nx = (hash01(i * 3 + Math.floor(env.time * 20)) - 0.5) * w;
      const ny = (hash01(i * 7 + Math.floor(env.time * 20)) - 0.5) * h;
      const nw = 2 + hash01(i * 11) * 26;
      ctx.fillStyle = `rgba(255,255,255,${0.05 + hash01(i * 13) * 0.12})`;
      ctx.fillRect(nx, ny, nw, 2 + hash01(i * 17) * 5);
    }
    ctx.restore();
  },
};

/* 29. Vinyl Record Visualizer -------------------------------------------------------- */

const vinylRecord: Visualizer = {
  id: "vinyl-record",
  name: "Vinyl Record Visualizer",
  category: "Cinematic & Creative",
  description:
    "A record spins on the platter with real grooves, a swinging tonearm and a spectrum halo.",
  controls: [...SIMPLE_COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "gradient",
    color1: "#7a5cff",
    color2: "#00e5ff",
    glow: 0.4,
    rotationSpeed: 0.6,
    radius: 0.32,
    barCount: 72,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const minDim = Math.min(w, h);
    const R = settings.radius * minDim;
    const spin = env.time * settings.rotationSpeed * 1.2;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);

    // platter shadow
    const shadow = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.25);
    shadow.addColorStop(0, "rgba(0,0,0,0.55)");
    shadow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // vinyl disc
    const disc = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
    disc.addColorStop(0, "#15151c");
    disc.addColorStop(0.75, "#0c0c11");
    disc.addColorStop(1, "#050507");
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();

    // grooves
    for (let i = 0; i < 26; i++) {
      const r = R * (0.34 + (i / 26) * 0.62);
      const shimmer = 0.05 + 0.05 * Math.sin(spin * 2 + i * 0.7);
      ctx.strokeStyle = `rgba(255,255,255,${shimmer})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // spinning highlight
    const hx = Math.cos(spin) * R * 0.62;
    const hy = Math.sin(spin) * R * 0.62;
    const hi = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * 0.5);
    hi.addColorStop(0, "rgba(255,255,255,0.14)");
    hi.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hi;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();

    // label (uses artwork colours when available)
    const labelR = R * 0.33;
    const label = ctx.createRadialGradient(0, 0, labelR * 0.2, 0, 0, labelR);
    label.addColorStop(0, settings.color1);
    label.addColorStop(1, settings.color2);
    ctx.fillStyle = label;
    ctx.beginPath();
    ctx.arc(0, 0, labelR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.arc(0, 0, labelR * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // spectrum halo around the disc
    const n = Math.max(24, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    ctx.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - spin * 0.25;
      const v = values[i];
      const r0 = R * 1.06;
      const r1 = r0 + v * R * 0.32 * (1 + env.beat * 0.15 * settings.beatResponse);
      ctx.strokeStyle = alpha(colorAt(settings, i / n), 0.85);
      ctx.lineWidth = minDim * 0.006;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // tonearm
    const armAngle = -0.55 + Math.sin(env.time * settings.rotationSpeed * 0.1) * 0.06;
    const pivotX = R * 1.18;
    const pivotY = -R * 0.92;
    const tipX = Math.cos(armAngle) * R * 0.55 - R * 0.12;
    const tipY = Math.sin(armAngle) * R * 0.55 + R * 0.12;
    const restore = applyGlow(ctx, settings, settings.color2);
    ctx.strokeStyle = "rgba(220,225,235,0.9)";
    ctx.lineWidth = minDim * 0.012;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    restore();
    ctx.fillStyle = "rgba(220,225,235,0.95)";
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, minDim * 0.022, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = settings.color1;
    ctx.beginPath();
    ctx.arc(tipX, tipY, minDim * 0.014, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

/* 30. Kinetic Typography Visualizer ---------------------------------------------------- */

const kineticTypography: Visualizer = {
  id: "kinetic-typography",
  name: "Kinetic Typography Visualizer",
  category: "Cinematic & Creative",
  description:
    "The title explodes into kinetic type: stacked echoes of the word pulse and colour with the beat.",
  controls: [...SIMPLE_COLOR_CONTROLS, ...APPEARANCE, ...ANIMATION],
  defaultSettings: {
    colorMode: "rainbow",
    glow: 0.55,
    speed: 1,
    barCount: 40,
  },
  render(ctx, frame, settings, env): void {
    const w = env.width;
    const h = env.height;
    const word = (
      settings.overlay.customText.trim() ||
      settings.overlay.titleText.trim() ||
      "CHANKARTS"
    ).toUpperCase();
    const rows = 7;
    const fs = h * 0.115;

    ctx.save();
    applyCommonTransform(ctx, settings, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = rows - 1; i >= 0; i--) {
      const t = i / (rows - 1);
      const echo =
        i === 0
          ? 1
          : 0.28 * (1 - t) + 0.08 * Math.sin(env.time * settings.speed * 2 - i * 0.9);
      const scale =
        1 -
        t * 0.12 +
        env.beat * 0.1 * settings.beatResponse * (i === 0 ? 1 : 0.4) +
        frame.mid * settings.midSensitivity * 0.05;
      const y = (i - (rows - 1) / 2) * fs * 0.62 - h * 0.02;
      const drift = Math.sin(env.time * settings.speed * 0.8 + i * 1.2) * w * 0.012 * settings.motionIntensity;
      ctx.save();
      ctx.translate(drift, y);
      ctx.scale(scale, scale);
      const color = colorAt(settings, (t + env.time * 0.05) % 1);
      const restore = applyGlow(ctx, settings, color);
      ctx.fillStyle = alpha(color, echo);
      ctx.font = `800 ${fs}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(word, 0, 0);
      restore();
      ctx.restore();
    }
    // beat-reactive underline of bars
    const n = Math.max(16, Math.round(settings.barCount));
    const values = barValues(frame, settings, n);
    const totalW = w * 0.62;
    const barW = totalW / n;
    const baseY = h * 0.34;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      ctx.fillStyle = alpha(colorAt(settings, i / n), 0.7);
      ctx.fillRect(-totalW / 2 + i * barW, baseY, barW * 0.7, v * h * 0.08 + 2);
    }
    ctx.restore();
  },
};

export const CINEMATIC_VISUALIZERS: Visualizer[] = [
  cinematicHorizon,
  artworkSpectrum,
  retroCrt,
  glitchSpectrum,
  vinylRecord,
  kineticTypography,
];
