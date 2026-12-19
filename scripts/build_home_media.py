"""Build the looping Paper Den home video and poster from the bundled meadow strip.

Optional asset tooling (not needed to run the app):
    pip install pillow imageio-ffmpeg
    python scripts/build_home_media.py
"""
from __future__ import annotations

import math
from pathlib import Path

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / "app" / "static"
OUT = STATIC / "media"
WIDTH, HEIGHT, FPS, SECONDS = 1280, 720, 24, 8
FRAMES = FPS * SECONDS
HORIZON = 454


def lerp(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def sky_background() -> Image.Image:
    stops = [
        (0.0, (5, 29, 62)),
        (0.24, (11, 52, 104)),
        (0.48, (24, 88, 162)),
        (0.74, (52, 131, 207)),
        (1.0, (107, 180, 238)),
    ]
    image = Image.new("RGB", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(image)
    span = HORIZON
    for y in range(span):
        t = y / max(1, span - 1)
        for (a_t, a), (b_t, b) in zip(stops, stops[1:]):
            if a_t <= t <= b_t:
                draw.line([(0, y), (WIDTH, y)], fill=lerp(a, b, (t - a_t) / (b_t - a_t)))
                break
    draw.rectangle([0, span, WIDTH, HEIGHT], fill=stops[-1][1])
    return image


def cloud_sprite(seed: int) -> Image.Image:
    # Generous transparent margins keep the blurred edges away from the sprite
    # bounds; otherwise a pasted cloud shows a hard rectangular edge.
    w, h = 780, 330
    sprite = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(sprite)
    puffs = [
        (210, 196, 88, 42), (296, 172, 104, 56), (392, 156, 116, 64),
        (490, 178, 100, 50), (570, 200, 62, 30), (360, 210, 180, 42),
        (270, 218, 110, 30), (452, 214, 130, 32),
    ]
    for index, (x, y, rx, ry) in enumerate(puffs):
        shift = ((seed * 37 + index * 23) % 41) - 20
        draw.ellipse([x - rx + shift, y - ry, x + rx + shift, y + ry], fill=(255, 255, 255, 205))
    sprite = sprite.filter(ImageFilter.GaussianBlur(21))
    # Fade the underside into blue so clouds feel lit from above.
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    shade_draw = ImageDraw.Draw(shade)
    shade_draw.ellipse([170, 212, 610, 286], fill=(86, 138, 198, 66))
    shade = shade.filter(ImageFilter.GaussianBlur(26))
    sprite = Image.alpha_composite(sprite, shade)
    return sprite


def sun_glow() -> Image.Image:
    layer = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    cx, cy = 1030, 118
    for radius, alpha in ((360, 14), (240, 20), (150, 32), (84, 58), (44, 100)):
        draw.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=(255, 241, 205, alpha))
    return layer.filter(ImageFilter.GaussianBlur(30))


def rays() -> Image.Image:
    layer = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.polygon([(1010, 78), (100, 620), (400, 650), (1080, 120)], fill=(255, 246, 220, 15))
    draw.polygon([(1040, 92), (560, 640), (760, 650), (1100, 126)], fill=(255, 246, 220, 11))
    return layer.filter(ImageFilter.GaussianBlur(26))


def meadow_strip() -> Image.Image:
    source = Image.open(STATIC / "meadow.webp").convert("RGB")
    # Slightly oversized so a gentle crop shift never reveals an edge.
    return source.resize((1404, 291), Image.Resampling.LANCZOS)


def frame_at(index: int, sky: Image.Image, sun: Image.Image, beams: Image.Image,
             clouds: list[tuple[Image.Image, float, float, float, float]], meadow: Image.Image) -> Image.Image:
    phase = 2 * math.pi * index / FRAMES
    frame = sky.copy()

    # Warm glow breathes once per loop.
    glow = sun.copy()
    alpha = glow.getchannel("A").point(lambda value: int(value * (0.86 + 0.14 * math.sin(phase))))
    glow.putalpha(alpha)
    frame = Image.alpha_composite(frame.convert("RGBA"), glow).convert("RGB")
    frame = Image.alpha_composite(frame.convert("RGBA"), beams).convert("RGB")

    for sprite, base_x, base_y, speed, scale in clouds:
        x = (base_x + speed * index / FPS + 360) % (WIDTH + 720) - 360
        cloud = sprite if abs(scale - 1) < 0.01 else sprite.resize(
            (round(sprite.width * scale), round(sprite.height * scale)), Image.Resampling.BILINEAR
        )
        frame.paste(cloud, (round(x), round(base_y)), cloud)

    # Soft horizon haze blends sky and field.
    haze = Image.new("RGBA", (WIDTH, 42), (126, 194, 242, 0))
    haze_alpha = Image.linear_gradient("L").resize((WIDTH, 42))
    haze.putalpha(haze_alpha.point(lambda value: int(value * 0.36)))
    frame.paste(haze, (0, HORIZON - 16), haze)

    # Field sways by a few pixels without ever exposing its edges.
    dx = 62 + round(14 * math.sin(phase))
    dy = 12 + round(4 * math.sin(phase + 0.7))
    field = meadow.crop((dx, dy, dx + WIDTH, dy + HEIGHT - HORIZON))
    frame.paste(field, (0, HORIZON))

    # Floating seeds: each loops exactly once per video.
    seeds = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    seed_draw = ImageDraw.Draw(seeds)
    for k in range(22):
        cycle = (k * 0.173 + index / FRAMES) % 1.0
        x = (k * 197 + 140 * math.sin(phase + k * 1.7) + 40 * math.sin(phase * 2 + k)) % WIDTH
        y = HEIGHT - 24 - cycle * (HEIGHT - 60)
        fade = math.sin(math.pi * cycle) ** 0.8
        alpha = round(120 * fade)
        r = 1.6 + (k % 3) * 0.6
        seed_draw.ellipse([x - r, y - r, x + r, y + r], fill=(255, 249, 224, alpha))
        seed_draw.line([(x, y), (x - 5, y + 9)], fill=(255, 249, 224, max(0, alpha - 50)), width=1)
    frame = Image.alpha_composite(frame.convert("RGBA"), seeds).convert("RGB")

    # Three distant birds glide across and wrap off-screen.
    draw = ImageDraw.Draw(frame)
    for k, (y0, speed, offset) in enumerate(((176, 26, 0.12), (206, 21, 0.55), (154, 30, 0.82))):
        cycle = (offset + index / FRAMES) % 1.0
        bx = -60 + cycle * (WIDTH + 120)
        by = y0 + 8 * math.sin(phase * 2 + k)
        flap = 4 + 3 * math.sin(index * 0.38 + k * 1.3)
        draw.line([(bx - 10, by - flap), (bx, by), (bx + 10, by - flap)], fill=(24, 51, 84), width=2)
    return frame


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    sky = sky_background()
    sun, beams, meadow = sun_glow(), rays(), meadow_strip()
    clouds = [
        (cloud_sprite(1), -170, 276, 13, 0.72), (cloud_sprite(3), 560, 348, 9, 0.52),
        (cloud_sprite(5), 990, 250, 7, 0.62), (cloud_sprite(7), 260, 178, 5, 0.36),
        (cloud_sprite(9), 1180, 372, 10, 0.42),
    ]
    poster_frame = frame_at(0, sky, sun, beams, clouds, meadow)
    poster_path = OUT / "den-home-poster.webp"
    poster_frame.save(poster_path, "WEBP", quality=88, method=6)

    video = OUT / "den-home-loop.mp4"
    writer = imageio_ffmpeg.write_frames(
        str(video), (WIDTH, HEIGHT), fps=FPS, codec="libx264", pix_fmt_in="rgb24", pix_fmt_out="yuv420p",
        output_params=["-crf", "24", "-preset", "medium", "-movflags", "+faststart", "-an"],
    )
    writer.send(None)
    for index in range(FRAMES):
        writer.send(frame_at(index, sky, sun, beams, clouds, meadow).tobytes())
    writer.close()
    print(f"Wrote {poster_path.relative_to(ROOT)} ({poster_path.stat().st_size} bytes)")
    print(f"Wrote {video.relative_to(ROOT)} ({video.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
