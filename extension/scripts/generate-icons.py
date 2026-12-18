#!/usr/bin/env python3
"""Write teal-tile, white jot-mark PNGs. Stdlib only."""
import struct
import zlib
from pathlib import Path

# Soft teal field (hsl 174 52% 48%) — color, not a black tile.
# Off-white mark so the jot stays crisp at 16px.
TILE = (59, 186, 171, 255)
MARK = (247, 255, 252, 255)
TRANSPARENT = (0, 0, 0, 0)


def png(width, height, pixels):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + bytes(row) for row in pixels)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def fill_rect(grid, x0, y0, x1, y1, color, radius=0):
    w = len(grid[0]) // 4
    h = len(grid)
    for y in range(max(0, y0), min(h, y1)):
        for x in range(max(0, x0), min(w, x1)):
            if radius:
                dx = min(x - x0, x1 - 1 - x)
                dy = min(y - y0, y1 - 1 - y)
                if dx < radius and dy < radius:
                    if (radius - dx) ** 2 + (radius - dy) ** 2 > radius ** 2:
                        continue
            i = x * 4
            grid[y][i : i + 4] = color


def fill_circle(grid, cx, cy, r, color):
    w = len(grid[0]) // 4
    h = len(grid)
    r2 = r * r
    for y in range(max(0, cy - r), min(h, cy + r + 1)):
        for x in range(max(0, cx - r), min(w, cx + r + 1)):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r2:
                i = x * 4
                grid[y][i : i + 4] = color


def render(size):
    grid = [bytearray(TRANSPARENT * size) for _ in range(size)]
    tile_r = max(2, round(size * 0.22))
    fill_rect(grid, 0, 0, size, size, TILE, tile_r)

    fill_circle(grid, round(size * 0.32), round(size * 0.30), max(2, round(size * 0.11)), MARK)
    bar_x0 = round(size * 0.52)
    bar_x1 = round(size * 0.70)
    bar_y0 = round(size * 0.15)
    bar_y1 = round(size * 0.85)
    fill_rect(grid, bar_x0, bar_y0, bar_x1, bar_y1, MARK, max(1, round(size * 0.055)))
    return png(size, size, grid)


def main():
    out = Path(__file__).resolve().parent.parent / "icons"
    out.mkdir(exist_ok=True)
    for size in (16, 32, 48, 128):
        (out / f"icon-{size}.png").write_bytes(render(size))
        print(f"wrote icons/icon-{size}.png")


if __name__ == "__main__":
    main()
