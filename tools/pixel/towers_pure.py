"""Merges of three and four with only one element, and the gardens with all three of them.

These are the big rewards. They are drawn in layers: every part gets its own outline before it is put on
top of the others, so that parts which overlap stay easy to tell apart.
"""
import math

import numpy as np
from pix import Art
from towers import (INK, ROSE, ROSEBUD, asleep, brows, cheeks, eyes, flame, mouth, post, rose, soil_foot,
                    standing, star, stone_foot, twinkle, write)

# Big faces, in the same writing as in `towers.py`.
GRAND_EYES = {
    'open': '...../.oo#./.o##./.###./.###.',
    'blink': '...../...../#...#/.###.',
    'squeeze': '##.../..##./....#/..##./##...',
    'wide': '.###./oo###/oo###/#####/###o#/.###.',
}
GRAND_MOUTHS = {
    'grin': '##########/#mmmmmmmm#/.#mttttm#./..######..',
    'puff': '.##./#..#/.##.',
    'shout': '..######../.#mmmmmm#./#mmmmmmmm#/#mmmmmmmm#/#mmttttmm#/.#tttttt#./..######..',
    'gasp': '.####./#mmmm#/#mmmm#/#mttm#/.####.',
}


def grand_eyes(a, cx, y, gap, kind, ink=INK):
    text = GRAND_EYES[kind]
    write(a, cx - gap - 5, y, text, ink)
    write(a, cx + gap, y, text, ink, mirror='o' not in text)


