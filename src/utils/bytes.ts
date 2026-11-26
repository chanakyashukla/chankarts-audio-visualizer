// Byte helpers.

/** Chunked base64 decode - avoids per-char mapper overhead on large buffers. */
export function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/** Decode base64 straight into an ArrayBuffer. */
export function b64ToArrayBuffer(b64: string): ArrayBuffer {
  return b64ToBytes(b64).buffer as ArrayBuffer;
}
