"""Build the Paper Den v2 warm-paper shelf loop and poster (build-time helper).

Optional dependencies: pillow, imageio-ffmpeg
    python scripts/build_v2_media.py
"""
from __future__ import annotations

import math
import random
from pathlib import Path

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "app" / "static" / "v2" / "media"
W, H, FPS, SECONDS = 1280, 720, 24, 10
FRAMES = FPS * SECONDS
PAPER = (244, 241, 234)
INK = (20, 20, 20)
COBALT = (31, 63, 176)
VERMILION = (210, 74, 46)
OCHRE = (214, 160, 60)

random.seed(11)


def paper_base() -> Image.Image:
    img = Image.new("RGB", (W, H), PAPER)
    px = img.load()
    for y in range(H):
        for x in range(W):
            # soft warm light from top-left, tiny paper fibres
            light = 1.0 - 0.035 * (x / W) - 0.03 * (y / H)
            n = (random.random() - 0.5) * 5
            px[x, y] = (
                max(0, min(255, int(PAPER[0] * light + n))),
                max(0, min(255, int(PAPER[1] * light + n))),
                max(0, min(255, int(PAPER[2] * (light - 0.005) + n))),
            )
    return img


def shelf_layer(themes: list[tuple[int, int, int]]) -> Image.Image:
    """A wide strip of loose book spines, drawn with slightly wandering lines."""
    lw, lh = 1500, 300
    layer = Image.new("RGBA", (lw, lh), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x = 8
    i = 0
    while x < lw - 20:
        bw = random.randint(30, 58)
        bh = random.randint(112, 206)
        col = themes[i % len(themes)]
        alpha = random.randint(18, 34)
        top = lh - 24 - bh
        d.rectangle([x, top, x + bw, lh - 24], fill=(col[0], col[1], col[2], alpha), outline=(INK[0], INK[1], INK[2], 48), width=1)
        # spine bands and a small loose motif
        d.line([(x + 3, top + 18), (x + bw - 3, top + 19)], fill=(255, 255, 255, 46), width=2)
        d.line([(x + 3, lh - 56), (x + bw - 3, lh - 55)], fill=(INK[0], INK[1], INK[2], 50), width=1)
        cx, cy = x + bw // 2, top + bh // 2
        r = random.randint(6, 12)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 70), width=2)
        d.line([(x + 6, top + 26), (x + 6, lh - 32)], fill=(255, 255, 255, 36), width=1)
        x += bw + random.randint(3, 8)
        i += 1
    # shelf floor lines
    d.line([(0, lh - 24), (lw, lh - 25)], fill=(INK[0], INK[1], INK[2], 42), width=2)
    d.line([(0, lh - 20), (lw, lh - 21)], fill=(INK[0], INK[1], INK[2], 16), width=1)
    return layer.filter(ImageFilter.GaussianBlur(0.6))


def ink_curve(draw: ImageDraw.ImageDraw, color, phase: float, y0: float, amp: float, speed: float, width: int = 2, offset: float = 0.0) -> None:
    pts = []
    for x in range(-20, W + 21, 16):
        t = x / W
        y = y0 + math.sin(t * 5.2 + phase * speed + offset) * amp + math.sin(t * 12.3 - phase * 0.7 + offset * 2) * amp * 0.22
        pts.append((x, y))
    draw.line(pts, fill=color, width=width, joint="curve")


def frame(index: int, base: Image.Image, shelf: Image.Image, vignette: Image.Image) -> Image.Image:
    p = index / FRAMES
    phase = p * 2 * math.pi
    img = base.copy()

    # drifting loose ink curves
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    ink_curve(d, COBALT + (36,), phase, 126, 26, 1.0, 2, 0.2)
    ink_curve(d, COBALT + (20,), phase, 156, 20, 1.0, 1, 1.6)
    ink_curve(d, VERMILION + (28,), phase, 250, 18, 0.8, 2, 3.4)
    ink_curve(d, INK + (16,), phase, 560, 14, 0.7, 1, 5.1)

    # a few quiet orbiting specks
    for k in range(12):
        cycle = (k * 0.137 + p) % 1.0
        px = (k * 173 + 80 * math.sin(phase + k * 1.3)) % W
        py = H - 40 - cycle * (H - 120)
        r = 1.3 + (k % 3) * 0.6
        fade = math.sin(math.pi * cycle) ** 0.7
        d.ellipse([px - r, py - r, px + r, py + r], fill=COBALT + (int(60 * fade),))

    # shelf strip sits low in the window and drifts slowly
    strip = shelf.crop((80, 0, 80 + W, shelf.height))
    y = H - shelf.height + 34 + round(5 * math.sin(phase))
    x = round(18 * math.sin(phase + 0.6))
    shelf_canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    shelf_canvas.paste(strip, (x, y), strip)
    # soft paper haze over the shelf so it stays a backdrop
    haze = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(haze)
    hd.rectangle([0, H - 190, W, H], fill=PAPER + (88,))
    shelf_canvas = Image.alpha_composite(shelf_canvas, haze)

    img = Image.alpha_composite(img.convert("RGBA"), shelf_canvas)
    img = Image.alpha_composite(img, overlay)
    img = Image.alpha_composite(img, vignette)
    return img.convert("RGB")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    base = paper_base()
    shelf = shelf_layer([INK, COBALT, VERMILION, OCHRE, COBALT, (70, 90, 120)])
    vignette = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # gentle edge shading, transparent centre
    vd = ImageDraw.Draw(vignette)
    vd.rectangle([0, 0, W, H], fill=(40, 30, 18, 16))
    hole = Image.new("L", (W, H), 0)
    hd = ImageDraw.Draw(hole)
    hd.ellipse([-120, -100, W + 120, H + 100], fill=255)
    hole = hole.filter(ImageFilter.GaussianBlur(120))
    alpha = vignette.getchannel("A")
    alpha = Image.composite(Image.new("L", (W, H), 0), alpha, hole)
    vignette.putalpha(alpha)

    poster = frame(0, base, shelf, vignette)
    poster_path = OUT / "den-hero-poster.webp"
    poster.save(poster_path, "WEBP", quality=88, method=6)

    video_path = OUT / "den-hero.mp4"
    writer = imageio_ffmpeg.write_frames(
        str(video_path), (W, H), fps=FPS, codec="libx264", pix_fmt_in="rgb24", pix_fmt_out="yuv420p",
        output_params=["-crf", "25", "-preset", "medium", "-movflags", "+faststart", "-an"],
    )
    writer.send(None)
    for i in range(FRAMES):
        writer.send(frame(i, base, shelf, vignette).tobytes())
    writer.close()
    print(f"Wrote {poster_path.relative_to(ROOT)} ({poster_path.stat().st_size} bytes)")
    print(f"Wrote {video_path.relative_to(ROOT)} ({video_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
