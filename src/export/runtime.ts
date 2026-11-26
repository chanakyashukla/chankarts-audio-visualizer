// Export runtime bus: while an export runs, the preview pipeline stands down
// so rendering and encoding get the machine's full resources.

let active = false;
const listeners = new Set<(v: boolean) => void>();

export function setExportActive(v: boolean): void {
  if (active === v) return;
  active = v;
  for (const cb of listeners) cb(v);
}

export function isExportActive(): boolean {
  return active;
}

export function subscribeExportActive(cb: (v: boolean) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
