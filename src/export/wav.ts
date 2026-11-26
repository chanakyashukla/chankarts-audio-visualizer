// WAV reader for the decode cache (RIFF PCM 16/24-bit and 32-bit float).

export interface PcmData {
  sampleRate: number;
  /** One Float32Array per channel, normalized -1..1. */
  channels: Float32Array[];
}

export function parseWav(buffer: ArrayBuffer): PcmData {
  const view = new DataView(buffer);
  if (view.byteLength < 44) throw new Error("not a WAV file");
  const tag = (o: number) =>
    String.fromCharCode(view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2), view.getUint8(o + 3));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("not a WAV file");

  let offset = 12;
  let format = 0;
  let channels = 2;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataLength = 0;

  while (offset + 8 <= view.byteLength) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    if (id === "fmt ") {
      format = view.getUint16(offset + 8, true);
      channels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitsPerSample = view.getUint16(offset + 22, true);
    } else if (id === "data") {
      dataOffset = offset + 8;
      dataLength = Math.min(size, view.byteLength - dataOffset);
    }
    offset += 8 + size + (size % 2);
  }
  if (dataOffset < 0) throw new Error("WAV has no data chunk");
  if (format !== 1 && format !== 3) throw new Error(`unsupported WAV format code ${format}`);

  const bytesPerSample = bitsPerSample / 8;
  const frameCount = Math.floor(dataLength / (bytesPerSample * channels));
  const out: Float32Array[] = [];
  for (let c = 0; c < channels; c++) out.push(new Float32Array(frameCount));

  for (let f = 0; f < frameCount; f++) {
    for (let c = 0; c < channels; c++) {
      const o = dataOffset + (f * channels + c) * bytesPerSample;
      let v = 0;
      if (format === 3 && bitsPerSample === 32) {
        v = view.getFloat32(o, true);
      } else if (bitsPerSample === 16) {
        v = view.getInt16(o, true) / 32768;
      } else if (bitsPerSample === 24) {
        const b0 = view.getUint8(o);
        const b1 = view.getUint8(o + 1);
        const b2 = view.getUint8(o + 2);
        v = ((b2 << 24) | (b1 << 16) | (b0 << 8)) / 2147483648;
      } else if (bitsPerSample === 32) {
        v = view.getInt32(o, true) / 2147483648;
      } else if (bitsPerSample === 8) {
        v = (view.getUint8(o) - 128) / 128;
      }
      out[c][f] = v;
    }
  }
  return { sampleRate, channels: out };
}
