// Small formatting and id helpers.

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function formatTime(seconds: number, withMillis = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const base =
    h > 0
      ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  if (!withMillis) return base;
  const ms = Math.floor((seconds - total) * 100);
  return `${base}.${String(ms).padStart(2, "0")}`;
}

/** Parse "mm:ss", "hh:mm:ss" or "mm:ss.xx" into seconds. */
export function parseTimecode(text: string): number | null {
  const clean = text.trim();
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:[.,]\d{1,3})?)$/.exec(clean);
  if (!m) return null;
  const hours = m[1] ? parseInt(m[1], 10) : 0;
  const minutes = parseInt(m[2], 10);
  const seconds = parseFloat(m[3].replace(",", "."));
  if (Number.isNaN(hours) || Number.isNaN(minutes) || Number.isNaN(seconds)) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

let idCounter = 0;
export function uid(prefix = "id"): string {
  idCounter += 1;
  const rand = Math.floor(Math.random() * 0xffffff).toString(36);
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${rand}`;
}

export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: A) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function basename(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

export function stripExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx > 0 ? fileName.slice(0, idx) : fileName;
}

/** Convert an absolute path to a "/"-style relative path against a base dir. */
export function toRelativePath(baseDir: string, absolutePath: string): string {
  const baseParts = baseDir.split(/[\\/]/).filter(Boolean);
  const pathParts = absolutePath.split(/[\\/]/).filter(Boolean);
  let i = 0;
  while (i < baseParts.length && i < pathParts.length && baseParts[i] === pathParts[i]) i += 1;
  const up = baseParts.length - i;
  const rest = pathParts.slice(i).join("/");
  return up === 0 ? rest : `${"../".repeat(up)}${rest}`;
}
