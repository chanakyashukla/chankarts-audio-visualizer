// Minimal iterative radix-2 FFT (real input, Hann window) used to build
// deterministic analysis frames for video export.

const hannCache = new Map<number, Float32Array>();

function hannWindow(n: number): Float32Array {
  let w = hannCache.get(n);
  if (!w) {
    w = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    }
    hannCache.set(n, w);
  }
  return w;
}

/** In-place complex FFT. re/im are Float32Array of power-of-two length. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  if (n <= 1) return;
  // bit reversal
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < len / 2; k++) {
        const uRe = re[i + k];
        const uIm = im[i + k];
        const vRe = re[i + k + len / 2] * curRe - im[i + k + len / 2] * curIm;
        const vIm = re[i + k + len / 2] * curIm + im[i + k + len / 2] * curRe;
        re[i + k] = uRe + vRe;
        im[i + k] = uIm + vIm;
        re[i + k + len / 2] = uRe - vRe;
        im[i + k + len / 2] = uIm - vIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

const MIN_DB = -90;
const MAX_DB = -8;

/**
 * Windowed FFT of `samples` (length = fftSize) → magnitudes normalized 0..1,
 * matching the preview's AnalyserNode byte range (-90 dB .. -8 dB).
 */
export function spectrumFromSamples(
  samples: Float32Array,
  fftSize: number,
  out?: Float32Array,
): Float32Array {
  const bins = fftSize >> 1;
  const result = out && out.length === bins ? out : new Float32Array(bins);
  const window = hannWindow(fftSize);
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    re[i] = (samples[i] ?? 0) * window[i];
  }
  fft(re, im);
  for (let i = 0; i < bins; i++) {
    const mag = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / (fftSize / 2);
    const db = 20 * Math.log10(mag + 1e-12);
    result[i] = clamp01((db - MIN_DB) / (MAX_DB - MIN_DB));
  }
  return result;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
