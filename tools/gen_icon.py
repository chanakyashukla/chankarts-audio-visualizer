#!/usr/bin/env python3
"""ChankArts Audio Visualizer - application icon generator.

Draws the ChankArts brand mark (dark studio squircle, neon spectrum ring,
equalizer bars) as a 1024x1024 master PNG, then produces every asset the
Tauri bundler needs:

  icons/32x32.png  icons/128x128.png  icons/128x128@2x.png
  icons/icon.icns  icons/icon.ico

Pure standard library (plus macOS `sips`/`iconutil` for the .icns).
Regenerate with:  python3 tools/gen_icon.py
"""

import math
import os
import struct
import subprocess
import sys
import zlib

SIZE = 1024
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src-tauri", "icons")


def lerp(a, b, t):
    return a + (b - a) * t


def mix(c1, c2, t):
    return tuple(lerp(c1[i], c2[i], t) for i in range(3))


def rounded_rect_mask(x, y, size, radius):
    """Signed coverage of a rounded square; 1 inside, 0 outside (AA edge)."""
    half = size / 2.0
    dx = abs(x - half) - (half - radius)
    dy = abs(y - half) - (half - radius)
    dx = max(dx, 0.0)
    dy = max(dy, 0.0)
    dist = math.hypot(dx, dy) - radius
    return min(max(0.5 - dist, 0.0), 1.0)


def hue_color(h):
    h = h % 1.0
    i = int(h * 6.0) % 6
    f = h * 6.0 - int(h * 6.0)
    q = 1.0 - f
    if i == 0:
        return (255 * 1.0, 255 * f, 0)
    if i == 1:
        return (255 * q, 255 * 1.0, 0)
    if i == 2:
        return (0, 255 * 1.0, 255 * f)
    if i == 3:
        return (0, 255 * q, 255 * 1.0)
    if i == 4:
        return (255 * f, 0, 255 * 1.0)
    return (255 * 1.0, 0, 255 * q)


def neon(t):
    """Brand gradient: cyan -> violet -> magenta (t in 0..1)."""
    stops = [(0.0, (0, 229, 255)), (0.5, (122, 92, 255)), (1.0, (255, 45, 152))]
    if t <= stops[0][0]:
        return stops[0][1]
    for i in range(len(stops) - 1):
        (t0, c0), (t1, c1) = stops[i], stops[i + 1]
        if t0 <= t <= t1:
            return mix(c0, c1, (t - t0) / (t1 - t0))
    return stops[-1][1]


def draw():
    px = bytearray(SIZE * SIZE * 4)
    cx = cy = SIZE / 2.0

    for y in range(SIZE):
        for x in range(SIZE):
            i = (y * SIZE + x) * 4
            cover = rounded_rect_mask(x + 0.5, y + 0.5, SIZE, 224)
            if cover <= 0:
                px[i:i + 4] = b"\x00\x00\x00\x00"
                continue

            # Studio-dark background with a subtle vertical gradient.
            t_bg = y / SIZE
            r, g, b = mix((11, 14, 31), (20, 26, 51), t_bg)

            dx = x + 0.5 - cx
            dy = y + 0.5 - cy
            dist = math.hypot(dx, dy)
            ang = (math.atan2(dy, dx) / (2 * math.pi)) + 0.5

            # Neon spectrum ring (r 296..372) modulated like a radial EQ.
            ring_w = 76.0
            ring_r = 334.0
            band = abs(dist - ring_r)
            if band < ring_w:
                mod = 0.72 + 0.28 * math.sin(ang * 2 * math.pi * 8) * math.sin(ang * 2 * math.pi * 3 + 1.2)
                inner = 1.0 - (band / ring_w) ** 2
                c = neon(ang)
                glow = inner * mod
                r = lerp(r, c[0], glow)
                g = lerp(g, c[1], glow)
                b = lerp(b, c[2], glow)

            # Soft outer glow halo.
            halo = max(0.0, 1.0 - abs(dist - ring_r) / (ring_w * 3.2))
            if halo > 0:
                c = neon(ang)
                k = halo ** 2 * 0.18
                r = lerp(r, c[0], k)
                g = lerp(g, c[1], k)
                b = lerp(b, c[2], k)

            # Equalizer bars inside the ring (5 bars, rounded).
            heights = [0.42, 0.66, 1.0, 0.78, 0.52]
            bar_w = 62.0
            gap = 34.0
            total_w = 5 * bar_w + 4 * gap
            bx0 = cx - total_w / 2.0
            for k in range(5):
                h = heights[k] * 300.0
                bx = bx0 + k * (bar_w + gap)
                by = cy + 170.0 - h
                rx = max(bx - x - 0.5, 0.0, x + 0.5 - (bx + bar_w))
                ry = max(by - y - 0.5, 0.0, y + 0.5 - (cy + 170.0))
                d = math.hypot(rx, ry) - 24.0
                cov = min(max(0.5 - d, 0.0), 1.0)
                if cov > 0:
                    c = neon(k / 4.0 * 0.85 + 0.08)
                    tt = max(0.0, min(1.0, (y - by) / max(h, 1.0)))
                    c = mix(c, mix(c, (255, 255, 255), 0.25), 1.0 - tt)
                    r = lerp(r, c[0], cov)
                    g = lerp(g, c[1], cov)
                    b = lerp(b, c[2], cov)

            px[i] = int(max(0, min(255, r)))
            px[i + 1] = int(max(0, min(255, g)))
            px[i + 2] = int(max(0, min(255, b)))
            px[i + 3] = int(255 * cover)
    return px


