"""Trees, small things on the ground, the building squares and the Witchlight."""
import math
import random

import numpy as np
from pix import Art, Sprite

EYE = ('line', 0)


def leafy(seed, w=40, h=50, ramp='leaf', fruit=None):
    """A round tree: a few big soft balls of leaves on a short trunk."""
    r = random.Random(seed); a = Art(w, h); cx = w / 2
    a.fill(a.line([(cx, h - 18), (cx, h - 3)], [8, 7, 9]), 'wood', 1)
    a.fill(a.line([(cx - 2, h - 18), (cx - 2, h - 4)], [3, 3, 3]), 'wood', 2)
    a.fill(a.line([(cx - 5, h - 2), (cx, h - 4), (cx + 5, h - 2)], [3, 5, 3]), 'wood', 1)
    top = (h - 14) / 2 + 1
    puffs = [(cx, top + 3, 15, 13), (cx - 11, top + 6, 7.6, 7.4), (cx + 11, top + 6, 7.6, 7.4), (cx - 11.4, top - 2, 7, 7), (cx + 11.4, top - 2, 7, 7), (cx - 5.6, top - 9, 8, 7.6), (cx + 6, top - 9, 8, 7.6), (cx, top + 9.4, 8, 6)]
    crown = np.zeros((h, w), bool)
    for x, y, rx, ry in puffs: crown |= a.ellipse(x + r.uniform(-.7, .7), y + r.uniform(-.7, .7), rx * w / 40, ry * h / 50)
    a.ball(cx, top - 1, w / 2 - 1, h / 2 - 7, ramp, [0, 1, 2, 3], crown, [0.0, 0.3, 0.72])
    # Small bows of leaves instead of single leaves: light above, shadow below.
    for _ in range(26):
        x, y = r.uniform(5, w - 5), r.uniform(4, h - 18)
        j, i = int(y), int(x)
        if not crown[j, i] or not crown[min(h - 1, j + 3), i]: continue
        s = a.step[j, i]
        bow = [(x - 2, y), (x - 1, y - 1), (x, y - 1), (x + 1, y - 1), (x + 2, y)]
        a.dots([p for p in bow if crown[int(p[1]), int(p[0])]], ramp, min(4, s + 1))
        a.dots([(px, py + 1) for px, py in bow[1:4] if crown[int(py + 1), int(px)]], ramp, max(0, s - 1) if s > 1 else s)
    if fruit:
        for _ in range(60):
            x, y = r.uniform(6, w - 7), r.uniform(8, h - 20)
            if crown[int(y), int(x)] and crown[int(y) + 1, int(x) + 1] and r.random() < 0.13:
                a.dots([(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)], *fruit[0]); a.dots([(x, y)], *fruit[1])
    a.outline(own=True)
    return a


def fir(seed, w=34, h=56):
    r = random.Random(seed); a = Art(w, h); cx = w / 2
    a.fill(a.box(cx - 3, h - 9, 6, 7, 1), 'wood', 1); a.fill(a.box(cx - 3, h - 9, 2, 6), 'wood', 2)
    tiers = [(h - 9, 15, 19), (h - 21, 12.5, 18), (h - 32, 10, 17), (h - 42, 7, 13)]
    for y, half, tall in tiers:
        n = max(3, int(half / 2.6)); pts = [(cx, y - tall)]
        pts += [(cx + half * 0.62, y - tall * 0.42), (cx + half, y - 1)]
        for k in range(n):  # a scalloped hem
            x1 = cx + half - (k + 0.5) * 2 * half / n; x2 = cx + half - (k + 1) * 2 * half / n
            pts += [(x1, y + 2.2), (x2, y - 0.4)]
        pts += [(cx - half * 0.62, y - tall * 0.42)]
        m = a.poly(pts)
        a.fill(m, 'fir', 1)
        u = (a.x - cx) / half; v = (a.y - (y - tall)) / tall
        a.fill(m & (u < 0.35 - v * 0.2), 'fir', 2)
        a.fill(m & (u < -0.05 - v * 0.25) & (v > 0.12), 'fir', 3)
        a.fill(m & (v > 0.9) , 'fir', 1); a.fill(m & (v < 0.16) & (y < h - 12) & (y > h - 40), 'fir', 0)
        for _ in range(4):
            x = cx + r.uniform(-0.7, 0.2) * half; yy = y - r.uniform(3, tall * 0.5)
            if m[int(yy), int(x)] and m[int(yy), int(x) + 1]: a.dots([(x, yy), (x + 1, yy)], 'fir', 4)
    a.outline(own=True)
    return a


