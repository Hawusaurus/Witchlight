"""Makes the app icon out of the sprites: `python tools/pixel/icon.py`. Small sizes use the small flame of the menus."""
from pathlib import Path

from nature import sprites as nature
from PIL import Image
from ui import sprites as ui

SIZES = [16, 24, 32, 48, 64, 128, 256]


def icon(size):
    sprite = ui()['icon-light'] if size <= 64 else nature()['witchlight']
    flame = sprite.frames[0].convert('RGBA')
    flame = flame.crop(flame.getbbox())
    scale = max(1, size // max(flame.size))
    flame = flame.resize((flame.width * scale, flame.height * scale), Image.NEAREST)
    picture = Image.new('RGBA', (size, size))
    picture.paste(flame, ((size - flame.width) // 2, (size - flame.height) // 2))
    return picture


if __name__ == '__main__':
    pictures = [icon(size) for size in SIZES]
    target = Path(__file__).resolve().parents[2] / 'build/icon.ico'
    pictures[-1].save(target, sizes=[(s, s) for s in SIZES], append_images=pictures[:-1], bitmap_format='bmp')
    print(target.name, SIZES)
