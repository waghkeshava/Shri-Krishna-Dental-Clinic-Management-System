import os
import struct
import zlib
import math

def create_png(width, height, rgba_bytes):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    raw_rows = []
    stride = width * 4
    for y in range(height):
        raw_rows.append(b'\x00' + rgba_bytes[y * stride : (y + 1) * stride])
    compressed = zlib.compress(b''.join(raw_rows), 9)

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', compressed) + chunk(b'IEND', b'')

def render_icon(size):
    buf = bytearray(size * size * 4)
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    r_corner = size * 0.22
    half = size / 2.0 - size * 0.04

    for y in range(size):
        for x in range(size):
            # Rounded square SDF
            dx = abs(x - cx) - (half - r_corner)
            dy = abs(y - cy) - (half - r_corner)
            ox = max(dx, 0.0)
            oy = max(dy, 0.0)
            dist = math.hypot(ox, oy) + min(max(dx, dy), 0.0) - r_corner

            if dist > 1.0:
                continue

            alpha = max(0.0, min(1.0, 1.0 - dist))
            # Gradient from deep teal (#0d9488) top-left to medical blue (#0284c7) bottom-right
            t = ((x / size) * 0.55 + (y / size) * 0.45)
            bg_r = int(13 * (1 - t) + 2 * t)
            bg_g = int(148 * (1 - t) + 132 * t)
            bg_b = int(136 * (1 - t) + 199 * t)

            # Draw stylized tooth silhouette in white
            nx = (x - cx) / (size * 0.34)
            ny = (y - cy) / (size * 0.34)

            # Tooth crown + two roots
            in_tooth = False
            # Upper crown (two rounded lobes + body)
            if -0.82 <= ny <= 0.25 and abs(nx) <= 0.85:
                # Top dip at center
                top_y = -0.78 + 0.16 * math.exp(-((nx / 0.28) ** 2))
                # Side curve narrowing toward root
                max_x = 0.82 - 0.15 * max(0.0, ny)
                if ny >= top_y and abs(nx) <= max_x:
                    # Corner rounding
                    if ny < -0.45:
                        lx = abs(nx) - 0.38
                        ly = ny - (-0.42)
                        if math.hypot(max(0.0, abs(lx) - 0.12), ly) < 0.36 or abs(nx) <= 0.42:
                            in_tooth = True
                    else:
                        in_tooth = True
            # Two roots going downward
            if 0.15 <= ny <= 0.95:
                root_spread = 0.34 + 0.08 * (ny - 0.15)
                root_w = 0.26 * (1.0 - (ny - 0.15) / 1.05)
                if abs(abs(nx) - root_spread) <= root_w:
                    in_tooth = True

            # Small teal medical cross inside tooth center
            in_cross = False
            if in_tooth:
                if (abs(nx) <= 0.11 and -0.40 <= ny <= 0.04) or (abs(ny + 0.18) <= 0.11 and abs(nx) <= 0.26):
                    in_cross = True

            if in_cross:
                r, g, b = 13, 148, 136
            elif in_tooth:
                r, g, b = 255, 255, 255
            else:
                r, g, b = bg_r, bg_g, bg_b

            idx = (y * size + x) * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = int(alpha * 255)

    return create_png(size, size, bytes(buf))

def build_ico(png_map, out_path):
    sizes = sorted(png_map.keys())
    header = struct.pack('<HHH', 0, 1, len(sizes))
    offset = 6 + 16 * len(sizes)
    entries = []
    blobs = []
    for sz in sizes:
        data = png_map[sz]
        w_byte = 0 if sz >= 256 else sz
        h_byte = 0 if sz >= 256 else sz
        entry = struct.pack('<BBBBHHII', w_byte, h_byte, 0, 0, 1, 32, len(data), offset)
        entries.append(entry)
        blobs.append(data)
        offset += len(data)
    with open(out_path, 'wb') as f:
        f.write(header)
        for e in entries:
            f.write(e)
        for b in blobs:
            f.write(b)

os.makedirs('build', exist_ok=True)
pngs = {s: render_icon(s) for s in (16, 32, 48, 64, 128, 256)}
with open('build/icon.png', 'wb') as f:
    f.write(pngs[256])
build_ico(pngs, 'build/icon.ico')
print('Generated build/icon.png and build/icon.ico')