def bush(seed, berries=None):
    r = random.Random(seed); a = Art(24, 18)
    m = a.ellipse(12, 10, 10, 6) | a.ellipse(7, 9, 5, 5) | a.ellipse(17, 9, 5, 5) | a.ellipse(12, 7, 6, 5)
    a.ball(12, 9, 11, 8, 'leaf', [1, 2, 3, 4], m, [0.1, 0.45, 0.85])
    for x, y in ((7, 8), (12, 6), (16, 9), (11, 11)): a.dots([(x - 1, y), (x, y - 1), (x + 1, y)], 'leaf', 4)
    if berries:
        for x, y in ((6, 11), (10, 9), (15, 12), (18, 8), (13, 5)): a.dots([(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)], *berries[0]); a.dots([(x, y)], *berries[1])
    a.outline(own=True); return a


def flame(k):
    """The Witchlight itself: a flame spirit with a face."""
    a = Art(34, 42); cx = 17; sway = [0, 1.2, 0, -1.2][k % 4]; up = [0, 1, 1.6, 0.6][k % 4]
    out = a.ellipse(cx, 28, 11.5, 11) | a.poly([(cx - 11, 26), (cx - 9 + sway * .5, 16), (cx - 4 + sway, 11), (cx + 1.5 + sway * 2, 2.5 - up), (cx + 4 + sway, 10), (cx + 9 + sway * .5, 15), (cx + 11.2, 26)]) \
        | a.poly([(cx - 11, 28), (cx - 13.5 + sway, 17 - up), (cx - 5, 20)]) | a.poly([(cx + 11, 28), (cx + 13.5 + sway, 14.5 + up), (cx + 5, 20)])
    a.fill(out, 'mint', 1)
    a.fill(a.ellipse(cx, 29, 9, 8.6) | a.poly([(cx - 8, 27), (cx - 3 + sway, 15), (cx + 1.6 + sway * 1.6, 9 - up), (cx + 5 + sway, 16), (cx + 8.6, 27)]), 'mint', 2)
    a.fill(a.ellipse(cx, 31, 6.4, 6) | a.poly([(cx - 5.6, 30), (cx + .8 + sway, 18 - up), (cx + 6, 30)]), 'mint', 3)
    a.dots([(x, y) for x in (13, 20) for y in (28, 29, 30)] + [(x, y) for x in (12, 21) for y in (28, 29, 30)], *EYE); a.dots([(12, 28), (20, 28)], 'mint', 3)
    a.dots([(16, 32), (17, 32)], 'mint', 0); a.dots([(10, 31), (11, 31), (22, 31), (23, 31)], 'pink', 1)
    a.outline('mint', 0)
    b = [(5 + k * 2) % 9 + 3, (k * 3) % 8 + 24]
    a.dots([(b[0], 9 - k), (b[1], 7 + k)], 'mint', 2)
    return a


