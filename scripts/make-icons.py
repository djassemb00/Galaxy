"""Recreate the MADAR Android launcher and splash art (requires Pillow).

Run: python -m pip install pillow && python scripts/make-icons.py
Generated artwork is original and does not include third-party trademarks.
"""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "android/app/src/main/res"
SIZE = 1024


def logo(transparent: bool) -> Image.Image:
    image = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0) if transparent else (12, 35, 41, 255))
    if not transparent:
        halo = Image.new("RGBA", (SIZE, SIZE))
        draw = ImageDraw.Draw(halo)
        draw.ellipse((135, 135, 889, 889), fill=(89, 194, 171, 33))
        image.alpha_composite(halo.filter(ImageFilter.GaussianBlur(90)))

    ring = Image.new("RGBA", (SIZE, SIZE))
    ink = ImageDraw.Draw(ring)
    ink.ellipse((144, 358, 880, 666), outline=(141, 232, 211, 210), width=21)
    ink.ellipse((166, 379, 858, 644), outline=(103, 188, 180, 74), width=5)
    ring = ring.rotate(27, resample=Image.Resampling.BICUBIC)
    image.alpha_composite(ring.filter(ImageFilter.GaussianBlur(18)))
    image.alpha_composite(ring)

    planet = Image.new("RGBA", (SIZE, SIZE))
    draw = ImageDraw.Draw(planet)
    for radius in range(206, 0, -1):
        t = radius / 206
        color = (int(32 + (1 - t) * 46), int(86 + (1 - t) * 92), int(99 + (1 - t) * 85), 255)
        draw.ellipse((512 - radius, 512 - radius, 512 + radius, 512 + radius), fill=color)
    draw.arc((304, 304, 720, 720), 194, 324, fill=(186, 252, 224, 180), width=11)
    image.alpha_composite(planet)

    front = Image.new("RGBA", (SIZE, SIZE))
    draw = ImageDraw.Draw(front)
    draw.ellipse((144, 358, 880, 666), outline=(235, 245, 218, 230), width=14)
    front = front.rotate(27, resample=Image.Resampling.BICUBIC)
    # Keep only the lower orbital arc in front of the planet.
    alpha = front.getchannel("A")
    mask = Image.new("L", (SIZE, SIZE))
    ImageDraw.Draw(mask).rectangle((0, 560, SIZE, SIZE), fill=255)
    from PIL import ImageChops
    front.putalpha(ImageChops.multiply(alpha, mask))
    image.alpha_composite(front)
    draw = ImageDraw.Draw(image)
    draw.ellipse((767, 259, 823, 315), fill=(245, 197, 145, 255))
    draw.ellipse((767, 259, 823, 315), outline=(255, 235, 197, 210), width=5)
    for x, y, radius in [(220, 255, 5), (780, 690, 3), (846, 533, 4), (264, 740, 3)]:
        draw.ellipse((x-radius,y-radius,x+radius,y+radius), fill=(220,245,231,180))
    return image


def splash(width: int, height: int, symbol: Image.Image) -> Image.Image:
    image = Image.new("RGB", (width, height), (9, 24, 30))
    draw = ImageDraw.Draw(image)
    for y in range(height):
        t = y / height
        draw.line((0, y, width, y), fill=(int(8 + t * 8), int(25 + t * 13), int(31 + t * 14)))
    glow = Image.new("RGBA", (width, height))
    g = ImageDraw.Draw(glow)
    m = min(width, height)
    g.ellipse((width/2-m*.4, height/2-m*.4, width/2+m*.4, height/2+m*.4), fill=(81, 176, 154, 50))
    image = Image.alpha_composite(image.convert("RGBA"), glow.filter(ImageFilter.GaussianBlur(m*.16)))
    emblem_size = int(min(width * .38, height * .30, 470))
    emblem = symbol.resize((emblem_size, emblem_size), Image.Resampling.LANCZOS)
    image.alpha_composite(emblem, ((width-emblem_size)//2, (height-emblem_size)//2-int(m*.08)))
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', int(m*.042))
    title = 'M A D A R'
    box = draw.textbbox((0,0), title, font=font)
    draw.text(((width-(box[2]-box[0]))/2, height/2+emblem_size*.43), title, font=font, fill=(225, 243, 231, 255))
    return image.convert("RGB")


def main() -> None:
    symbol = logo(True)
    full = logo(False)
    (ROOT / 'public').mkdir(exist_ok=True)
    full.resize((256, 256), Image.Resampling.LANCZOS).save(ROOT / 'public/icon.png', optimize=True)
    for folder in sorted(RES.glob('mipmap-*')):
        basic = folder / 'ic_launcher.png'
        if not basic.exists():
            continue
        width, height = Image.open(basic).size
        full.resize((width, height), Image.Resampling.LANCZOS).save(basic, optimize=True)
        full.resize((width, height), Image.Resampling.LANCZOS).save(folder / 'ic_launcher_round.png', optimize=True)
        foreground = folder / 'ic_launcher_foreground.png'
        fw, fh = Image.open(foreground).size
        symbol.resize((fw, fh), Image.Resampling.LANCZOS).save(foreground, optimize=True)
    for target in RES.glob('drawable*/splash.png'):
        width, height = Image.open(target).size
        splash(width, height, symbol).save(target, optimize=True)
    print('Generated launcher icons, splash images and public/icon.png')


if __name__ == '__main__':
    main()
