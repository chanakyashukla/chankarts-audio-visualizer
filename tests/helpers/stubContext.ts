// Recording stub of CanvasRenderingContext2D for headless renderer tests.

export interface StubContext extends CanvasRenderingContext2D {
  calls: string[];
  counts: Record<string, number>;
}

const METHODS = [
  "save",
  "restore",
  "translate",
  "rotate",
  "scale",
  "beginPath",
  "moveTo",
  "lineTo",
  "quadraticCurveTo",
  "bezierCurveTo",
  "closePath",
  "fill",
  "stroke",
  "fillRect",
  "clearRect",
  "strokeRect",
  "arc",
  "arcTo",
  "rect",
  "ellipse",
  "clip",
  "drawImage",
  "fillText",
  "strokeText",
  "setTransform",
  "resetTransform",
  "putImageData",
  "createImageData",
];

export function createStubContext(width = 640, height = 360): StubContext {
  const calls: string[] = [];
  const counts: Record<string, number> = {};
  const record =
    (name: string) =>
    (..._args: unknown[]): unknown => {
      calls.push(name);
      counts[name] = (counts[name] ?? 0) + 1;
      return undefined;
    };

  const target: Record<string, unknown> = {
    canvas: { width, height },
    calls,
    counts,
    measureText: (text: string) => ({ width: String(text).length * 12 }),
    createLinearGradient: () => ({ addColorStop: record("addColorStop") }),
    createRadialGradient: () => ({ addColorStop: record("addColorStop") }),
    createPattern: () => null,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  };
  for (const m of METHODS) {
    target[m] = record(m);
  }

  return target as unknown as StubContext;
}