def altar():
    """Round steps of pale stone with a bowl for the flame."""
    a = Art(58, 34); cx = 29
    def drum(cy, rx, ry, tall):
        side = (a.ellipse(cx, cy + tall, rx, ry) | (a.box(cx - rx, cy, 2 * rx, tall))) & ~a.ellipse(cx, cy, rx, ry)
        a.fill(side, 'stone', 1); a.fill(side & (a.x < cx - rx * 0.2), 'stone', 2); a.fill(side & (a.x > cx + rx * 0.66), 'stone', 0)
        for u in np.linspace(-0.82, 0.82, 7): a.fill(side & (abs(a.x - (cx + u * rx)) < 0.6), 'stone', 0)
        a.fill(a.ellipse(cx, cy, rx, ry), 'stone', 3); a.fill(a.ellipse(cx, cy, rx, ry) & (a.x < cx - rx * 0.1) & (a.y < cy + 1), 'stone', 4)
    drum(19, 27.5, 9.5, 5); drum(12.5, 18, 6.5, 5)
    a.fill(a.ellipse(cx, 11.5, 11, 4), 'mint', 0); a.fill(a.ellipse(cx, 12, 9, 3), 'mint', 1)
    for x, y in ((8, 22), (50, 22), (19, 27), (39, 27), (29, 27.5)): a.dots([(x, y), (x - 1, y), (x, y - 1), (x + 1, y)], 'mint', 2)
    for x, y in ((3, 25), (12, 29), (45, 29.5)): a.ball(x, y, 4, 2.6, 'leaf', [2, 3, 4])
    a.outline(); return a


def mushroom(big=True, ramp='pink'):
    a = Art(16, 16) if big else Art(10, 10)
    if big:
        a.ball(8, 11.5, 3, 4, 'bone', [1, 2]); cap = a.ellipse(8, 7, 6.6, 5) & (a.y < 9.5)
        a.fill(cap, 'fox', 1); a.fill(cap & (a.x < 9.5) & (a.y < 8), 'fox', 2); a.fill(cap & (a.y > 8), 'fox', 0)
        a.dots([(5, 5), (6, 5), (5, 6), (6, 6), (10, 4), (11, 7), (10, 7), (8, 7)], 'bone', 2)
    else:
        a.ball(5, 7, 1.6, 2.6, 'bone', [1, 2]); cap = a.ellipse(5, 4.6, 3.8, 3.2) & (a.y < 6); a.fill(cap, 'plum', 2); a.fill(cap & (a.x < 5), 'plum', 3); a.dots([(3, 3), (6, 4)], 'bone', 2)
    a.outline(own=False); return a


def rock(seed):
    r = random.Random(seed); a = Art(20, 15)
    m = a.ellipse(9.5, 9, 8, 5.4) | a.ellipse(7.5, 6.6, 5, 4.6)
    a.ball(9.5, 8, 8.5, 6.5, 'stone', [1, 2, 3, 4], m, [0.15, 0.55, 0.88]); a.ball(12, 4.2 + r.random(), 4, 2, 'leaf', [2, 3, 4], a.ellipse(11.5, 5, 4, 1.8) & m)
    a.outline(own=True); return a


def stump():
    a = Art(22, 18); a.fill(a.box(4, 6, 14, 9, 2) | a.ellipse(4.5, 14, 3, 2) | a.ellipse(17.5, 14, 3, 2), 'wood', 2); a.fill(a.box(13, 6, 6, 9), 'wood', 1); a.fill(a.ellipse(11, 6, 7.4, 3.4), 'wood', 4); a.fill(a.ellipse(11, 6, 4.6, 2), 'wood', 3); a.fill(a.ellipse(11, 6, 2.6, 1), 'wood', 5)
    a.outline(own=True); return a


def flower(ramp, step, mid=('gold', 1)):
    a = Art(7, 9); a.dots([(3, 5), (3, 6), (3, 7)], 'leaf', 1); a.dots([(2, 7), (4, 6)], 'leaf', 2); a.dots([(3, 1), (2, 2), (4, 2), (3, 3), (2, 1), (4, 1), (2, 3), (4, 3)], ramp, step); a.dots([(3, 2)], *mid); return a


