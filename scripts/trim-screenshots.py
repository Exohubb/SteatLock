#!/usr/bin/env python3
"""
Trims trailing blank page background off each captured screenshot, so a
short page (e.g. the admin overview) isn't padded with hundreds of pixels
of empty background below its actual content. Keeps the full width;
only crops height, scanning from the bottom up for the first row that
isn't (close to) the flat page background color, then keeps a small
margin below it.
"""
import sys
from pathlib import Path
from PIL import Image

MARGIN = 28
TOLERANCE = 6  # per-channel difference allowed and still counted as "background"

def is_background_row(pixels, y, width, bg):
    for x in range(0, width, max(1, width // 40)):  # sample, not every pixel
        r, g, b = pixels[x, y][:3]
        if abs(r - bg[0]) > TOLERANCE or abs(g - bg[1]) > TOLERANCE or abs(b - bg[2]) > TOLERANCE:
            return False
    return True

def trim(path: Path):
    img = Image.open(path).convert("RGB")
    width, height = img.size
    pixels = img.load()
    bg = pixels[width - 2, height - 2][:3]  # bottom-right corner, reliably background

    last_content_row = 0
    for y in range(height - 1, -1, -1):
        if not is_background_row(pixels, y, width, bg):
            last_content_row = y
            break

    new_height = min(height, last_content_row + MARGIN)
    if new_height >= height - 2:
        print(f"{path.name}: no significant trailing blank space, left as-is ({width}x{height})")
        return
    cropped = img.crop((0, 0, width, new_height))
    cropped.save(path)
    print(f"{path.name}: {height} -> {new_height}")

if __name__ == "__main__":
    for arg in sys.argv[1:]:
        trim(Path(arg))
