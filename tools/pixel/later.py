"""Drawings for elements that are not in the game yet: Blood, Spirit and Void. The build does not use this file."""
import math
import random

import numpy as np
from pix import Art, Sprite

EYE = ('line', 0)


def base(a, cx, y=32):
    a.ball(cx, y, 8, 3.5, 'stone', [1, 2, 3], None, [0.45, 0.8])


def blood():
    """A round little heart with bat wings and one fang."""
    a = Art(30, 36); cx = 15
    base(a, cx); a.fill(a.line([(cx, 24), (cx, 31)], [4, 6]), 'blood', 0)
    for s in (-1, 1):
        w = a.poly([(cx + s * 6, 13), (cx + s * 13.6, 8), (cx + s * 13.4, 17), (cx + s * 11, 15.6), (cx + s * 9.6, 19), (cx + s * 6, 18)]); a.fill(w, 'dusk', 2 if s < 0 else 1)
    h = a.ellipse(cx - 4, 12, 5.4, 5.6) | a.ellipse(cx + 4, 12, 5.4, 5.6) | a.poly([(cx - 9, 13.4), (cx + 9, 13.4), (cx + 5, 21), (cx, 25.6), (cx - 5, 21)])
    a.ball(cx, 14, 10, 11, 'blood', [1, 2, 3], h, [0.2, 0.86]); a.dots([(9, 9), (10, 8), (10, 9)], 'bone', 2)
    a.dots([(11, 14), (11, 15), (18, 14), (18, 15)], *EYE); a.dots([(13, 17), (14, 18), (15, 18), (16, 17)], 'blood', 0); a.dots([(16, 18), (16, 19)], 'bone', 2); a.dots([(9, 17), (20, 17)], 'pink', 1)
    a.outline(); return a


def void():
    """A hungry little hole in the night, full of stars."""
    a = Art(28, 36); cx = 14
    base(a, cx); a.fill(a.ellipse(cx, 30, 5, 2), 'dusk', 0)
    a.ball(cx, 15, 10, 10, 'dusk', [0, 1, 2], None, [0.35, 0.86])
    for s in (-1, 1): a.fill(a.poly([(cx + s * 3, 6.4), (cx + s * 8.4, 1.6), (cx + s * 9, 11)]), 'dusk', 2 if s < 0 else 1)
    for x in (9, 16): a.fill(a.box(x - .1, 12, 4, 5, 1), 'gold', 2); a.dots([(x + 1, 13), (x + 1, 14), (x + 2, 13), (x + 2, 14), (x + 1, 15), (x + 2, 15)], *EYE); a.dots([(x + 1, 13)], 'bone', 2)
    a.fill(a.box(12, 19, 4, 2, 1), 'plum', 3); a.dots([(7, 18), (20, 9), (19, 20), (10, 22), (17, 23)], 'plum', 3); a.dots([(21, 17), (12, 8)], 'blue', 3)
    a.outline('plum', 1); a.dots([(4, 27), (22, 28), (14, 27)], 'plum', 2); return a


def spirit():
    """A small ghost waving from its rune stone."""
    a = Art(26, 36); cx = 13
    base(a, cx); st = a.box(cx - 5, 24, 10, 8, 2); a.fill(st, 'stone', 2); a.fill(st & (a.x > cx + 2), 'stone', 1); a.dots([(12, 27), (13, 28), (11, 28), (12, 29)], 'mint', 2)
    g = a.ellipse(cx, 11, 7.4, 8) | (a.box(cx - 7.4, 11, 14.8, 10)) ; hem = (a.y > 19.5 + 1.8 * np.sin(a.x * 1.25)); g &= ~hem
    for s, y in ((-1, 9), (1, 14)): g |= a.line([(cx + s * 6, 14), (cx + s * 10.4, y)], [4, 3])
    a.fill(g, 'blue', 3); a.fill(g & (a.x < cx + 2) & (a.y < 17), 'bone', 2); a.fill(g & (a.x > cx + 6), 'blue', 2)
    a.dots([(10, 10), (10, 11), (15, 10), (15, 11)], *EYE); a.fill(a.box(12, 13, 2, 2), 'line', 0); a.dots([(8, 13), (17, 13)], 'pink', 1)
    a.outline('blue', 0); return a


def blood_moon():
    """Moon + Blood: Blood Moon."""
    a = Art(42, 48); cx = 21
    a.ball(cx, 43.4, 14, 3.6, 'stone', [1, 2, 3], None, [0.45, 0.8]); p = a.box(cx - 4, 30, 8, 13, 1); a.fill(p, 'dusk', 2); a.fill(p & (a.x > cx), 'dusk', 1); a.fill(a.box(cx - 8, 29, 16, 3, 1), 'plum', 1)
    for s in (-1, 1): a.fill(a.poly([(cx + s * 8, 16), (cx + s * 19.6, 7), (cx + s * 19.4, 22), (cx + s * 16, 19.4), (cx + s * 13.4, 25), (cx + s * 8, 24)]), 'dusk', 2 if s < 0 else 1)
    m = a.ellipse(cx - 1, 17, 13.4, 13.4) & ~a.ellipse(cx + 8, 12.4, 10, 10.4)
    a.fill(m, 'blood', 3); a.fill(m & ~a.ellipse(cx - 3, 15, 12.8, 12.8), 'blood', 2); a.fill(m & ~a.ellipse(cx - 4.6, 13, 14.6, 14.6), 'blood', 1)
    a.dots([(11, 17), (12, 18), (13, 18), (14, 17), (19, 22), (20, 23), (21, 23), (22, 22)], *EYE); a.dots([(14, 23), (15, 24), (16, 24)], 'blood', 0); a.dots([(16, 25)], 'bone', 2); a.dots([(10, 20), (11, 20), (20, 26), (21, 26)], 'pink', 1)
    a.outline(); a.dots([(30, 11), (29, 12), (30, 12), (31, 12), (30, 13), (26, 6)], 'pink', 1); return a