def slab(k):
    """One building square. Four of them make a plot."""
    a = Art(16, 16); m = a.box(1, 1, 14, 14, 3); a.fill(m, 'stone', 3); a.fill(m & (a.y > 13), 'stone', 2); a.fill(m & (a.y < 2.5) , 'stone', 4); a.fill(m & (a.x < 2.5) & (a.y < 13), 'stone', 4)
    if k == 0: a.dots([(5, 5), (6, 5), (5, 6)], 'stone', 2)
    if k == 1: a.dots([(10, 9), (11, 9), (11, 10)], 'stone', 2)
    if k == 2: a.dots([(12, 3), (13, 4), (12, 4), (13, 5)], 'leaf', 4)
    if k == 3: a.dots([(3, 11), (3, 12), (4, 12), (2, 11)], 'leaf', 4)
    a.outline('grass', 0); return a


def cottage():
    """A home in a mushroom, with a lit window."""
    a = Art(54, 58); cx = 27
    body = a.box(11, 27, 32, 27, 8)
    a.fill(body, 'bone', 2); a.fill(body & (a.x > 35), 'bone', 1); a.fill(body & (a.y < 32), 'bone', 1); a.fill(body & (a.x > 40), 'bone', 0)
    door = a.box(22, 38, 11, 17, 5); a.fill(a.box(20.5, 36.5, 14, 18, 6), 'wood', 1); a.fill(door, 'wood', 2); a.fill(door & (a.x < 25), 'wood', 3); a.fill(a.ellipse(27.5, 42, 2.4, 2.4), 'gold', 1); a.dots([(30, 47)], 'gold', 2)
    a.fill(a.ellipse(38.4, 41, 3.6, 3.6), 'wood', 1); a.fill(a.ellipse(38.4, 41, 2.6, 2.6), 'gold', 1); a.dots([(38, y) for y in range(39, 44)] + [(x, 41) for x in range(36, 41)], 'wood', 1)
    a.fill(a.box(37, 3, 6, 12), 'stone', 2); a.fill(a.box(41, 3, 2, 12), 'stone', 1); a.fill(a.box(36, 2, 8, 3), 'stone', 3)
    cap = (a.ellipse(cx, 25, 26, 20) & (a.y < 27)) | a.ellipse(cx, 27, 26, 5.5)
    a.ball(cx, 27, 26, 22, 'fox', [0, 1, 2], cap, [0.12, 0.42]); a.fill(cap & (a.y > 29.4), 'fox', 0)
    for x, y, rx, ry in ((16, 16, 4.6, 3.6), (30, 11, 4, 2.8), (41, 20, 3.8, 3.2), (27, 22, 3.6, 2.6), (7, 24, 2.8, 2.4)): a.fill(a.ellipse(x, y, rx, ry) & cap, 'bone', 2); a.fill(a.ellipse(x, y, rx, ry) & cap & (a.y > y + ry * .45), 'bone', 1)
    a.outline(); return a


def sprites():
    def standing(*frames):
        return Sprite(frames, (frames[0].w // 2, frames[0].h - 2))
    return {
        'tree-round': standing(leafy(3)),
        'tree-tall': standing(leafy(8, 44, 54)),
        'tree-fruit': standing(leafy(14, 38, 46, 'leaf', (('fox', 1), ('fox', 3)))),
        'tree-plum': standing(leafy(21, 40, 50, 'plum')),
        'fir': standing(fir(2)),
        'fir-wide': standing(fir(5, 34, 58)),
        'bush': standing(bush(1)),
        'bush-berries': standing(bush(2, (('blue', 1), ('blue', 3)))),
        'mushroom': standing(mushroom()),
        'mushroom-small': standing(mushroom(False)),
        'rock': standing(rock(1)),
        'stump': standing(stump()),
        'cottage': standing(cottage()),
        'flower-pink': standing(flower('pink', 1)),
        'flower-blue': standing(flower('blue', 2)),
        'flower-white': standing(flower('bone', 2)),
        'flower-gold': standing(flower('gold', 1, ('fox', 1))),
        'altar': standing(altar()),
        'witchlight': standing(*(flame(k) for k in range(4))),
        'slab': Sprite([slab(k) for k in range(4)], (0, 0)),
    }
