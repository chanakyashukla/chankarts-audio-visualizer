// Colour utilities - parsing, gradient construction and palettes.
// All offline; no external colour libraries.

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function parseColor(input: string, fallback: RGBA = { r: 255, g: 255, b: 255, a: 1 }): RGBA {
  const value = input.trim();
  const hex = HEX_RE.exec(value);
  if (hex) {
    let body = hex[1];
    if (body.length === 3) {
      body = body
        .split("")
        .map((c) => c + c)
        .join("");
    }
    return {
      r: parseInt(body.slice(0, 2), 16),
      g: parseInt(body.slice(2, 4), 16),
      b: parseInt(body.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgba = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (rgba) {
    const parts = rgba[1].split(",").map((p) => parseFloat(p.trim()));
    if (parts.length >= 3 && parts.every((n) => !Number.isNaN(n))) {
      return {
        r: clamp(parts[0], 0, 255),
        g: clamp(parts[1], 0, 255),
        b: clamp(parts[2], 0, 255),
        a: parts.length > 3 ? clamp(parts[3], 0, 1) : 1,
      };
    }
  }
  return { ...fallback };
}

export function toCss(c: RGBA): string {
  return `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${c.a})`;
}

export function toHex(c: RGBA): string {
  const h = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, "0");
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

export function mix(a: RGBA, b: RGBA, t: number): RGBA {
  const k = clamp(t, 0, 1);
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
    a: a.a + (b.a - a.a) * k,
  };
}

export function withAlpha(c: RGBA, alpha: number): RGBA {
  return { ...c, a: clamp(alpha, 0, 1) };
}

export function lighten(c: RGBA, amount: number): RGBA {
  return mix(c, { r: 255, g: 255, b: 255, a: c.a }, amount);
}

export function darken(c: RGBA, amount: number): RGBA {
  return mix(c, { r: 0, g: 0, b: 0, a: c.a }, amount);
}

export function hslToRgb(h: number, s: number, l: number): RGBA {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp(s, 0, 1);
  const ll = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255, a: 1 };
}

export function rainbow(t: number, alpha = 1): RGBA {
  return { ...hslToRgb(t * 360, 0.85, 0.6), a: alpha };
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Named neon palettes used by the "neon" colour mode. */
export const NEON_PALETTES: Record<string, { name: string; colors: string[] }> = {
  cyber: {
    name: "Cyber Night",
    colors: ["#00f0ff", "#ff00c8", "#7a00ff", "#00ffa3"],
  },
  sunset: {
    name: "Neon Sunset",
    colors: ["#ff2d95", "#ff8a00", "#ffe600", "#ff2d95"],
  },
  toxic: {
    name: "Toxic",
    colors: ["#a8ff00", "#00ff9d", "#00d0ff", "#a8ff00"],
  },
  vapor: {
    name: "Vapor",
    colors: ["#ff71ce", "#01cdfe", "#05ffa1", "#b967ff"],
  },
  ember: {
    name: "Ember",
    colors: ["#ff3d00", "#ff9100", "#ffd600", "#ff3d00"],
  },
  ice: {
    name: "Ice",
    colors: ["#7af0ff", "#2e6bff", "#b0a8ff", "#7af0ff"],
  },
};

export function paletteColors(id: string): string[] {
  return (NEON_PALETTES[id] ?? NEON_PALETTES.cyber).colors;
}

/**
 * Build a fill for a rect/path honouring the colour mode.
 * `t` (0..1) selects the position for solid/gradient sampling; rainbow mode
 * ignores the geometry and uses `t` as the hue.
 */
export function fillFor(
  ctx: CanvasRenderingContext2D,
  mode: string,
  colors: string[],
  rect: { x: number; y: number; w: number; h: number },
  gradientAngle: number,
  t: number,
): string | CanvasGradient {
  if (mode === "rainbow") {
    return toCss(rainbow(t));
  }
  if (mode === "mono" || mode === "solid" || colors.length === 1) {
    return colors[0];
  }
  if (mode === "neon") {
    const idx = Math.floor(t * (colors.length - 1) + 0.5);
    return colors[clamp(idx, 0, colors.length - 1)];
  }
  const angle = (gradientAngle * Math.PI) / 180;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const len = (Math.abs(Math.cos(angle)) * rect.w + Math.abs(Math.sin(angle)) * rect.h) / 2;
  const x0 = cx - Math.cos(angle) * len;
  const y0 = cy - Math.sin(angle) * len;
  const x1 = cx + Math.cos(angle) * len;
  const y1 = cy + Math.sin(angle) * len;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  const step = colors.length > 1 ? 1 / (colors.length - 1) : 1;
  colors.forEach((c, i) => grad.addColorStop(clamp(i * step, 0, 1), c));
  return grad;
}