def write_png(path, width, height, rgba):
    def chunk(tag, data):
        out = struct.pack(">I", len(data)) + tag + data
        return out + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # filter type 0
        raw.extend(rgba[y * stride:(y + 1) * stride])
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def box_resize(rgba, src, dst):
    out = bytearray(dst * dst * 4)
    ratio = src / dst
    for y in range(dst):
        y0 = int(y * ratio)
        y1 = max(y0 + 1, int((y + 1) * ratio))
        for x in range(dst):
            x0 = int(x * ratio)
            x1 = max(x0 + 1, int((x + 1) * ratio))
            r = g = b = a = 0
            n = 0
            for yy in range(y0, min(y1, src)):
                for xx in range(x0, min(x1, src)):
                    i = (yy * src + xx) * 4
                    al = rgba[i + 3]
                    r += rgba[i] * al
                    g += rgba[i + 1] * al
                    b += rgba[i + 2] * al
                    a += al
                    n += 1
            o = (y * dst + x) * 4
            if a > 0:
                out[o] = r // a
                out[o + 1] = g // a
                out[o + 2] = b // a
            out[o + 3] = a // n
    return out


def write_icns(iconset_dir, out_path):
    subprocess.run(["iconutil", "-c", "icns", iconset_dir, "-o", out_path], check=True)


def write_ico(png_256, png_32, out_path):
    entries = [(png_32, 32), (png_256, 256)]
    count = len(entries)
    out = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    blobs = []
    for data, size in entries:
        dim = 0 if size >= 256 else size
        out += struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset)
        blobs.append(data)
        offset += len(data)
    for data in blobs:
        out += data
    with open(out_path, "wb") as f:
        f.write(out)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print("drawing 1024x1024 master icon...")
    master = draw()
    write_png(os.path.join(OUT_DIR, "icon-master.png"), SIZE, SIZE, master)

    sizes = {
        "32x32.png": 32,
        "128x128.png": 128,
        "128x128@2x.png": 256,
    }
    for name, size in sizes.items():
        data = master if size == SIZE else box_resize(master, SIZE, size)
        write_png(os.path.join(OUT_DIR, name), size, size, data)
        print(f"wrote {name}")

    # iconset for .icns
    iconset = os.path.join(OUT_DIR, "icon.iconset")
    os.makedirs(iconset, exist_ok=True)
    icns_map = {
        "icon_16x16.png": 16,
        "icon_16x16@2x.png": 32,
        "icon_32x32.png": 32,
        "icon_32x32@2x.png": 64,
        "icon_128x128.png": 128,
        "icon_128x128@2x.png": 256,
        "icon_256x256.png": 256,
        "icon_256x256@2x.png": 512,
        "icon_512x512.png": 512,
        "icon_512x512@2x.png": 1024,
    }
    cache = {}
    for name, size in icns_map.items():
        if size not in cache:
            cache[size] = master if size == SIZE else box_resize(master, SIZE, size)
        write_png(os.path.join(iconset, name), size, size, cache[size])
    try:
        write_icns(iconset, os.path.join(OUT_DIR, "icon.icns"))
        print("wrote icon.icns")
    except (subprocess.CalledProcessError, FileNotFoundError) as e:
        print(f"WARNING: icns generation failed ({e}); macOS bundling needs it", file=sys.stderr)

    write_ico(
        open(os.path.join(OUT_DIR, "128x128@2x.png"), "rb").read(),
        open(os.path.join(OUT_DIR, "32x32.png"), "rb").read(),
        os.path.join(OUT_DIR, "icon.ico"),
    )
    print("wrote icon.ico")
    print("done.")


if __name__ == "__main__":
    main()