def grand_mouth(a, cx, y, kind, ink=INK):
    text = GRAND_MOUTHS[kind]
    write(a, cx - len(text.split('/')[0]) // 2, y, text, ink)


def grand_cheeks(a, cx, y, gap, colour, puffed):
    """Rosy cheeks, two rows high."""
    for x in (cx - gap - 4, cx + gap):
        a.fill(a.box(x, y, 4, 2) if not puffed else a.box(x - 1, y - 1, 6, 4, 1.5), *colour)


def layer(a):
    """An empty picture of the same size, for the next part."""
    return Art(a.w, a.h)


def put(a, part):
    """Outlines a part and puts it on top."""
    part.outline()
    a.stamp(part, 0, 0)


def smooth(a, points, detail=6):
    """A round shape through the points."""
    n, line = len(points), []
    for k in range(n):
        p0, p1, p2, p3 = (points[(k + d) % n] for d in (-1, 0, 1, 2))
        for i in range(detail):
            t = i / detail
            pull = (2 * t ** 2 - t ** 3 - t, 2 - 5 * t ** 2 + 3 * t ** 3, t + 4 * t ** 2 - 3 * t ** 3, t ** 3 - t ** 2)
            line.append([sum(w * q for w, q in zip(pull, axis)) / 2 for axis in zip(p0, p1, p2, p3)])
    return a.poly(line)


def both_sides(cx, y, points):
    """Points of the left side, from top to bottom, and the same ones mirrored."""
    return [(cx - px, y + py) for px, py in points] + [(cx + px, y + py) for px, py in reversed(points)]


def one_side(cx, y, s, *points):
    """Points of an arm or a vine, for the left side (s is -1) or the right one."""
    return [(cx + s * px, y + py) for px, py in points]


def around(x, y, t, reach):
    """The point that lies `reach` away from x, y in the direction of the angle t."""
    return x + math.cos(t) * reach, y + math.sin(t) * reach


def by_power(p, gather, rest, burst, follow):
    """A number for every phase of the attack."""
    return {-1: gather, 0: rest, 2: burst, 1: follow}[p.power]


# --- three and four Suns

def crown(a, cx, y, w, h):
    """A golden crown with three points and a red gem. `y` is its lower edge."""
    c = layer(a)
    m = c.poly(both_sides(cx, y, [(0, -h), (w / 2, -h * 0.5), (w + 1, 1 - h), (w, 0)]))
    c.fill(m, 'gold', 1)
    c.fill(m & (c.x < cx - w * 0.3), 'gold', 2)
    c.fill(m & (c.y > y - 2), 'gold', 0)
    c.fill(c.box(cx - 1, y - 4, 2, 3), 'blood', 2)
    c.dots([(cx - 1, y - 4)], 'blood', 3)
    put(a, c)


def bonfire_king(p):
    """Sun x 3: a chubby campfire with a crown, a moustache and a proud belly. Its throne is a log."""
    a = Art(66, 74)
    cx, g = 33, 74
    stone_foot(a, cx, 17, 3.6)
    a.outline()
    log = layer(a)
    log.fill(log.box(cx - 17, g - 13, 34, 9, 2), 'wood', 2)
    log.fill(log.box(cx - 16, g - 13, 32, 3), 'wood', 3)
    log.fill(log.box(cx - 16, g - 6, 32, 2), 'wood', 1)
    put(a, log)
    for x in (cx - 15, cx + 15):
        end = layer(a)
        end.fill(end.ellipse(x, g - 8.5, 4, 4.6), 'wood', 4)
        end.fill(end.ellipse(x + 0.3, g - 8.2, 2.4, 2.8), 'wood', 3)
        end.fill(end.ellipse(x, g - 8.5, 1.1, 1.4), 'wood', 4)
        put(a, end)

    grow = by_power(p, -5, 0, 8, 3)
    flicker = ((0, 1, 0, 2, 1), (2, 0, 1, 0, 0), (1, 2, 0, 1, 2), (-1, 0, 1, 2, 0))[p.turn]
    wide, up, lean = p.girth, p.up, p.sway
    fire = layer(a)
    top = g - 36 - up
    tongues = ((-15.5, -7, 4.4), (-9, -13, 4.6), (1, -16.6, 6), (10, -12, 4.6), (16, -6, 4.4))
    for size, ramp, step in ((1, 'fox', 1), (0.8, 'fox', 2), (0.56, 'fox', 3), (0.3, 'gold', 1)):
        for (dx, high, w), f in zip(tongues, flicker):  # its hair
            tip = (cx + dx + dx * 0.12 + lean * 1.4, top + (high - f - grow) * (0.4 + size * 0.6))
            root = (cx + dx * 0.72, top + 8)
            bend = (cx + dx * 0.98 - lean, (tip[1] + root[1]) / 2)
            fire.fill(fire.line([root, bend, tip], [w * 2 * size, w * 1.5 * size, 1]), ramp, step)
    for size, ramp, steps in ((1, 'fox', [1, 2]), (0.86, 'fox', [3, 3]), (0.7, 'gold', [1, 1])):
        w = 17 * size + wide
        body = smooth(fire, [
            (cx, g - 24 + 18 * size), (cx - w * 0.66, g - 23 + 16 * size), (cx - w, g - 20 + 5 * size),
            (cx - w * 0.92, g - 23 - 4 * size), (cx - w * 0.78, g - 23 - 11 * size - up), (cx, g - 23 - 17 * size - up),
            (cx + w * 0.78, g - 23 - 11 * size - up), (cx + w * 0.92, g - 23 - 4 * size), (cx + w, g - 20 + 5 * size),
            (cx + w * 0.66, g - 23 + 16 * size)])
        fire.ball(cx - 2, g - 22, 22, 30, ramp, steps, body, [0.3])
    fire.fill(fire.ellipse(cx - 2, g - 17, 7.4 + wide, 5.6), 'gold', 2)
    if p.power == 2:
        fire.shift(fire.ramp >= 0, 1)
    put(a, fire)

    y = g - 34 - p.face
    cheeks(a, cx, y + 5, 6, ('pink', 0), p.power < 0, big=True)
    eyes(a, cx, y, 2, p.eyes, big=True)
    if p.power > 0:
        mouth(a, cx, y + 7, p.mouth, big=True)
        write(a, cx - 6, y + 5, '#....##....#/.####..####.', {'#': ('fox', 0)})
    else:
        write(a, cx - 6, y + 5, '#....##....#/############/.####..####.', {'#': ('fox', 0)})
    a.dots([(cx - 1, g - 13), (cx, g - 13)], 'fox', 3)

    elbow, hand = by_power(
        p, ((19, -19), (14, -25)), ((19, -20), (13, -14)), ((21, -28), (24, -41)), ((21, -24), (24, -33)))
    for s in (-1, 1):
        arm = layer(a)
        path = one_side(cx, g, s, (14, -26 - up * 0.5), elbow, hand)
        arm.fill(arm.line(path, [5, 5, 5]), 'fox', 2 if s < 0 else 1)
        arm.fill(arm.ellipse(cx + s * hand[0], g + hand[1], 2.4, 2.4), 'fox', 3)
        put(a, arm)
        foot = layer(a)
        foot.ball(cx + s * 7, g - 6.5 - (p.power == 2) * 2, 3.6, 3.4, 'fox', [1, 2, 3])
        put(a, foot)
    crown(a, cx + (lean > 0), g - 37 - up - by_power(p, 0, 0, 5, 2), 7, 9)
    return a


def ray_wheel(a, cx, cy, near, far, turn, count=12):
    """Rays that turn around a sun. Long and short ones take turns, so four steps bring them back."""
    for k in range(count):
        t = 2 * math.pi / count * (k + turn / 2)
        tip = around(cx, cy, t, far if k % 2 else far - 3)
        ray = [around(cx, cy, t - 0.2, near), tip, around(cx, cy, t + 0.2, near)]
        a.fill(a.poly(ray), 'fox', 2 if k % 2 else 3)


def chain(a, points):
    """Iron links along a line: a ring from the front, then one from the side."""
    for k, (x, y) in enumerate(points):
        a.fill(a.ellipse(x, y, 2.2, 2) if k % 2 else a.box(x - 1.5, y - 1, 3, 2), 'stone', 4 if k % 2 else 2)
        if k % 2:
            a.dots([(x - 0.5, y - 0.5)], 'line', 1)


def captured_sun(p):
    """Sun x 4: a huge sun that two stone posts hold on a chain. It does not mind at all."""
    a = Art(80, 86)
    cx, g = 40, 86
    stone_foot(a, cx, 19, 4.4)
    a.outline()
    bob = (0, 1, 2, 1)[p.turn] if p.power == 0 else by_power(p, -4, 0, 6, 3)
    r = 16.5 + by_power(p, -0.5, 0, 1.5, 0.5)
    cy = g - 36 - bob
    rays = layer(a)
    ray_wheel(rays, cx, cy, r - 2, r + by_power(p, 5, 8.5, 16, 11), p.turn)
    put(a, rays)

    sun = layer(a)
    disc = sun.ellipse(cx, cy, r + p.girth, r)
    sun.fill(disc, 'gold', 0)
    sun.fill(disc & sun.ellipse(cx - 1, cy - 1, r - 1 + p.girth, r - 1), 'gold', 1)
    sun.fill(sun.ellipse(cx - 3, cy - 3, r - 5, r - 5.4), 'gold', 2)
    if p.power == 2:
        sun.shift(disc, 1)
    y = round(cy) - 10
    grand_cheeks(sun, cx, y + 7, 8, ('fox', 3), p.power < 0)
    grand_eyes(sun, cx, y, 3, p.eyes)
    grand_mouth(sun, cx, y + 7, 'grin' if p.power == 0 else p.mouth)
    put(a, sun)

    posts = layer(a)
    for x in (cx - 18, cx + 18):
        posts.fill(posts.box(x - 3, g - 18, 6, 13), 'stone', 2)
        posts.fill(posts.box(x - 3, g - 18, 2, 13), 'stone', 3)
        posts.fill(posts.box(x + 1, g - 18, 2, 13), 'stone', 1)
        posts.fill(posts.box(x - 4, g - 20, 8, 3), 'stone', 3)
        posts.fill(posts.box(x - 4, g - 7, 8, 3), 'stone', 2)
    put(a, posts)
    links = layer(a)
    hook, side, low = (18, g - 21), (14.5, cy + 8), (0, cy + 13)
    between = ((hook[0] + side[0]) / 2 + 0.4, (hook[1] + side[1]) / 2)
    path = [hook, between, side, (11.5, cy + 10.4), (8, cy + 12), (4.6, cy + 13)]
    for s in (-1, 1):
        chain(links, [(cx + s * x, round(y)) for x, y in path])
    put(a, links)
    lock = layer(a)
    ly = round(low[1])
    lock.fill(lock.box(cx - 3, ly - 3, 6, 4, 2), 'stone', 4)
    lock.fill(lock.box(cx - 4, ly - 1, 8, 7, 1), 'stone', 3)
    lock.fill(lock.box(cx - 4, ly + 4, 8, 2, 1), 'stone', 2)
    lock.fill(lock.box(cx - 1, ly + 1, 2, 3), 'line', 0)
    put(a, lock)
    return a


# --- three and four Natures

def blossom(a, x, y, r, dark, light):
    """A flower with five round petals, seen from the front."""
    f = layer(a)
    for k in range(5):
        petal = f.ellipse(*around(x, y, math.radians(k * 72 - 90), r * 0.62), r * 0.52, r * 0.52)
        f.fill(petal, *(light if k in (0, 4) else dark))
    f.fill(f.ellipse(x, y, r * 0.36, r * 0.36), 'gold', 1)
    put(a, f)


def leaf_tufts(a, places, step):
    """Little arcs that make a green surface look like leaves."""
    for x, y in places:
        x, y = round(x), round(y)
        a.dots([(x - 2, y + 1), (x - 1, y), (x, y), (x + 1, y), (x + 2, y + 1)], 'leaf', step)


def claws(a, x, y):
    for dx in (-3, 0, 3):
        a.fill(a.poly([(x + dx - 1.4, y), (x + dx, y + 3.6), (x + dx + 1.4, y)]), 'bone', 2)


def vine(a, points, widths, side=1, thorn=5):
    """A thorny vine that stands on its own, with light on its left."""
    v = layer(a)
    m = v.line(points, widths)
    v.fill(m, 'leaf', 1)
    v.fill(m & v.line([(x - 1, y - 0.8) for x, y in points], [max(1, w - 1.4) for w in widths]), 'leaf', 2)
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        x, y = (x0 + x1) / 2, (y0 + y1) / 2
        v.fill(v.poly([(x, y - 1.8), (x + side * thorn, y - 2.6), (x, y + 1.8)]) & ~m, 'bone', 2)
        side = -side
    put(a, v)


def tufts(a, places, ramp, step):
    """Little hooks of fur."""
    for x, y in places:
        a.dots([(x - 1, y), (x, y + 1), (x + 1, y)], ramp, step)


def briar_beast(p):
    """Nature x 3: a round, shaggy monster in thorny vines, with a very big mouth and flowers on its head."""
    a = Art(72, 74)
    cx, g = 36, 74
    wide, up = p.girth, p.up
    soil_foot(a, cx, 15, 3.6)
    a.outline()
    if p.power > 0:  # vines that it calls out of the ground
        high = 34 if p.power == 2 else 19
        for s in (-1, 1):
            path = one_side(cx, g, s, (21, -3), (27, -high * 0.36), (24, -high * 0.72), (30, -high))
            vine(a, path, [6, 5, 4, 1.4], s)
    else:
        tip = cx + 18 + p.sway
        path = [(cx + 13, g - 8), (cx + 18, g - 9), (cx + 20, g - 17), (cx + 16, g - 24), (tip, g - 32)]
        vine(a, path, [5, 4, 4, 3, 2.4], 1, 4)
        rose(a, tip, g - 33, ROSEBUD)

    ry = 20.4 + up / 2
    cy = g - 6 - ry
    body = layer(a)
    fur = body.ellipse(cx, cy, 16 + wide, ry)
    for s in (-1, 1):
        for x, y in ((12.6, -13), (16.4 + wide, -5), (17 + wide, 4), (14.6 + wide, 12)):
            fur |= body.poly(one_side(cx, cy + y, s, (x - 6, -6), (x - 0.4, -5), (x + 2.6, 3), (x - 5, 3)))
    body.ball(cx, cy, 19, ry + 1, 'plum', [1, 2, 3], fur, [0.1, 0.7])
    y = round(cy) - 11
    tufts(body, ((cx - 12, y + 2), (cx - 14, y + 13), (cx - 9, y + 25), (cx - 3, y + 27)), 'plum', 4)
    tufts(body, ((cx + 11, y + 1), (cx + 13, y + 15), (cx + 8, y + 26), (cx + 2, y + 28)), 'plum', 0)
    put(a, body)

    for s in (-1, 1):  # horns
        horn = layer(a)
        m = horn.line([(cx + s * 8, cy - ry + 4), (cx + s * 13.6, cy - ry + 1), (cx + s * 14, cy - ry - 6)], [6, 5, 1])
        horn.fill(m, 'bone', 2 if s < 0 else 1)
        put(a, horn)

    wrap = layer(a)  # a vine around its belly
    path = [(cx - 16 - wide, cy + 3), (cx - 8, cy + 10), (cx, cy + 12), (cx + 8, cy + 10), (cx + 16 + wide, cy + 4)]
    for (x, z), side in zip(path[1:4], (-1, 1, 1)):
        wrap.fill(wrap.poly([(x - 2, z), (x + side, z - 5), (x + 2, z)]), 'bone', 2)
    wrap.fill(wrap.line(path, [3.4, 3.4]), 'leaf', 2)
    wrap.fill(wrap.line([(x, z - 0.8) for x, z in path], [1.6, 1.6]), 'leaf', 3)
    put(a, wrap)

    eyes(a, cx, y, 3, p.eyes, big=True)
    brows(a, cx, y, 3, ('plum', 0), p, big=True)
    cheeks(a, cx, y + 5, 11, ('pink', 0), p.power < 0, big=True)
    jaws(a, cx, y + 6, p)

    for s in (-1, 1):
        foot = layer(a)
        foot.ball(cx + s * 8, g - 6, 5.4, 4, 'plum', [1, 2, 3])
        claws(foot, cx + s * 8, g - 4.4)
        put(a, foot)
    elbow, hand = by_power(
        p, ((20, -20), (18, -32)), ((19.4, -19), (17, -13 - up)), ((23, -32), (21, -44)), ((22, -20), (20, -10)))
    for s in (-1, 1):
        vine(a, one_side(cx, g, s, (15, cy + 1 - g), elbow, hand), [5, 5, 5], s)
        paw = layer(a)
        down = 1 if hand[1] > elbow[1] else -1
        paw.ball(cx + s * hand[0], g + hand[1], 3.8, 3.4, 'leaf', [2, 3, 4])
        for d in (-2.6, 0, 2.6):
            x, low = cx + s * hand[0] + d, g + hand[1] + down * 2
            paw.fill(paw.poly([(x - 1.2, low), (x, low + down * 4), (x + 1.2, low)]), 'bone', 2)
        put(a, paw)
    for dx, dy, r in ((-8, 2, 3.8), (8, 2, 3.8), (0, 0, 5.4)):
        x = cx + dx + (p.sway if dx == 0 else 0)
        blossom(a, x, cy - ry + dy, r, ('plum', 2 if dx else 3), ('plum', 3 if dx else 4))
    return a


def jaws(a, cx, y, p):
    """The big mouth of the Briar Beast."""
    w, h = by_power(p, (6, 3), (10, 8), (12, 17), (10, 11))
    m = smooth(a, [(cx - w, y + 1), (cx, y + 2.4), (cx + w, y + 1),
                   (cx + w * 0.8, y + h * 0.7), (cx, y + h + 1), (cx - w * 0.8, y + h * 0.7)])
    a.fill(m, 'blood', 0)
    a.fill(m & a.ellipse(cx, y + h + 1, w * 0.6, h * 0.42), 'pink', 0)
    if p.power >= 0:
        for k in range(-2, 3):
            x = cx + k * w * 0.36
            a.fill(m & a.poly([(x - 2, y), (x, y + 5.4), (x + 2, y)]), 'bone', 2)
        for x in (cx - w * 0.5, cx + w * 0.5):
            a.fill(m & a.poly([(x - 2, y + h + 2), (x, y + h - 4), (x + 2, y + h + 2)]), 'bone', 2)


def mushroom(a, x, y, r):
    m = layer(a)
    m.fill(m.box(x - r * 0.4, y - r, r * 0.8, r), 'bone', 2)
    cap = m.ellipse(x, y - r, r, r * 0.9) & (m.y < y - r * 0.8)
    m.fill(cap, 'blood', 2)
    m.fill(cap & (m.x < x - r * 0.3), 'blood', 3)
    m.dots([(x - 1, y - r * 1.4), (x + r * 0.5, y - r * 1.2)], 'bone', 2)
    put(a, m)


def old_forest(p):
    """Nature x 4: an ancient tree giant with a big crown of leaves, a sleepy, kind face and a beard of moss."""
    a = Art(84, 86)
    cx, g = 42, 86
    wide, up = p.girth, p.up
    lash = by_power(p, 0, 0, 6, 2)

    body = layer(a)  # trunk, roots and arms are one piece
    bark = smooth(body, both_sides(cx, g, [
        (12, -48 - up), (15 + wide, -40 - up), (15 + wide, -30 - up / 2), (13, -17), (15, -9), (18, -4), (9, -3)]))
    elbow, hand = by_power(
        p, ((21, -25), (20, -34)), ((20, -25 - up), (21, -15 - up)), ((24, -33), (28, -47)), ((24, -28), (29, -19)))
    for s in (-1, 1):
        bark |= body.line(one_side(cx, g, s, (8, -9), (15, -5), (19 + lash * 0.6, -4 - lash)), [9, 6, 3])
        bark |= body.line(one_side(cx, g, s, (9, -29 - up), elbow, hand), [12, 8, 7])
        x, y = cx + s * hand[0], g + hand[1]
        away = 1 if hand[1] > elbow[1] else -1
        for d in (-3, 0, 3):  # fingers
            bark |= body.line([(x + d * 0.6, y), (x + d * 1.2, y + away * (5.6 - abs(d) * 0.4))], [3, 1.6])
    body.fill(bark, 'wood', 3)
    body.fill(bark & (~np.roll(bark, -4, 1) | (body.x > cx + 12)), 'wood', 2)  # shadow along every right edge
    body.fill(bark & ~np.roll(bark, -2, 1) & (body.x > cx + 12), 'wood', 1)
    body.fill(bark & ~np.roll(bark, 2, 1) & (body.x < cx), 'wood', 4)
    for x, y0, y1 in ((-4, -9, -4), (4, -10, -5)):
        body.fill(body.line([(cx + x, g + y0), (cx + x * 1.2, g + y1)], [1, 1]), 'wood', 2)
    put(a, body)

    y = g - 36 - p.face
    beard = layer(a)
    hang = p.sway * 0.6
    hair = smooth(beard, [
        (cx - 15.6, y - 1), (cx - 12.4, y + 7), (cx, y + 10), (cx + 12.4, y + 7), (cx + 15.6, y - 1),
        (cx + 14.6, y + 13), (cx + 11, y + 19), (cx - 11, y + 19), (cx - 14.6, y + 13)])
    for dx, low, r in ((-8, 17, 5), (8, 17, 5), (-3 + hang, 20, 4.6), (4 + hang, 19, 4.4), (hang, 23, 3)):
        hair |= beard.ellipse(cx + dx, y + low, r, r)
    beard.ball(cx, y + 14, 16, 15, 'leaf', [1, 2, 3], hair, [0.1, 0.5])
    put(a, beard)
    for x, y0, y1 in ((-7, 15, 19), (0, 17, 21), (7, 15, 19)):
        a.fill(a.line([(cx + x, y + y0), (cx + x + hang, y + y1)], [1, 1]), 'leaf', 1)
    forest_face(a, cx, y, p)

    leaves = layer(a)
    puff = 1 + max(-0.5, p.power) * 0.03
    for dx, dy, r in ((0, -53.4, 7.4), (-9, -53, 7), (9, -53, 7), (-17, -47, 6.6), (17, -47, 6.6),
                      (-9, -48.6, 6), (9, -48.6, 6), (0, -50, 7.4)):
        x, y = cx + dx * puff + p.sway * (0.6 if dy < -50 else 0.2), g + 40 + (dy - 40) * puff - up
        steps, cut = ([1, 2, 3], [0.24, 0.72]) if dx < 9 else ([1, 2], [0.4])
        leaves.ball(x, y, r * puff, r * puff * 0.92, 'leaf', steps, None, cut)
    leaf_tufts(leaves, ((cx - 11, g - 57 - up), (cx - 1, g - 59 - up), (cx - 18, g - 50 - up)), 4)
    leaf_tufts(leaves, ((cx + 10, g - 56 - up), (cx + 18, g - 49 - up), (cx, g - 51 - up)), 3)
    put(a, leaves)
    mushroom(a, cx + 14, g - 2, 4.4)
    return a


# The eyes of the Old Forest are big, with heavy lids (l). It has a face of its own, that is easy to read.
FOREST_EYES = {
    'open': 'llllll/######/#oo###/#oo###/######/.####.',
    'blink': '....../llllll/llllll/#llll#/.####.',
    'squeeze': '###.../...##./.....#/...##./###...',
    'wide': '.####./#oo###/#oo###/######/####o#/.####.',
}


def forest_face(a, cx, y, p):
    text, ink = FOREST_EYES[p.eyes], INK | {'l': ('wood', 2)}
    write(a, cx - 9, y, text, ink)
    write(a, cx + 3, y, text, ink, mirror='o' not in text)
    high = 2 if p.eyes == 'wide' else 0
    for s in (-1, 1):  # brows of moss that hang down at the sides
        brow = a.line(one_side(cx, y - high, s, (3, -1.6), (8, -2), (12, 1.4)), [2.4, 3.4, 2])
        a.fill(brow, 'leaf', 3 if s < 0 else 2)
    grand_cheeks(a, cx, y + 6, 7, ('pink', 0), p.power < 0)
    if p.power > 0:
        mouth(a, cx, y + 13, p.mouth, big=True)
    whiskers = layer(a)
    for s in (-1, 1):
        path = one_side(cx, y, s, (2.4, 9.4), (6, 10.6), (9.4, 12), (12, 10.4))
        whiskers.fill(whiskers.line(path, [4, 4.4, 3, 1]), 'leaf', 4)
    put(a, whiskers)
    a.fill(a.ellipse(cx, y + 6.5, 3, 2.6), 'wood', 2)
    a.fill(a.ellipse(cx - 0.6, y + 5.6, 2, 1.4), 'wood', 4)


# --- three and four Moons

def bunny(a, x, y, p):
    """A white bunny that naps on the Full Moon. It lies on the row `y`, and hops up when the moon strikes."""
    awake = p.power > 0
    y -= by_power(p, 0, 0, 6, 1)
    back = layer(a)
    back.fill(back.ellipse(x + 9.6, y - 4, 2, 2), 'gold', 3)
    trunk = back.ellipse(x + 3.6, y - 4, 6, 4.4 + p.up * 0.2)
    back.fill(trunk, 'bone', 2)
    back.fill(trunk & (back.y > y - 2), 'bone', 1)
    put(a, back)
    ears = ((-5.5, -7, -7, -14), (-2, -7, -1, -14)) if awake else ((-4, -8, 3.5, -11.4), (-1, -6, 6, -6.6))
    for x0, y0, x1, y1 in ears:
        ear = layer(a)
        root, tip = (x + x0, y + y0), (x + x1, y + y1)
        ear.fill(ear.line([root, tip], [2.6, 3.4, 2.4]), 'bone', 2)
        ear.fill(ear.line([tip, ((root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2)], [1, 1]), 'pink', 1)
        put(a, ear)
    head = layer(a)
    head.fill(head.ellipse(x - 4, y - 4.6, 5, 4.4), 'bone', 2)
    put(a, head)
    fx, fy = round(x) - 8, round(y) - 6
    sight = ((1, 0), (1, 1), (5, 0), (5, 1)) if awake else ((0, 0), (1, 1), (2, 0), (5, 0), (6, 1), (7, 0))
    a.dots([(fx + dx, fy + dy) for dx, dy in sight], *INK['#'])
    a.dots([(fx + 3, fy + 2)] if awake else [(fx + 3, fy + 2), (fx + 4, fy + 2)], 'pink', 0)


def craters(a, moon, places, steps=(2, 1)):
    """Dents in a moon, with a dark upper edge."""
    for x, y, r in places:
        a.fill(moon & a.ellipse(x, y, r, r * 0.9), 'gold', steps[0])
        a.fill(moon & a.ellipse(x, y, r, r * 0.9) & ~a.ellipse(x + 0.8, y + 1, r, r * 0.9), 'gold', steps[1])


def full_moon(p):
    """Moon x 3: a fat, content moon in a silver cradle. A bunny sleeps on its head."""
    p = asleep(p)
    a = Art(68, 74)
    cx, g = 34, 74
    stone_foot(a, cx, 15, 3.8)
    post(a, cx - 3, g - 13, 6, 8, 'stone', 2)
    a.fill(a.ellipse(cx, g - 11, 5, 2), 'stone', 4)
    a.outline()
    rise = by_power(p, -2, 0, 4, 2) + p.up * (p.power == 0)
    r = 16 + (p.power == 2)
    cy = g - 29.5 - rise

    moon = layer(a)
    disc = moon.ellipse(cx, cy, r + p.girth, r)
    moon.fill(disc, 'blue', 3)
    moon.fill(disc & moon.ellipse(cx - 1.4, cy - 1.2, r - 0.6 + p.girth, r - 0.4), 'gold', 2)
    moon.fill(disc & moon.ellipse(cx - 3.4, cy - 3, r - 3, r - 3), 'gold', 3)
    craters(moon, disc, ((cx - 10, cy - 7, 2.6), (cx - 9, cy + 9, 2)))
    craters(moon, disc, ((cx + 9, cy - 8, 3), (cx + 11, cy + 5, 2.4)), (1, 0))
    y = round(cy) - 4
    eyes(moon, cx, y, 3, p.eyes, big=True)
    cheeks(moon, cx, y + 5, 7, ('pink', 1), p.power < 0, big=True)
    mouth(moon, cx, y + 5, p.mouth, big=True)
    put(a, moon)

    cradle = layer(a)
    arc = cradle.ellipse(cx, g - 29.5, 20, 20.4) & ~cradle.ellipse(cx, g - 33.4, 18.6, 19) & (cradle.y > g - 27)
    cradle.fill(arc, 'stone', 3)
    cradle.fill(arc & (cradle.x < cx - 5), 'stone', 4)
    cradle.fill(arc & (cradle.x > cx + 9), 'stone', 2)
    put(a, cradle)
    for s in (-1, 1):
        tip = layer(a)
        tip.ball(cx + s * 19.4, g - 28, 2.6, 2.6, 'gold', [0, 1, 2])
        put(a, tip)
    bunny(a, cx, cy - r + 3, p)
    twinkle(a, p, ((cx + 20, g - 47), (cx - 20, g - 46), (cx - 17, g - 53), (cx + 17, g - 54)))
    return a


def star_crown(a, cx, y, p):
    """A golden crown with its lower edge at `y` and a big star on top."""
    c = layer(a)
    m = c.poly(both_sides(cx, y, [(0, -7), (4, -3.4), (9, -6), (7, 0)]))
    c.fill(m, 'gold', 0)
    c.fill(m & (c.x < cx - 2), 'gold', 1)
    c.dots([(cx - 9, y - 7), (cx + 8, y - 7)], 'gold', 2)
    c.fill(c.box(cx - 1, y - 3, 2, 2), 'blue', 2)
    put(a, c)
    top = layer(a)
    y -= 10
    far = 5 + (p.power == 2) * 1.5
    m = top.poly([around(cx, y, math.radians(k * 36 - 90), 2.3 if k % 2 else far) for k in range(10)])
    top.fill(m, 'gold', 1)
    top.fill(m & (top.x < cx + 0.6), 'gold', 2)
    put(a, top)


def puffs(a, places):
    """A blue cloud out of round puffs. Each has a middle and a size."""
    cloud = layer(a)
    for x, y, r in places:
        cloud.fill(cloud.ellipse(x, y, r, r), 'blue', 2)
    for x, y, r in places:
        cloud.fill(cloud.ellipse(x - 0.4, y - 1.3, r - 0.6, r - 1.3), 'blue', 3)
    put(a, cloud)


def moon_queen(p):
    """Moon x 4: a queen with a full moon for a face, hair of clouds and a gown of night sky. She rides a crescent."""
    p = asleep(p)
    a = Art(84, 88)
    middle, g = 42, 88
    cx = middle + 3  # the crescent needs some room on the left
    up = p.up
    whirl = by_power(p, -2, 0, 4, 2)
    hy = g - 36 - up  # the middle of her face

    throne = layer(a)
    more = by_power(p, -1, 0, 3, 1)
    x, y = middle - 1, g - 31 - more
    outer = throne.ellipse(x, y, 25 + more, 26 + more)
    moon = outer & ~throne.ellipse(x + 11, y - 7, 22 + more * 0.6, 23 + more * 0.6) & (throne.x < cx + 8)
    throne.fill(moon, 'gold', 2)
    throne.fill(moon & ~throne.ellipse(x - 2.4, y - 1.6, 24 + more, 25 + more), 'gold', 1)
    craters(throne, moon, ((x - 19, y - 6, 2.2), (x - 17, y + 8, 2.8)), (1, 0))
    if p.power == 2:
        throne.shift(moon, 1)
    put(a, throne)

    lift = p.sway * 0.4 + max(0, p.power)
    locks = ((13.4, 9 - lift, 4.4), (14, 2 - lift * 0.5, 4.8), (11, -6, 4.8))
    puffs(a, [(cx + s * dx, hy + dy, r) for s in (-1, 1) for dx, dy, r in locks])

    gown = layer(a)
    skirt = smooth(gown, both_sides(cx - 1, g, [
        (4, -29 - up * 0.6), (7, -23), (13 + whirl * 0.6, -14), (17 + whirl, -5), (15 + whirl, -3), (8, -2)]))
    gown.fill(skirt, 'blue', 0)
    gown.fill(skirt & (gown.x < cx - 4 - (gown.y - g + 30) * 0.3), 'blue', 1)
    gown.fill(skirt & (gown.x > cx + 4 + (gown.y - g + 30) * 0.42), 'dusk', 1)
    put(a, gown)
    stars = ((-8, -11, 2), (1, -14, 2), (9, -12, 2), (-3, -9, 1), (5, -10, 1), (13, -9, 1), (-3, -17, 1))
    for k, (dx, dy, size) in enumerate(stars):
        star(a, cx + dx, g + dy, 1 if (p.turn + k) % 4 == 0 else size, 'gold', 2)
    spread = 1 + whirl * 0.05
    hem = ((-18, 0.6, 2.8), (18, 0.6, 2.8), (0, 0.4, 3.4), (-12.6, 0, 3.6), (12.6, 0, 3.6),
           (-6, -0.2, 3.8), (6, -0.2, 3.8))
    puffs(a, [(middle + dx * spread, g - 5 + dy, r) for dx, dy, r in hem])

    elbow, hand = by_power(
        p, ((12, -23), (5, -25)), ((13, -22), (15.4, -14)), ((19, -31), (25, -42)), ((18, -23), (25, -27)))
    for s in (-1, 1):
        palm = layer(a)
        palm.fill(palm.ellipse(cx + s * hand[0], g + hand[1], 2.4, 2.4), 'gold', 2)
        put(a, palm)
        sleeve = layer(a)
        end = (elbow[0] * 0.4 + hand[0] * 0.6, elbow[1] * 0.4 + hand[1] * 0.6)
        path = one_side(cx, g, s, (7, -26 - up * 0.6), elbow, end)
        sleeve.fill(sleeve.line(path, [5, 6, 6.4]), 'blue', 1)
        sleeve.fill(sleeve.line([path[2], path[2]], [5.4, 5.4]), 'blue', 3 if s < 0 else 2)
        put(a, sleeve)

    head = layer(a)
    face = head.ellipse(cx, hy, 12 + p.girth, 11)
    head.fill(face, 'gold', 2)
    head.fill(face & head.ellipse(cx - 2, hy - 1.6, 10.6 + p.girth, 9.8), 'gold', 3)
    y = round(hy) - 3
    eyes(head, cx, y, 2, p.eyes, big=True)
    cheeks(head, cx, y + 5, 6, ('pink', 1), p.power < 0, big=True)
    mouth(head, cx, y + 6, 'puff' if p.power < 0 else p.mouth, big=p.power > 0)
    if p.eyes == 'sleep':
        for s in (-1, 1):  # her lashes
            head.dots([(cx + s * 7 - (s > 0), y + 1)], *INK['#'])
    put(a, head)
    star_crown(a, cx, round(hy) - 8 - (p.power == 2) * 2, p)
    twinkle(a, p, ((middle + 24, g - 49), (middle + 19, g - 56), (middle - 24, g - 50), (middle + 25, g - 28)))
    return a


# --- the gardens: Sun, Nature and Moon

def isle(a, cx, rx):
    """The round flower bed that every garden grows on. Its grass lies 11 pixels above the lower edge."""
    g = a.h
    bed = layer(a)
    soil = smooth(bed, both_sides(cx, g, [(rx * 0.6, -13), (rx, -11), (rx - 1.6, -5), (rx * 0.7, -2)]))
    bed.ball(cx, g - 12, rx + 2, 14, 'wood', [0, 1, 2], soil, [0.1, 0.44])
    grass = bed.ellipse(cx, g - 11, rx + 1, 4.4)
    for k in range(-3, 4):
        grass |= bed.ellipse(cx + k * rx * 0.28, g - 8.6 - abs(k) * 0.7, 2.6, 2.6 + (k % 2))
    bed.ball(cx, g - 11, rx + 2, 8, 'leaf', [2, 3, 4], grass, [0.3, 0.86])
    put(a, bed)


def meadow(a, cx, places):
    """Tiny flowers in the grass."""
    for dx, dy, ramp, step in places:
        x, y = cx + dx, a.h + dy
        a.dots([(x, y - 1), (x - 1, y), (x + 1, y), (x, y + 1)], ramp, step)
        a.dots([(x, y)], 'gold', 0 if ramp != 'gold' else 3)


def dusk_sky(a, mask, top, bands):
    """Fills a gate with an evening sky: every band is its colour and how many rows it is high."""
    y = top
    for ramp, step, rows in bands:
        a.fill(mask & (a.y > y), ramp, step)
        y += rows


def petals(a, x, y, near, far, count, width, colours, start=0.0):
    """A ring of pointed petals. The colours take turns."""
    for k in list(range(0, count, 2)) + list(range(1, count, 2)):
        t = 2 * math.pi / count * (k + start) - math.pi / 2
        petal = layer(a)
        path = [around(x, y, t, reach) for reach in (near, (near + far) / 2, far)]
        petal.fill(petal.line(path, [width, width, 1]), *colours[k % len(colours)])
        if width > 4:
            petal.outline(own=True)
        a.stamp(petal, 0, 0)


def sun_flower(a, x, y, r, far, p, count=10, big=False):
    """A flower with a little sun for a face."""
    f = layer(a)
    far += by_power(p, -2, 0, 3, 1)
    petals(f, x, y, r - 1, far, count, r * 0.62, (('fox', 3), ('fox', 2)), p.turn * 0.25 if big else p.sway * 0.12)
    f.outline()
    f.fill(f.ellipse(x, y, r + 0.8, r + 0.8), 'fox', 1)
    f.fill(f.ellipse(x, y, r, r), 'gold', 1)
    f.fill(f.ellipse(x - r * 0.12, y - r * 0.12, r * 0.8, r * 0.76), 'gold', 3 if p.power == 2 else 2)
    flower_face(f, x, y, p, ('fox', 3), big)
    a.stamp(f, 0, 0)


def moon_flower(a, x, y, r, far, p, count=8, big=False):
    """A night flower with a sleeping moon for a face."""
    p = asleep(p)
    f = layer(a)
    size = r * (0.5 if big else 0.6)
    reach = far - size + by_power(p, -2, 0, 2, 1)
    for k in sorted(range(count), key=lambda k: (k % 2, k)):
        t = 2 * math.pi / count * (k + 0.5) + p.sway * 0.05
        lit = math.cos(t) + math.sin(t) < 0.2
        petal = layer(a)
        petal.ball(*around(x, y, t, reach), size, size, 'blue', [2, 3] if lit else [1, 2], None, [0.3])
        petal.outline('blue', 0 if big or not lit else 1)
        f.stamp(petal, 0, 0)
    f.fill(f.ellipse(x, y, r + 0.8, r + 0.8), 'blue', 0)
    f.fill(f.ellipse(x, y, r, r), 'gold', 2)
    f.fill(f.ellipse(x - r * 0.12, y - r * 0.12, r * 0.8, r * 0.76), 'gold', 3)
    flower_face(f, x, y, p, ('pink', 1), big)
    put(a, f)


def flower_face(a, x, y, p, colour, big):
    """The face of a flower, with cheeks in the given colour."""
    fx, fy = round(x), round(y)
    if big:
        cheeks(a, fx, fy + 2, 6, colour, p.power < 0, big=True)
        eyes(a, fx, fy - 3, 2, p.eyes, big=True)
        mouth(a, fx, fy + 2, p.mouth, big=True)
        return
    cheeks(a, fx, fy + 1, 3, colour, False)
    eyes(a, fx, fy - 3, 1, 'open' if p.eyes == 'wide' else p.eyes)
    mouth(a, fx, fy + 1, 'gasp' if p.power > 0 else p.mouth)


def stem(a, points, width=3):
    s = layer(a)
    s.fill(s.line(points, [width, width]), 'leaf', 2)
    put(a, s)


def leaf(a, x, y, dx, dy):
    """One pointed leaf from x, y to a tip that lies dx, dy away."""
    f = layer(a)
    m = f.line([(x, y), (x + dx * 0.5, y + dy * 0.5), (x + dx, y + dy)], [2, 5, 1])
    f.fill(m, 'leaf', 3 if dx < 0 else 2)
    f.fill(f.line([(x, y), (x + dx * 0.7, y + dy * 0.7)], [1, 1]), 'leaf', 1)
    put(a, f)


def gate(a, cx, base, w, top, bands):
    """A round stone gate with a piece of sky in it. `w` is half its width."""
    f = layer(a)
    cy = top + w  # the middle of its arch

    def arch(r):
        return f.ellipse(cx, cy, r, r) | f.box(cx - r, cy, 2 * r, base - cy)

    stones = arch(w)
    f.fill(stones, 'stone', 3)
    f.fill(stones & (f.x < cx - w * 0.3), 'stone', 4)
    f.fill(stones & (f.x > cx + w * 0.4), 'stone', 2)
    for k in range(9):  # joints between the stones
        t = math.radians(180 + k * 22.5)
        f.fill(stones & f.line([around(cx, cy, t, w - 4), around(cx, cy, t, w)], [1, 1]), 'stone', 1)
    f.fill(arch(w - 3.2), 'line', 0)
    dusk_sky(f, arch(w - 4), top + 4, bands)
    f.ramp[f.y > base] = -1
    put(a, f)


def ivy(a, places):
    """Leaves that climb up a gate."""
    for k, (x, y) in enumerate(places):
        f = layer(a)
        f.ball(x, y, 3.6 - (k % 2) * 0.6, 3, 'leaf', [2, 3], None, [0.4])
        put(a, f)


def twilight_garden(p):
    """Sun + Nature + Moon: a flower with a sun and one with a moon, in front of a gate to the evening sky."""
    a = Art(68, 74)
    cx, g = 34, 74
    up = p.up
    gate(a, cx, g - 9, 19, g - 54, (
        ('dusk', 1, 5), ('dusk', 2, 3), ('plum', 1, 3), ('plum', 2, 3), ('fox', 2, 3), ('fox', 3, 4), ('gold', 1, 30)))
    for k, (dx, dy) in enumerate(((-6, -45), (1, -47), (8, -44))):
        star(a, cx + dx, g + dy, by_power(p, 1, (2, 1, 1, 1)[(p.turn + k) % 4], 2, 2), 'gold', 3)
    ivy(a, ((cx + 17.4, g - 34), (cx + 15.6, g - 42), (cx + 10, g - 49)))
    isle(a, cx, 18)
    sun, moon = (cx - 8 + p.sway * 0.5, g - 31 - up), (cx + 9 + p.sway * 0.5, g - 26 - up)
    stem(a, [(cx - 3, g - 11), (cx - 7, g - 18), sun])
    stem(a, [(cx + 3, g - 11), (cx + 8, g - 16), moon])
    leaf(a, cx - 5, g - 13, -10, -4 + p.sway * 0.5)
    leaf(a, cx + 5, g - 12, 11, -3 - p.sway * 0.5)
    moon_flower(a, *moon, 6.5, 11, p)
    sun_flower(a, *sun, 6.5, 11, p)
    rose(a, cx - 1, g - 13 - up * 0.5, ROSE)
    meadow(a, cx, ((-11, -7, 'pink', 1), (10, -7, 'blue', 3)))
    return a


def blazing_garden(p):
    """Two Suns + Nature + Moon: the sun flower has grown over the gate, and it burns."""
    a = Art(84, 88)
    cx, g = 42, 88
    up = p.up
    grow = by_power(p, -7, 0, 7, 3)
    sun = (cx + p.sway * 0.5, g - 34 - up)
    flicker = ((0, 2, 1, -1, 2), (2, 0, 0, 1, 0), (1, 1, 2, 0, -1), (-1, 2, 0, 2, 1))[p.turn]
    flames = ((-18, -36, 4, 11), (18, -36, 4, 11), (-10.6, -44, 4.6, 12), (10.6, -44, 4.6, 12), (0, -47, 5.4, 13))
    for (dx, y, w, h), f in zip(flames, flicker):
        fire = layer(a)
        flame(fire, cx + dx, g + y - up, w, h + f + grow, p.sway * 1.5 - dx * 0.1)
        put(a, fire)
    gate(a, cx, g - 9, 23, g - 36, (('fox', 0, 10), ('fox', 1, 6), ('fox', 2, 4), ('fox', 3, 3), ('gold', 1, 30)))
    isle(a, cx, 21)
    stem(a, [(cx, g - 11), (cx, g - 20), sun], 4)
    leaf(a, cx - 1, g - 12, -13, -3 + p.sway * 0.5)
    leaf(a, cx + 1, g - 12, 13, -3 - p.sway * 0.5)
    sun_flower(a, *sun, 11.4, 17, p, 12, big=True)
    moon_flower(a, cx + 14, g - 18 - up * 0.5, 6, 9.6, p)
    rose(a, cx - 14, g - 16 - up * 0.5, ROSE)
    meadow(a, cx, ((-6, -7, 'gold', 1), (4, -6, 'pink', 1)))
    return a


def wild_garden(p):
    """Sun + two Natures + Moon: thorns and leaves have swallowed the gate, and a grumpy rose rules over it."""
    a = Art(84, 88)
    cx, g = 42, 88
    up = p.up
    reach = by_power(p, -4, 0, 8, 3)
    out = reach * 0.5
    left, right = (cx - 9 + p.sway, g - 58 - reach), (cx + 16 + p.sway, g - 53 - reach)
    vine(a, [(cx - 14, g - 40), (cx - 21 - out, g - 46 - out), (cx - 20 - out, g - 54 - reach),
             (cx - 15 - reach * 0.4, g - 58 - reach), left], [5, 5, 4, 3, 2], -1, 4)
    vine(a, [(cx + 14, g - 38), (cx + 21 + out, g - 44 - out), (cx + 21 + out, g - 51 - reach), right],
         [5, 4, 3, 2], 1, 4)
    hedge = layer(a)
    for s in (-1, 1):
        for x, y in ((20, -36), (21, -26)):
            thorn = hedge.poly(one_side(cx, g + y, s, (x - 4, -2), (x + 5, -3), (x - 3, 3)))
            hedge.fill(thorn, 'bone', 2 if s < 0 else 1)
    mass = hedge.ellipse(cx, g - 29, 18, 23)
    for k in range(11):
        t = math.radians(170 + k * 20)
        mass |= hedge.ellipse(cx + math.cos(t) * 16.4, g - 31 + math.sin(t) * 19, 5.4, 5.4)
    hedge.ball(cx, g - 29, 24, 27, 'leaf', [0, 1, 2], mass, [0.1, 0.62])
    leaf_tufts(hedge, ((cx - 13, g - 44), (cx - 18, g - 34), (cx - 5, g - 51), (cx - 16, g - 26)), 3)
    leaf_tufts(hedge, ((cx + 13, g - 44), (cx + 17, g - 35), (cx + 6, g - 51), (cx + 17, g - 27)), 2)
    put(a, hedge)
    rose(a, left[0], left[1], ROSEBUD)
    rose(a, right[0], right[1], ROSEBUD, 1)
    isle(a, cx, 21)
    leaf(a, cx - 2, g - 12, -15, -2 + p.sway * 0.5)
    leaf(a, cx + 2, g - 12, 15, -2 - p.sway * 0.5)
    rose_queen(a, cx, g - 31 - up, p)
    sun_flower(a, cx - 14, g - 18 - up * 0.5, 6, 9.6, p)
    moon_flower(a, cx + 14, g - 18 - up * 0.5, 6, 9.6, p)
    meadow(a, cx, ((-5, -7, 'pink', 1), (5, -7, 'plum', 4)))
    return a


def rose_queen(a, x, y, p):
    """A big rose with a grumpy face."""
    f = layer(a)
    far = 10.6 + by_power(p, -1.6, 0, 2.6, 1)
    for k in (0, 2, 4, 6, 1, 3, 5, 7):
        t = k * math.pi / 4 + p.sway * 0.05
        petal = layer(a)
        steps = [3, 4] if k in (3, 4, 5, 6) else [2, 3]
        petal.ball(x + math.cos(t) * far, y + math.sin(t) * far * 0.96, 6.2, 6, 'plum', steps, None, [0.4])
        petal.outline('plum', 0)
        f.stamp(petal, 0, 0)
    f.fill(f.ellipse(x, y, 11.4, 10.8), 'plum', 0)
    f.ball(x, y, 10.6, 10, 'plum', [1, 2, 3], None, [0.12, 0.74])
    fx, fy = round(x), round(y)
    cheeks(f, fx, fy + 2, 6, ('pink', 0), p.power < 0, big=True)
    eyes(f, fx, fy - 3, 2, p.eyes, big=True)
    brows(f, fx, fy - 3, 2, ('plum', 0), p, big=True)
    mouth(f, fx, fy + 3, 'grin' if p.mouth == 'smile' else p.mouth, big=True)
    put(a, f)


def silver_garden(p):
    """Sun + Nature + two Moons: a silver ring full of night, with a huge night flower and hanging silver blossoms."""
    a = Art(84, 88)
    cx, g = 42, 88
    up = p.up
    cy, r = g - 33, 23.6
    ring = layer(a)
    outer = ring.ellipse(cx, cy, r, r)
    ring.fill(outer, 'stone', 3)
    ring.fill(outer & ((ring.x - cx) + (ring.y - cy) < -6), 'stone', 4)
    ring.fill(outer & ((ring.x - cx) + (ring.y - cy) > 14), 'stone', 2)
    ring.fill(ring.ellipse(cx, cy, r - 3.6, r - 3.6), 'line', 0)
    sky = ring.ellipse(cx, cy, r - 4.4, r - 4.4)
    dusk_sky(ring, sky, cy - r, (('dusk', 0, 11), ('dusk', 1, 7), ('blue', 0, 8), ('blue', 1, 30)))
    put(a, ring)
    for k, (dx, dy) in enumerate(((-9, -50), (0, -53), (9, -50), (-14, -43), (14, -42))):
        star(a, cx + dx, g + dy, by_power(p, 1, (2, 1, 1, 1)[(p.turn + k) % 4], 3, 2), 'gold', 3)
    isle(a, cx, 21)
    moon = (cx + p.sway * 0.5, g - 30 - up)
    stem(a, [(cx, g - 11), moon], 4)
    leaf(a, cx - 1, g - 13, -13, -4 + p.sway * 0.5)
    leaf(a, cx + 1, g - 13, 13, -4 - p.sway * 0.5)
    for s in (-1, 1):
        silver_string(a, cx + s * 22.6, g - 41, p)
    moon_flower(a, *moon, 11, 18, p, 10, big=True)
    for angle, size in ((-152, 3.4), (-28, 3.4), (-130, 4.2), (-50, 4.2), (-110, 3.6), (-70, 3.6)):
        blossom(a, *around(cx, cy, math.radians(angle), r - 1), size, ('stone', 4), ('gold', 3))
    crest = layer(a)
    moon = crest.ellipse(cx, g - 55.6, 5.4, 5.4) & ~crest.ellipse(cx + 2.6, g - 57.6, 4, 4)
    crest.fill(moon, 'gold', 2)
    crest.fill(moon & ~crest.ellipse(cx - 1, g - 56.6, 5, 5), 'gold', 1)
    put(a, crest)
    sun_flower(a, cx - 15, g - 17 - up * 0.5, 5.6, 8.6, p)
    rose(a, cx + 14, g - 16 - up * 0.5, ROSE)
    return a


def silver_string(a, x, y, p):
    """Three white bells that hang below each other and swing."""
    f = layer(a)
    for k, w in enumerate((2.8, 2.4, 1.8)):
        bx, by = x + p.sway * k * 0.5, y + k * 4.4
        bell = f.ellipse(bx, by, w, 2.2) | f.box(bx - w, by, 2 * w, 2)
        f.fill(bell, 'stone', 4)
        f.fill(bell & (f.x < bx), 'gold', 3)
        f.fill(f.box(bx - 0.6, by + 2, 1.2, 1), 'gold', 1)
    put(a, f)


TOWERS = {
    'bonfire-king': bonfire_king, 'captured-sun': captured_sun,
    'briar-beast': briar_beast, 'old-forest': old_forest,
    'full-moon': full_moon, 'moon-queen': moon_queen,
    'twilight-garden': twilight_garden, 'blazing-garden': blazing_garden,
    'wild-garden': wild_garden, 'silver-garden': silver_garden,
}

# Where their attacks start, counted from the pixel they stand on.
HEARTS = {
    'bonfire-king': (0, -24), 'captured-sun': (0, -36),
    'briar-beast': (0, -24), 'old-forest': (0, -22),
    'full-moon': (0, -30), 'moon-queen': (3, -36),
    'twilight-garden': (0, -27), 'blazing-garden': (0, -33), 'wild-garden': (0, -30), 'silver-garden': (0, -30),
}


def sprites():
    return standing(TOWERS)