def fairy_ring():
    """Nature + Moon + Spirit: Fairy Ring."""
    a = Art(48, 44); cx = 24
    a.fill(a.ellipse(cx, 35, 21, 7), 'leaf', 1); a.fill(a.ellipse(cx, 34.6, 16, 4.6), 'mint', 1); a.fill(a.ellipse(cx, 34.6, 11, 3), 'mint', 2)
    gh = spirit(); gh.ramp[23:] = -1; a.stamp(gh, 11, 5)
    m = a.ellipse(24, 6.6, 6, 6) & ~a.ellipse(26.6, 4.6, 5, 5); a.fill(m, 'gold', 1)
    for x, y, c in ((7, 31, 0), (41, 31, 0), (13, 37.5, 1), (35, 37.5, 1), (24, 40, 0)):
        a.ball(x, y, 2, 3, 'bone', [1, 2]); cap = a.ellipse(x, y - 3.4, 5, 4) & (a.y < y - 1.4); a.fill(cap, ('blue', 'plum')[c], 2 - (c == 0)); a.fill(cap & (a.x < x), ('blue', 'plum')[c], 3 - (c == 0)); a.dots([(x - 2, y - 6), (x + 1, y - 5)], 'bone', 2)
    a.outline(); a.dots([(6, 14), (42, 18), (38, 8), (10, 22)], 'mint', 3); return a


def world_tree():
    """Sun + Nature + Moon + Spirit: World Tree, all four slabs."""
    a = Art(64, 72); cx = 32
    for s in (-1, 1): a.fill(a.line([(cx + s * 5, 58), (cx + s * 13, 65), (cx + s * 20, 67)], [9, 6, 3]), 'wood', 2 if s < 0 else 1)
    t = a.line([(cx, 36), (cx, 50), (cx, 66)], [15, 16, 21]); a.fill(t, 'wood', 2); a.fill(t & (a.x < cx - 4), 'wood', 3); a.fill(t & (a.x > cx + 5), 'wood', 1)
    puffs = [(cx, 26, 24, 14), (cx - 20, 28, 10, 10), (cx + 20, 28, 10, 10), (cx - 15, 17, 11, 11), (cx + 15, 17, 11, 11), (cx, 12, 13, 11), (cx - 9, 35, 9, 7), (cx + 9, 35, 9, 7)]
    c = np.zeros(a.ramp.shape, bool)
    for x, y, rx, ry in puffs: c |= a.ellipse(x, y, rx, ry)
    a.ball(cx, 22, 31, 21, 'leaf', [0, 1, 2, 3], c, [0.0, 0.3, 0.74]); r = random.Random(4)
    for _ in range(46):
        x, y = r.uniform(6, 58), r.uniform(4, 38); j, i = int(y), int(x)
        if c[j, i] and c[j + 3, i] and c[j, i - 2] and c[j, min(63, i + 2)]: st = a.step[j, i]; a.dots([(x - 2, y), (x - 1, y - 1), (x, y - 1), (x + 1, y - 1), (x + 2, y)], 'leaf', min(4, st + 1))
    for x, y in ((17, 22), (45, 15), (39, 30), (25, 10), (52, 27), (12, 30)): a.dots([(x, y - 1), (x - 1, y), (x + 1, y), (x, y + 1)], 'pink', 1); a.dots([(x, y)], 'gold', 2)
    for x in (25, 35): a.fill(a.box(x, 47, 4, 5, 1), 'line', 0); a.fill(a.box(x + 1, 48, 2, 3), 'gold', 2)
    a.dots([(29, 55), (30, 56), (31, 56), (32, 56), (33, 56), (34, 55)], 'line', 0); a.dots([(23, 54), (24, 54), (39, 54), (40, 54)], 'pink', 0)
    a.outline()
    for x, y, l in ((11, 45, 7), (53, 45, 7)):
        a.dots([(x, y - k) for k in range(1, l)], 'line', 0); lamp = Art(9, 10); lamp.fill(lamp.box(1, 2, 7, 7, 2), 'gold', 1); lamp.fill(lamp.box(2, 3, 4, 4, 1), 'gold', 2); lamp.fill(lamp.box(1, 1, 7, 2), 'plum', 1); lamp.outline(); a.stamp(lamp, x - 4, y - 1)
    m = Art(17, 17); q = m.ellipse(8, 8.5, 7, 7) & ~m.ellipse(11.4, 6, 5.4, 5.6); m.fill(q, 'gold', 2); m.fill(q & ~m.ellipse(7, 7.4, 6.8, 6.8), 'gold', 1); m.outline(); a.stamp(m, 24, 7)
    gh = spirit(); gh.ramp[23:] = -1; a.stamp(gh, 38, 14)
    return a
