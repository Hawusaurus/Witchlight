"""Draws all sprites and packs them into assets/sprites: `npm run sprites`.

With `-- sheet` it also saves an enlarged picture of every sprite to tools/pixel/sheet.png, to look at.
"""
import importlib
import json
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image
from style import RAMPS, rgba

ROOT = Path(__file__).resolve().parents[2]
TOWERS = ['towers', 'towers_pure', 'towers_mixed']
MODULES = ['nature', *TOWERS, 'people', 'ui']
WIDTH = 1040


def draw(module):
    return importlib.import_module(module).sprites()


def collect():
    """Draws every module in a process of its own, because the towers take a while."""
    with Pool(len(MODULES)) as pool:
        drawn = pool.map(draw, MODULES, chunksize=1)
    book = {}
    for sprites in drawn:
        for name, sprite in sprites.items():
            assert name not in book, f'{name} is drawn twice'
            assert len({f.size for f in sprite.frames}) == 1, f'{name} has frames of different sizes'
            book[name] = sprite
    return book


def check(image, name):
    """Every pixel is either empty or exactly one of the shared colours."""
    allowed = {rgba(ramp, step) for ramp, steps in RAMPS.items() for step in range(len(steps))}
    for _, colour in image.getcolors(4096) or [(0, "more than 4096 colours")]:
        assert colour[3] == 0 or colour in allowed, f'{name} has a colour of its own: {colour}'


def pack(book):
    """Rows of sprites, the tallest first. The frames of a sprite stand side by side."""
    x = y = tall = 0
    places = {}
    for name in sorted(book, key=lambda n: (-book[n].frames[0].height, n)):
        frames = book[name].frames
        w, h = frames[0].size
        if x + w * len(frames) > WIDTH:
            x, y, tall = 0, y + tall, 0
        places[name] = (x, y)
        x, tall = x + w * len(frames), max(tall, h)
    return places, y + tall


def main():
    book = collect()
    places, height = pack(book)
    atlas = Image.new('RGBA', (WIDTH, height))
    listing = {}
    for name in sorted(book):
        sprite, (x, y) = book[name], places[name]
        w, h = sprite.frames[0].size
        for k, frame in enumerate(sprite.frames):
            frame = frame.convert('RGBA')
            check(frame, name)
            atlas.paste(frame, (x + k * w, y))
        listing[name] = {'x': x, 'y': y, 'w': w, 'h': h, 'frames': len(sprite.frames), 'anchor': list(sprite.anchor)}
    folder = ROOT / 'assets/sprites'
    folder.mkdir(parents=True, exist_ok=True)
    atlas.save(folder / 'sprites.png', optimize=True)
    rows = ',\n'.join(f'    {json.dumps(n)}: {json.dumps(s)}' for n, s in listing.items())
    ramps = ',\n'.join(f'    {json.dumps(n)}: {json.dumps(s)}' for n, s in RAMPS.items())
    # Where the attacks of a tower and the spells of a hero start, counted from the pixel they stand on,
    # and the width of every letter.
    hearts = {name: spot for module in TOWERS for name, spot in importlib.import_module(module).HEARTS.items()}
    hands = importlib.import_module('people').HANDS
    ui = importlib.import_module('ui')
    letters = {'characters': ui.CHARACTERS, 'advance': ui.ADVANCE}
    text = (
        '{\n  "ramps": {\n' + ramps + '\n  },\n'
        f'  "hearts": {json.dumps(hearts)},\n  "hands": {json.dumps(hands)},\n  "letters": {json.dumps(letters)},\n'
        '  "sprites": {\n' + rows + '\n  }\n}\n'
    )
    (folder / 'sprites.json').write_text(text, encoding='utf-8', newline='\n')
    print(f'{len(book)} sprites, {WIDTH}x{height}')
    if 'sheet' in sys.argv:
        ground = Image.new('RGBA', atlas.size, rgba('grass', 2))
        ground.alpha_composite(atlas)
        sheet = Path(__file__).parent / 'sheet.png'
        ground.resize((WIDTH * 2, height * 2), Image.NEAREST).save(sheet)


if __name__ == '__main__':
    main()
