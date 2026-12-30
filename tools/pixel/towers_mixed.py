"""Merges of three and four with two elements: the families of Burning Bramble, Eclipse and Nightbloom.

The element that was used more often has taken over: the more Sun a bramble holds, the more it is a bonfire,
and the more Nature, the more it is a thicket. At rest, a tower of three fills at most 46x56 pixels and
a tower of four 52x62. Attacks may reach further, so the pictures have room around them.
"""
import math
from contextlib import contextmanager
from dataclasses import dataclass, replace

from pix import Art
from towers import (INK, ROSE, ROSEBUD, asleep, beams, behind, brows, cheeks, eyes, mouth, rose, soil_foot, standing,
                    star, stone_foot, twinkle, write)

HOT = INK | {'o': ('gold', 2), 'm': ('fox', 2), 't': ('gold', 2)}  # eyes and mouths with a fire behind them
PALE = INK | {'#': ('blue', 3)}  # faces on the night side
SIDES = (-1, 1)


# --- tools for big towers

@contextmanager
def layer(a, **outline):
    """A part with an outline of its own, on top of everything that is already there."""
    part = Art(a.w, a.h)
    yield part
    part.outline(**outline)
    a.stamp(part, 0, 0)


def act(p, rest, gather, burst, after):
    """The value for this moment: at rest, or for one of the three steps of an attack."""
    return {0: rest, -1: gather, 2: burst, 1: after}[p.power]


def wave(p, k, *values):
    """One of four values. Neighbours with another `k` are at another point of the loop."""
    return values[(p.turn + k) % 4]


def around(k, count, turn=0.0):
    """The direction of number `k` of `count` things in a circle. The first one points up."""
    t = (k + turn) * math.tau / count - math.pi / 2
    return math.cos(t), math.sin(t)


def curve(points, steps=6):
    """A smooth way through all points."""
    def between(o, q, r, s, t):
        return q + 0.5 * ((r - o) * t + (2 * o - 5 * q + 4 * r - s) * t ** 2 + (3 * q - o - 3 * r + s) * t ** 3)

    pts = [points[0], *points, points[-1]]
    way = [tuple(between(*axis, k / steps) for axis in zip(*four))
           for four in zip(pts, pts[1:], pts[2:], pts[3:]) for k in range(steps)]
    return [*way, points[-1]]


def vine(a, points, widths, thorns=(), tone=1, length=3.4):
    """A vine with light on its upper left.

    `thorns` lists where they grow, from 0 to 1. Below 0 they grow on the other side.
    """
    way = curve(points)
    with layer(a) as v:
        for at in thorns:
            k = max(1, round(abs(at) * (len(way) - 2)))
            (x0, y0), (x, y), (x1, y1) = way[k - 1:k + 2]
            size = math.hypot(x1 - x0, y1 - y0) or 1
            dx, dy = (x1 - x0) / size, (y1 - y0) / size
            far = math.copysign(widths[0] / 2 + length, at)
            thorn = v.poly([(x - dx * 2, y - dy * 2), (x + dy * far, y - dx * far), (x + dx * 2, y + dy * 2)])
            v.fill(thorn, 'bone', 2)
        v.fill(v.line(way, widths), 'leaf', tone)
        v.fill(v.line([(x - 0.6, y - 0.6) for x, y in way], [max(0.6, w - 1.8) for w in widths]), 'leaf', tone + 1)


def leaf(a, x, y, tx, ty, w, tone=2, bend=0, singed=False):
    """A pointed leaf from x, y to its tip, with a dark rib. The tip of a singed one glows."""
    size = math.hypot(tx - x, ty - y)
    nx, ny = (ty - y) / size, (x - tx) / size
    if ny > 0:
        nx, ny = -nx, -ny  # this side looks up, to the light

    def edge(s):
        return [(x + (tx - x) * t + nx * (s * w + bend) * q, y + (ty - y) * t + ny * (s * w + bend) * q)
                for t, q in ((0, 0.25), (0.25, 0.85), (0.5, 1), (0.75, 0.65), (1, 0))]

    top, rib, low = edge(1), edge(0), edge(-1)
    with layer(a) as v:
        whole = v.poly(top + low[::-1])
        v.fill(whole, 'leaf', tone)
        v.fill(v.poly(top + rib[::-1]), 'leaf', tone + 1)
        v.fill(v.line(rib[:-1], [0.8, 0.8]), 'leaf', tone - 1)
        if singed:
            v.fill(whole & v.ellipse(tx, ty, size * 0.3, size * 0.3), 'fox', 2)
            v.fill(whole & v.ellipse(tx, ty, size * 0.2, size * 0.2), 'gold', 0)


def leaves(a, cx, y, near, far, rise, w, sway, bend=0, singed=()):
    """Two leaves on the ground. `singed` lists the sides that burn."""
    for s in SIDES:
        leaf(a, cx + s * near, y, cx + s * far, y - rise - sway, w, 1 if s > 0 else 2, bend, s in singed)


def golden_star(a, x, y, tone=1):
    with layer(a) as s:
        write(s, x - 2, y - 2, '..g../.ggg./gghgg/.ggg./..g..', {'g': ('gold', tone), 'h': ('gold', 3)})


# --- brambles

FIRE = ((1, 'fox', 1), (0.8, 'fox', 2), (0.6, 'gold', 0), (0.42, 'gold', 1))  # from the outside to the core
BLAZE = (0, 3, 1, -2)  # how much the flames of a big and of a small fire flicker
TUFT = (0, 2, 1, -1)

FURNACE = {  # a mouth with a fire in it: h is hot, w is white hot, t is a tooth
    'smile': '#t######t#/#tthhhhtt#/.#hwwwwh#./..#hwwh#../...####...',
    'puff': '..######../.#hhhhhh#./..######..',
    'shout': '..######../.#tthhtt#./#tthhhhtt#/#hhwwwwhh#/#hwwwwwwh#/#hwwwwwwh#/.#hwwwwh#./..######..',
    'gasp': '...####.../..#hhhh#../.#hwwwwh#./.#hwwwwh#./..#hwwh#../...####...',
}


def fire(a, x, y, p, grow, flicker, tongues, drop=0.0, heat=0.0):
    """Tongues of fire that melt into one blaze.

    Each tongue is listed with its place, half its width, its height and how far it bends. `drop` lowers the outer
    ones, and `heat` makes the core larger.
    """
    for size, ramp, step in FIRE:
        size += heat * (1 - size)
        for k, (dx, w, h, bend) in enumerate(tongues):
            foot, h, bend = y + abs(dx) * drop, (h + wave(p, k, *flicker)) * grow * size, (bend + p.sway) * size
            way = curve([(x + dx, foot), (x + dx - bend * 0.35, foot - h * 0.5), (x + dx + bend, foot - h)])
            w *= size
            a.fill(a.line(way, [2 * w, 2.1 * w, 1.7 * w, 0.95 * w, 1]), ramp, step)


def embers(a, p, places):
    """Sparks that rise and go out."""
    for k, (x, y) in enumerate(places):
        t = (p.turn + k) % 4
        if t < 3 or p.power > 0:
            colour = (('gold', 1), ('fox', 3), ('fox', 2), ('fox', 2))[t]
            a.dots([(x + (0, 1, 0, -1)[t], y - 2 * t - 3 * max(0, p.power))], *colour)


def spike(a, x, y, tx, ty, w, lit=True, hot=False):
    """A pale thorn from x, y to its tip. The tip of a hot one glows."""
    dx, dy = tx - x, ty - y
    size = math.hypot(dx, dy)
    nx, ny = dy / size * w, -dx / size * w
    thorn = a.poly([(x + nx, y + ny), (tx, ty), (x - nx, y - ny)])
    a.fill(thorn, 'bone', 2 if lit else 1)
    if hot:
        a.fill(thorn & ((a.x - x) * dx + (a.y - y) * dy > size * size * 0.42), 'fox', 3 if lit else 2)


def berry(a, cx, y, rx, ry):
    a.ball(cx, y, rx, ry, 'plum', [1, 2, 3], None, [0.18, 0.74])


def small_berry(a, x, y, size, p, k=0):
    """A baby of the big berry. It only watches."""
    with layer(a) as b:
        berry(b, x, y, size, size)
        ink = {'s': ('leaf', 1), 'l': ('leaf', 3), 'd': ('leaf', 2)}
        write(b, x - 3, round(y - size) - 1, '...s.../.lllld./ll.l.dd', ink)
    blinks = p.turn == 1 and p.power == 0 if k else p.eyes == 'blink'
    for dx in (-2, 1):
        a.dots([(x + dx, y)] if blinks else [(x + dx, y - 1), (x + dx, y)], 'line', 0)
    a.dots([(x - 3, y + 1), (x + 2, y + 1)], 'pink', 0)


def garland(a, cx, y, wide):
    """A thin vine with leaves that is tied around the forehead."""
    half = wide / 2
    way = [(cx - wide, y), (cx - half, y - 3), (cx, y - 1), (cx + half, y - 4), (cx + wide, y - 1)]
    a.fill(a.line(way, [2, 2.6, 2]), 'leaf', 1)
    a.dots([(cx - half - 2, y - 4), (cx - half - 1, y - 4), (cx + half - 2, y - 5), (cx + half - 1, y - 5)], 'leaf', 4)


def grumpy_eyes(a, cx, y, p, wide=6):
    """The look of the family: a fire behind the eyes and slanted brows."""
    cheeks(a, cx, y + 5, wide, ('pink', 0), p.power < 0, big=True)
    eyes(a, cx, y, 3, p.eyes, big=True, ink=HOT)
    brows(a, cx, y, 4, ('plum', 0), p, big=True)


def furnace(a, cx, y, p):
    """A grin with a flickering fire in it."""
    hot = p.turn % 2
    ink = {'#': ('line', 0), 'h': ('fox', 2 + hot), 'w': ('gold', 1 + hot), 't': ('bone', 2)}
    write(a, cx - 5, y, FURNACE[p.mouth], ink)


def grin(a, cx, y, p, rest='grin'):
    mouth(a, cx, y, rest if p.mouth == 'smile' else p.mouth, big=True, ink=HOT)


def curls(a, cx, y, path, widths, thorns):
    """Two arms like young ferns, rolled up at the tip. `path` is the one on the right."""
    for s in SIDES:
        vine(a, [(cx + s * px, y + py) for px, py in path], widths, [s * at for at in thorns], 1 + (s < 0), 3)


def comet(a, x, y, r, tail):
    """A ball of fire with a tail."""
    dx, dy = tail
    with layer(a) as c:
        for size, ramp, step in FIRE[:3]:
            way = [(x + dx * t * size, y + dy * t * size) for t in (0, 0.5, 1)]
            c.fill(c.line(way, [2 * r * size, 1.5 * r * size, 0.4]), ramp, step)
        c.fill(c.ellipse(x, y, r * 0.8, r * 0.8), 'gold', 1)
        c.fill(c.ellipse(x - 0.6, y - 0.4, r * 0.5, r * 0.5), 'gold', 3)


def coals(a, cx, y, hot):
    """What glows between the stones of a fire pit."""
    with layer(a) as f:
        f.fill(f.ellipse(cx, y - 3, 18, 3.4), 'blood', 0)
        f.fill(f.ellipse(cx, y - 3.4, 16, 2.4), 'fox', 1 + hot)
        f.fill(f.ellipse(cx, y - 3.2, 11, 1.8), 'gold', hot)


def pit_stones(a, cx, y):
    places = (-16.5, -4, 3.4), (16.5, -4, 3.4), (-10, -2.6, 4), (10, -2.6, 4), (-3.4, -2.2, 3.8), (3.8, -2.2, 3.8)
    for dx, dy, rx in places:
        with layer(a) as b:
            b.ball(cx + dx, y + dy, rx, 2.6, 'stone', [1, 2, 3], None, [0.3, 0.72])


def thorn_crown(a, cx, y):
    with layer(a) as c:
        for dx, h in ((-8, 5), (8, 5), (0, 8)):
            low = abs(dx) * 0.2
            spike(c, cx + dx * 0.9, y + 1 + low, cx + dx * 1.3, y - h + low, 2.8, dx <= 0)
        c.fill(c.line([(cx - 10.4, y + 3), (cx, y), (cx + 10.4, y + 3)], [2, 2.4, 2]), 'leaf', 1)
        c.fill(c.line([(cx - 9.4, y + 2), (cx - 2, y - 0.4)], [1, 1]), 'leaf', 3)


def hot_spikes(a, cx, y, p, rows):
    """Glowing thorns on both sides of the body: `rows` lists height and length."""
    for s in SIDES:
        for dy, far in rows:
            spike(a, cx + s * 11, y + dy, cx + s * (14 + far), y + dy - 2 + 2 * p.power, 2.4, s < 0, hot=True)


def blazing_bramble(p):
    """2 Sun + Nature: a bramble with a furnace for a mouth. Its hair is a tall crown of fire."""
    a = Art(68, 78)
    cx, g = 34, 78
    soil_foot(a, cx, 15, 3.6)
    fire(a, cx, g - 28 - p.up, p, act(p, 1, 0.6, 1.35, 1.15), BLAZE,
         ((-12, 4, 14, -4), (12, 4, 13, 4), (-6.5, 5, 17, -3), (7, 5, 15, 2), (0, 6.4, 23, 2)), drop=0.3)
    a.outline()
    with layer(a) as b:
        hot_spikes(b, cx, g - p.face, p, ((-24, 5), (-17, 6)))
        ry = 13 + p.up / 2
        berry(b, cx, g - 5 - ry, 14 + p.girth, ry)
    leaves(a, cx, g - 5, 4, 21, 6, 4, p.sway * 0.5, singed=SIDES)
    y = g - 24 - p.face
    grumpy_eyes(a, cx, y, p, 8)
    furnace(a, cx, y + 7, p)
    embers(a, p, ((cx - 15, g - 43), (cx + 13, g - 45), (cx - 8, g - 49)))
    return a


def wild_bramble(p):
    """Sun + 2 Nature: a bramble with two long arms that reach for everyone. Only a tuft of its fire is left."""
    a = Art(80, 70)
    cx, g = 40, 70
    soil_foot(a, cx, 15, 3.6)
    a.outline()
    sway = p.sway * 0.6
    path = act(p,
               ((9, -18), (12, -33), (10.6 + sway, -43), (15 + sway, -48), (18.5 + sway, -43.6), (15 + sway, -39.4)),
               ((8, -14), (12, -26), (17, -30), (20, -24), (15, -23)),
               ((8, -17), (15, -36), (26, -42), (33, -33), (32, -21)),
               ((8, -16), (19, -30), (29, -23), (31, -10), (25, -6)))
    curls(a, cx, g - p.up, path, [6, 5.4, 4.6, 3.6, 2.6], (0.42, 0.58, 0.74) if p.power > 0 else (-0.2, 0.44, 0.62))
    leaves(a, cx, g - 15, 6, 21, 12, 4, -p.sway)
    top = g - 28 - p.up
    with layer(a) as f:
        fire(f, cx, top, p, act(p, 1, 0.5, 1.7, 1.3), TUFT, ((-4, 3, 9, -2), (4, 3, 8, 2), (0, 4.4, 17, 1)))
    with layer(a) as b:
        ry = 12.6 + p.up / 2
        for s in SIDES:
            spike(b, cx + s * 11, g - 14 - p.face, cx + s * 18, g - 16 - p.face + 2 * p.power, 2.4, s < 0)
        berry(b, cx, g - 5 - ry, 14 + p.girth, ry)
        garland(b, cx, g - 24 - p.face, 11)
    y = g - 21 - p.face
    grumpy_eyes(a, cx, y, p)
    grin(a, cx, y + 6, p)
    leaf(a, cx + 4, g - 4, cx + 20, g - 10 - p.sway * 0.5, 4, 1)
    leaf(a, cx - 6, g - 4, cx - 21, g - 9 - p.sway * 0.5, 4, 2)
    rose(a, cx + 10, top + 2, ROSEBUD)
    small_berry(a, cx - 11, g - 7, 4.6, p)
    return a


def grand_blazing_bramble(p):
    """3 Sun + Nature: a bramble that has become a bonfire. It wears a crown of thorns and juggles two comets."""
    a = Art(84, 82)
    cx, g = 42, 82
    top = g - 30 - p.up
    fire(a, cx, top, p, act(p, 1, 0.6, 1.25, 1.1), BLAZE,
         ((-9.5, 4.4, 15, -4), (9.5, 4.4, 14, 4), (-5.4, 6, 19, -3), (6, 6, 16, 3), (0, 7.4, 27, 2)),
         drop=0.5, heat=0.2 * (p.power == 2))
    a.outline()
    coals(a, cx, g - 1, p.turn % 2)
    hx, hy = act(p, (20.6, -30 - p.up), (18, -18), (27, -40), (29, -30))
    for s in SIDES:
        x, y = cx + s * hx, g + hy
        arm = [(cx + s * 9, g - 14), (cx + s * (hx * 0.6 + 6), g + hy * 0.4 - 6), (x, y)]
        vine(a, arm, [4.6, 4, 3], [s * -0.4, s * -0.7], 1 + (s < 0), 2.6)
        if p.power == 2:
            comet(a, x + s * 6, y - 8, 5.4, (-s * 7, 11))
        elif p.power < 1:
            bob = wave(p, s, 0, 1, 1, 0)
            comet(a, x, y - 5 - bob, 4 if p.power == 0 else 3.4, (-s * 1.6, -10 - 2 * bob))
    with layer(a) as b:
        hot_spikes(b, cx, g - p.face, p, ((-26, 4), (-13, 5)))
        ry = 13 + p.up / 2
        berry(b, cx, g - 6 - ry, 14.4 + p.girth, ry)
    thorn_crown(a, cx, top)
    y = g - 25 - p.face
    grumpy_eyes(a, cx, y, p, 8)
    furnace(a, cx, y + 7, p)
    pit_stones(a, cx, g - 1)
    embers(a, p, ((cx - 15, g - 48), (cx + 14, g - 50), (cx - 9, g - 54), (cx + 7, g - 55)))
    return a


def grand_wild_bramble(p):
    """Sun + 3 Nature: a whole thicket. Its arms close to a gate of thorns above a little dancing fire."""
    a = Art(98, 80)
    cx, g = 49, 80
    soil_foot(a, cx, 19, 4)
    a.outline()
    sway = p.sway * 0.6
    gate = act(p,
               ((10, -20), (18, -34), (17, -46), (9 + sway, -54), (3.6, -49), (7, -45)),
               ((8, -20), (15, -32), (12, -41), (5, -42), (5, -37)),
               ((8, -24), (18, -48), (31, -52), (38, -40), (33, -30)),
               ((8, -20), (22, -44), (34, -40), (38, -27), (32, -21)))
    curls(a, cx, g - p.up, gate, [7, 6.4, 5.6, 4.6, 3], (0.42, 0.58, 0.74) if p.power > 0 else (-0.26, -0.44, -0.62))
    for k, t in enumerate((186, 354, 210, 330)):
        c, s = math.cos(math.radians(t)), math.sin(math.radians(t))
        far = 21 + 3 * (p.power == 2) + wave(p, k, 0, 1, 0, 0)
        leaf(a, cx + c * 8, g - 20 + s * 8, cx + c * far, g - 20 - p.up + s * far, 5, 2 if c < 0 else 1)
    low = act(p,
              ((8, -8), (17, -6), (22, -11), (20, -17 + sway), (16, -14)),
              ((8, -8), (19, -8), (22, -14), (18, -18), (15, -14)),
              ((8, -10), (24, -20), (37, -14), (41, -5), (35, -3)),
              ((8, -8), (24, -15), (37, -12), (38, -7), (32, -6)))
    curls(a, cx, g, low, [6, 5, 4.4, 3.4, 2.6], (0.56, 0.74))
    top = g - 34 - p.up
    with layer(a) as f:
        fire(f, cx, top, p, act(p, 1, 0.5, 2.2, 1.6), TUFT, ((-4, 3, 7, -2), (4, 3, 6, 2), (0, 4.4, 12, 1)))
    with layer(a) as b:
        ry = 13 + p.up / 2
        berry(b, cx, g - 7 - ry, 14 + p.girth, ry)
        garland(b, cx, g - 27 - p.face, 11)
    y = g - 24 - p.face
    grumpy_eyes(a, cx, y, p)
    grin(a, cx, y + 6, p)
    leaves(a, cx, g - 5, 4, 21, 1, 4, sway)
    rose(a, cx - 10, top + 3, ROSE)
    rose(a, cx + 11, top + 4, ROSEBUD, 1)
    small_berry(a, cx - 12, g - 8, 5, p)
    small_berry(a, cx + 12, g - 7, 4.6, p, 1)
    return a


def fire_head(a, x, y, p):
    """The merry one of the twins."""
    with layer(a) as f:
        fire(f, x, y - 6, p, act(p, 1, 0.6, 1.35, 1.1), BLAZE,
             ((-9, 4, 12, -3), (9, 4, 11, 2), (-4, 5, 13, -2), (2, 6, 22, 2)), drop=0.5)
    with layer(a) as b:
        b.ball(x, y, 11.4 + p.girth, 11 + p.up / 3, 'fox', [1, 2, 3], None, [0.14, 0.66])
    x, y = round(x), round(y - 4)
    cheeks(a, x, y + 5, 5, ('blood', 2), p.power < 0, big=True)
    eyes(a, x, y, 2, p.eyes, big=True, ink=HOT)
    furnace(a, x, y + 6, p)


def thorn_head(a, x, y, p):
    """The grumpy one of the twins."""
    sway = p.sway * 0.6
    arm = act(p,
              ((1, -7), (1, -19), (4 + sway, -28), (9 + sway, -28), (11, -22), (7, -20)),
              ((4, -8), (8, -16), (12, -17), (12, -12)),
              ((4, -8), (10, -27), (21, -28), (25, -14)),
              ((4, -8), (15, -20), (25, -10), (22, 0)))
    vine(a, [(x + dx, y + dy) for dx, dy in arm], [5.4, 5, 4.4, 3.4, 2.6], (0.3, 0.5, 0.7), 1, 2.6)
    with layer(a) as b:
        for dy in (-4, 4):
            spike(b, x + 9, y + dy, x + 13, y + dy - 1 + 2 * p.power, 2.4, False)
        berry(b, x, y, 11.4 + p.girth, 11 + p.up / 3)
        garland(b, x, y - 6, 9)
    rose(a, x - 5, y - 10, ROSE)
    x, y = round(x), round(y - 3)
    cheeks(a, x, y + 5, 5, ('pink', 0), p.power < 0, big=True)
    eyes(a, x, y, 2, p.eyes, big=True, ink=HOT)
    brows(a, x, y, 3, ('plum', 0), p, big=True)
    grin(a, x, y + 6, p, 'grump')


def twin_bramble(p):
    """2 Sun + 2 Nature: two heads on one stem, one of fire and one of thorns. They are best friends."""
    a = Art(92, 82)
    cx, g = 46, 82
    soil_foot(a, cx, 19, 4)
    a.outline()
    apart = act(p, 0, -1, 5, 3)
    lx, ly = cx - 11 - apart, g - 30 - p.up
    rx, ry = cx + 11 + apart, g - 25 - p.up * 0.6
    vine(a, [(cx - 5, g - 4), (cx + 5, g - 10), (lx + 2, ly + 6)], [7, 6, 6])
    vine(a, [(cx + 5, g - 4), (cx - 3, g - 10), (rx - 2, ry + 6)], [7, 6, 6], (-0.62,))
    fire_head(a, lx, ly, p)
    thorn_head(a, rx, ry, p)
    leaves(a, cx, g - 5, 4, 22, 9, 4.4, p.sway * 0.5, singed=(-1,))
    embers(a, p, ((lx - 8, ly - 21), (lx + 8, ly - 23)))
    return a


# --- eclipses

def rays(a, x, y, near, far, count, turn=0.0, half=2.2, tones=(('fox', 2), ('fox', 3)), short=0.72, skip=()):
    """The rays of a sun: every other one is shorter. `turn` is counted in rays."""
    for k in range(count):
        if k in skip:
            continue
        c, s = around(k, count, turn)
        reach, root = near + (far - near) * (short if k % 2 else 1), near - 2
        a.fill(a.poly([(x + c * root - s * half, y + s * root + c * half), (x + c * reach, y + s * reach),
                       (x + c * root + s * half, y + s * root - c * half)]), *tones[k % 2])


def curly_rays(a, x, y, near, far, count, turn=0.0):
    """Long rays that wave like flames."""
    for k in range(count):
        way = []
        for bend, reach in ((0, near), (0.13, (near + far) / 2), (-0.02, far)):
            c, s = around(k, count, turn + bend * count / math.tau)
            way.append((x + c * reach, y + s * reach))
        way = curve(way)
        a.fill(a.line(way, [6.4, 5.6, 3.4, 1]), 'fox', 1)
        a.fill(a.line([(px - 0.7, py - 0.7) for px, py in way], [5, 4, 1.8, 0]), 'fox', 2)


def sun_disc(a, x, y, rx, ry, shines):
    disc = a.ellipse(x, y, rx, ry)
    a.fill(disc, 'gold', 0)
    a.fill(a.ellipse(x - 0.8, y - 0.6, rx - 1, ry - 1), 'gold', 1)
    a.fill(a.ellipse(x - rx * 0.16, y - ry * 0.14, rx * 0.72, ry * 0.7), 'gold', 2)
    if shines:
        a.shift(disc, 1)


def moon_disc(a, x, y, rx, ry, rim, craters=()):
    """A dark moon with light on its right edge."""
    with layer(a) as m:
        disc = m.ellipse(x, y, rx, ry)
        m.fill(disc, 'blue', 0)
        for dx, dy, size in craters:
            m.fill(disc & m.ellipse(x + dx, y + dy, size, size * 0.85), 'blue', 1)
        for part, step in ((1, 2), (0.5, 3)):
            m.fill(disc & ~m.ellipse(x - rim * part, y - rim * part / 2, rx, ry), 'blue', step)


def sun_face(a, x, y, p, day, big=True):
    """The face of the day side. It closes its eyes while the moon strikes."""
    if p.power > 0 and not day:
        p = replace(p, eyes='blink', mouth='smile')
    x, y = round(x), round(y)
    if big:
        cheeks(a, x, y + 5, 6, ('fox', 3), p.power < 0, big=True)
        eyes(a, x, y, 2, p.eyes, big=True)
        mouth(a, x, y + 5, p.mouth, big=True)
    else:
        cheeks(a, x, y + 3, 3, ('fox', 3), False)
        eyes(a, x, y, 1, p.eyes)
        mouth(a, x, y + 3, 'smile')


def moon_face(a, x, y, p, night, big=True):
    """The face of the night side. It only wakes up to strike."""
    x, y = round(x), round(y)
    awake = night and p.power > 0
    if big:
        cheeks(a, x, y + 5, 6, ('plum', 2), night and p.power < 0, big=True)
        eyes(a, x, y, 2, ('glow' if p.power == 2 else 'open') if awake else 'sleep', big=True, ink=PALE)
        mouth(a, x, y + 5, p.mouth if awake else 'smile', big=True, ink=INK if awake else PALE)
    else:
        cheeks(a, x, y + 3, 3, ('plum', 2), False)
        eyes(a, x, y, 1, 'sleep', ink=PALE)
        mouth(a, x, y + 3, 'smile', ink={'r': ('plum', 3)})


def flares(a, x, y, near, far, p):
    """Moonlight that bursts out behind the tower."""
    glow = Art(a.w, a.h)
    if p.power == 2:
        rays(glow, x, y, near, far, 16, 0, 1.7, (('blue', 3), ('blue', 2)), 0.6)
    elif p.power == 1:
        beams(glow, x, y, near + 3, near + 6, range(0, 360, 45), 'blue', 3)
    behind(a, glow)


def night_sky(a, p, night, places):
    """Stars around the tower. They only flare when the moon strikes."""
    twinkle(a, p if night else replace(p, power=min(p.power, 0)), places)


def pillar(a, cx, y, left, right, wide=4, tall=11, head=8):
    """A post of two halves, one for every slab it stands on: wood for the sun, blue for the moon."""
    for x, top, ramp, step in ((cx - wide, cx - head, left, 3), (cx, cx, right, 2)):
        step -= ramp == 'blue'
        a.fill(a.box(x, y, wide, tall + 1), ramp, step)
        a.fill(a.box(top, y - 1, head, 3), ramp, step - 1)


def little_sun(a, x, y, size, p, day):
    """The small partner of a big moon. It grows when it strikes."""
    far = size + (act(p, 4, 2, 13, 7) if day else 3)
    with layer(a) as s:
        rays(s, x, y, size, far, 12, p.turn / 2, 1.8, short=0.7)
        sun_disc(s, x, y, size, size, day and p.power == 2)
    big = size > 9
    sun_face(a, x, y - (5 if big else 2), p, day, big)


def little_moon(a, x, y, size, burst, p, night):
    """The small partner of a big sun. To strike, it slides in front of it: a real eclipse."""
    if night:
        flares(a, x, y, size, size + burst, p)
    moon_disc(a, x, y, size, size, 3.2)
    big = size > 8.5
    moon_face(a, x - 1, y - (5 if big else 2), p, night, big)


def blazing_eclipse(p, night=False):
    """2 Sun + Moon: a proud sun with long rays. A little moon naps on its shoulder."""
    a = Art(72, 72)
    cx, g = 36, 72
    stone_foot(a, cx, 15, 3.8)
    pillar(a, cx, g - 16, 'wood', 'wood')
    a.outline()
    r = 13.6 + p.up / 2
    cy = g - 17.6 - r
    far = act(p, 21.6, 20, 16, 18) if night else act(p, 21.6, 18, 29, 24)
    with layer(a) as s:
        rays(s, cx, cy, r, far, 16, wave(p, 0, 0, 0.12, 0, -0.12), 2.4, short=wave(p, 0, 0.55, 0.7, 0.85, 0.7))
        sun_disc(s, cx, cy, r + p.girth, r, p.power == 2 and not night)
    sun_face(a, cx - 3, cy - 5, p, not night)
    rest = 7.4, 10, 9 - p.sway * 0.5
    day = act(p, rest, rest, (6.6, 13, 13), (7, 12, 11))
    size, dx, dy = act(p, rest, (7, 10, 9), (11, 2, 2), (9, 6, 4)) if night else day
    little_moon(a, cx + dx, cy + dy, size, 13, p, night)
    night_sky(a, p, night, ((cx + 20, g - 48), (cx - 21, g - 16), (cx + 21, g - 13)))
    return a


def silver_eclipse(p, night=False):
    """Sun + 2 Moon: a big sleepy moon under an arch of stars. A small sun keeps it company."""
    a = Art(76, 74)
    cx, g = 38, 74
    stone_foot(a, cx, 15, 3.8)
    pillar(a, cx, g - 16, 'blue', 'blue')
    a.outline()
    r = 15 + p.up / 2
    cy = g - 17.6 - r
    far = r + 4.6 + 4 * max(0, p.power) * night
    for k in (-1, 0, 1):
        t = math.radians(k * 38 + 8 + wave(p, 0, -4, 0, 4, 0))
        x, y = cx + 1 + math.sin(t) * far, cy - math.cos(t) * far
        golden_star(a, round(x), round(y), 1 + wave(p, k, 0, 0, 1, 0))
    moon_disc(a, cx + 1, cy, r + p.girth, r, 6, ((-6, -9, 2.6), (3, -11, 1.6), (-10, 2, 1.6), (4, 10, 2)))
    if night:
        flares(a, cx + 1, cy, r, r + 11, p)
    moon_face(a, cx - 1, cy - 4, p, night)
    rest = 6.4, -12, 10
    day = act(p, rest, (6, -12, 9), (10, -5, 3), (8, -8, 5))
    size, dx, dy = act(p, rest, rest, (5.6, -15, 14), (6, -14, 12)) if night else day
    little_sun(a, cx + dx, cy + dy, size, p, not night)
    night_sky(a, p, night, ((cx + 20, g - 50), (cx - 20, g - 44), (cx - 14, g - 54)))
    return a


def crown(a, x, y, wide, tall):
    """A golden crown with three points and a gem."""
    with layer(a) as c:
        gold = c.poly([(x - wide, y), (x - wide - 1, y - tall * 0.8), (x - wide * 0.5, y - tall * 0.4), (x, y - tall),
                       (x + wide * 0.5, y - tall * 0.4), (x + wide + 1, y - tall * 0.8), (x + wide, y)])
        c.fill(gold, 'gold', 1)
        c.fill(gold & (c.x < x - wide * 0.3), 'gold', 2)
        c.fill(gold & (c.y > y - 1.5), 'gold', 0)
        c.dots([(x - 1, y - 3), (x, y - 3), (x - 1, y - 4), (x, y - 4)], 'blood', 2)


def grand_blazing_eclipse(p, night=False):
    """3 Sun + Moon: the crowned king of the day, with rays like flames. Its little moon peeks out in front."""
    a = Art(88, 86)
    cx, g = 44, 86
    stone_foot(a, cx, 18, 4.4)
    pillar(a, cx, g - 17, 'wood', 'wood', 5, 11, 10)
    a.outline()
    r = 15 + p.up / 2
    cy = g - 18 - r
    strikes = p.power == 2 and not night
    far = act(p, 24, 23, 20, 21) if night else act(p, 24, 21, 34, 28)
    with layer(a) as s:
        curly_rays(s, cx, cy, r - 1, far, 10, p.turn / 4)
        rays(s, cx, cy, r, r + 4, 20, 0.5 + p.turn / 2, 2.4, (('fox', 3), ('gold', 0)), 1)
        sun_disc(s, cx, cy, r + p.girth, r, strikes)
    sun_face(a, cx - 2, cy - 5, p, not night)
    crown(a, cx, round(cy - r) + 2 - 3 * strikes, 7, 9)
    rest = 8, 12, 10 - p.sway * 0.5
    day = act(p, rest, rest, (7, 16, 15), (7.4, 14, 13))
    size, dx, dy = act(p, rest, (8, 12, 10), (12, 2, 3), (10, 6, 5)) if night else day
    little_moon(a, cx + dx, cy + dy, size, 15, p, night)
    night_sky(a, p, night, ((cx + 23, g - 54), (cx - 23, g - 15), (cx + 23, g - 14)))
    return a


@dataclass(frozen=True)
class Ring:
    """A tilted silver ring around a moon."""
    x: float
    y: float
    rx: float
    ry: float
    tilt: float

    def draw(self, a, front):
        """Only half of it: the front, or the part behind the moon."""
        c, s = math.cos(self.tilt), math.sin(self.tilt)
        u, v = (a.x - self.x) * c + (a.y - self.y) * s, (a.y - self.y) * c - (a.x - self.x) * s

        def within(less_x, less_y):
            return (u / (self.rx - less_x)) ** 2 + (v / (self.ry - less_y)) ** 2 < 1

        with layer(a) as r:
            band = within(0, 0) & ~within(5, 2.4) & ((v > 0) if front else (v <= 0))
            r.fill(band, 'blue', 2)
            r.fill(band & within(2, 1), 'blue', 3)

    def spot(self, degrees):
        """A place on the ring."""
        c, s = math.cos(self.tilt), math.sin(self.tilt)
        u, v = math.cos(math.radians(degrees)) * (self.rx - 2.5), math.sin(math.radians(degrees)) * (self.ry - 1)
        return self.x + u * c - v * s, self.y + u * s + v * c


def grand_silver_eclipse(p, night=False):
    """Sun + 3 Moon: a giant moon with a silver ring, and a crescent for a crown. A small sun rides on the ring."""
    a = Art(92, 86)
    cx, g = 46, 86
    stone_foot(a, cx, 18, 4.4)
    pillar(a, cx, g - 17, 'blue', 'blue', 5, 11, 10)
    a.outline()
    r = 16 + p.up / 2
    cy = g - 18.4 - r
    ring = Ring(cx, cy + 3, 25 + 3 * max(0, p.power) * night, 7.6, -0.22 + p.sway * 0.03)
    ring.draw(a, front=False)
    with layer(a) as c:
        top = cy - r - 3 - 2 * (p.power == 2)
        c.fill(c.ellipse(cx, top, 6.4, 5.6) & ~c.ellipse(cx, top - 3.4, 5.4, 5), 'gold', 1)
        star(c, cx, round(top) - 3, 2, 'gold', 2)
    moon_disc(a, cx, cy, r + p.girth, r, 6, ((-7, -9, 2.6), (3, -11, 1.8), (-11, 1, 1.6)))
    if night:
        flares(a, cx, cy, r, r + 13, p)
    moon_face(a, cx - 1, cy - 6, p, night)
    ring.draw(a, front=True)
    drift = wave(p, 0, 0, 1, 2, 1)  # sun and planet wander along the ring and back
    rest = 6.4, 140 - 4 * drift
    size, at = act(p, rest, rest, (5.4, 165), (6, 155)) if night else act(p, rest, (6, 140), (11, 105), (9, 118))
    x, y = ring.spot(at)
    little_sun(a, x, y - size * 0.5 * (p.power > 0 and not night), size, p, not night)
    with layer(a) as s:
        s.ball(*ring.spot(28 - 6 * drift), 3, 3, 'plum', [2, 3, 4], None, [0.2, 0.7])
    night_sky(a, p, night, ((cx + 20, g - 54), (cx - 21, g - 50), (cx + 23, g - 20)))
    return a


def day_and_night_ring(a, cx, cy, r, spread):
    """A ring that is a sun on its left side and a night sky on its right side."""
    with layer(a) as h:
        rays(h, cx, cy, r, r + 3.4 + spread, 16, 0, 2.4, short=0.8, skip=range(9))
        for k in range(1, 8):
            c, s = around(k, 16)
            h.fill(h.ellipse(cx + c * (r + 1.4), cy + s * (r + 1.4), 1.5, 1.5), 'blue', 3)
        for size, light in ((r, 0), (r - 1, 1)):
            band = h.ellipse(cx, cy, size, size)
            h.fill(band & (h.x < cx), 'gold', light)
            h.fill(band & (h.x > cx), 'blue', 1 + light)
        h.ramp[h.ellipse(cx, cy, r - 3, r - 3)] = -1


def twin_eclipse(p, night=False):
    """2 Sun + 2 Moon: sun and moon cheek to cheek in one ring, half day and half night. Neither is the boss."""
    a = Art(92, 86)
    cx, g = 46, 86
    stone_foot(a, cx, 18, 4.4)
    pillar(a, cx, g - 13, 'wood', 'blue', 5, 7, 10)
    a.outline()
    r = 12 + p.up / 3
    cy = g - 36 - p.up / 2
    apart = 11.4 + act(p, 0, -1, 3, 2)
    big = 21.5 + max(0, p.power)
    day_and_night_ring(a, cx, cy, big, 0 if night else 2 * max(0, p.power))
    with layer(a) as s:
        far = 15 if night else act(p, 15.4, 14, 26, 20)
        rays(s, cx - apart, cy, r, far, 14, p.turn / 2, short=0.6)
        sun_disc(s, cx - apart, cy, r + p.girth, r, p.power == 2 and not night)
    moon_disc(a, cx + apart, cy, r + p.girth, r, 4, ((-3, -8, 1.8), (3, 8, 1.6)))
    if night:
        flares(a, cx + apart, cy, r, r + 12, p)
    golden_star(a, cx, round(cy - big) + 1, 1 + wave(p, 0, 0, 1, 1, 0))
    sun_face(a, cx - apart, cy - 4, p, not night)
    moon_face(a, cx + apart - 1, cy - 4, p, night)
    return a


# --- nightblooms

def petals(a, x, y, reach, size, sway):
    """A ring of round, night blue petals. The ones at the top left catch the light."""
    for k in range(8):
        t = (k + 0.5 + sway * 0.06) * math.tau / 8
        c, s = math.cos(t), math.sin(t)
        tones = [1, 2, 3] if c * 0.6 + s * 0.8 < 0.1 else [0, 1, 2]
        a.ball(x + c * reach, y + s * reach * 0.94, size, size - 0.2, 'blue', tones, None, [0.2, 0.7])


def blades(a, x, y, near, far, half, count, turn, ramp='stone'):
    """A ring of pointed petals with a sharp fold in the middle: silver blades, or blue ones behind them."""
    light, middle, dark, edge = (4, 3, 2, 1) if ramp == 'stone' else (2, 1, 1, 0)
    for c, s in sorted((around(k, count, turn) for k in range(count)), key=lambda way: -way[0]):
        root, belly, tip = [(x + c * q, y + s * q) for q in (near, near + (far - near) * 0.4, far)]
        with layer(a, ramp=ramp, step=edge) as blade:
            for side in SIDES:
                flank = belly[0] + s * half * side, belly[1] - c * half * side
                facing = (c * 0.8 - s * 0.6) * side - (c * 0.6 + s * 0.8) * 0.7
                tone = light if facing > 0.1 else middle if facing > -0.9 else dark
                blade.fill(blade.poly([root, flank, tip]), ramp, tone)


def silver_flower(a, x, y, near, far, halves, count, sway):
    """Two rings of blades. The blue ones look out between the silver ones."""
    with layer(a) as f:
        blades(f, x, y, near + 1, far[0], halves[0], count, 0.5 + sway * 0.1, 'blue')
        blades(f, x, y, near, far[1], halves[1], count, sway * 0.1)


def flower_face(a, x, y, r, p, small=False):
    """The golden middle of a night flower, and its dreams."""
    with layer(a, ramp='gold') as f:
        f.fill(f.ellipse(x, y, r, r * 0.94), 'gold', 1)
        f.fill(f.ellipse(x - 0.6, y - 0.5, r - 1, r * 0.94 - 1), 'gold', 3 if p.power == 2 else 2)
    x, y = round(x), round(y) - 3
    cheeks(a, x, y + 4, 3 if small else 5, ('pink', 1), p.power < 0)
    eyes(a, x, y, 1 if small else 2, p.eyes, big=True)
    mouth(a, x, y + 5, p.mouth)


def ruff(a, x, y, near, far, half, count, p):
    """Pointed green leaves around a flower."""
    for k in range(count):
        c, s = around(k, count)
        q = far + wave(p, k, 0, 1, 0, 0) + 2 * (p.power == 2)
        tone = 2 if c * 0.6 + s * 0.8 < 0 else 1
        leaf(a, x + c * near, y + s * near, x + c * q - s * 2, y + s * q + c * 2, half, tone)


def pollen_burst(a, x, y, p, reach):
    """Two rings of pollen that fly apart when the flower opens."""
    if p.power < 1:
        return
    cloud = Art(a.w, a.h)
    reach += 3 * (p.power == 1)
    for k in range(16):
        t = k * math.tau / 16 + 0.1
        far, size = (reach, act(p, 0, 0, 2, 1.4)) if k % 2 else (reach + 5, act(p, 0, 0, 1.4, 0.6))
        puff = cloud.ellipse(round(x + math.cos(t) * far), round(y + math.sin(t) * far * 0.9), size, size)
        cloud.fill(puff, *(('gold', 2), ('plum', 4), ('blue', 3))[k % 3])
    behind(a, cloud)


def flying_blades(a, x, y, p, reach):
    """Silver blades that leave the flower in all directions."""
    if p.power < 1:
        return
    cut = Art(a.w, a.h)
    near, far = act(p, 0, 0, (reach, reach + 5), (reach + 4, reach + 7))
    for k in range(8):
        c, s = around(k, 8, 0.5)
        cut.fill(cut.line([(x + c * near, y + s * near), (x + c * far, y + s * far)], [2.4, 0.4]), 'stone', 4)
    cut.outline()
    behind(a, cut)


def bud(a, x, y, awake):
    """A closed flower that hangs down from its stem."""
    with layer(a) as b:
        tip = [(x - 3.6, y + 0.5), (x - 0.5, y + 7.6), (x + 0.5, y + 7.6), (x + 3.6, y + 0.5)]
        whole = b.ellipse(x, y, 3.6, 3.6) | b.poly(tip)
        b.ball(x, y + 1, 3.6, 6.6, 'blue', [1, 2, 3], whole, [0.3, 0.62])
        b.fill(b.ellipse(x, y - 3, 3, 1.6), 'leaf', 3)
        b.dots([(x - 2.6, y - 1.6), (x + 2.6, y - 1.6)], 'leaf', 2)
        if awake:
            b.fill(whole & b.ellipse(x, y + 3, 2.2, 3.6), 'gold', 2)


def snapper(a, x, y, s, p):
    """A bud that thinks it is a watchdog. It looks to the side `s`, sleeps with its teeth out, and snaps to strike."""
    x, y = round(x), round(y)
    gape = act(p, 0, 0, 6, 2.4)

    def column(d):
        return x + s * d - (s < 0)

    with layer(a) as c:
        for dy in (-6, 0, 6):
            tip = x - s * (10 - abs(dy) * 0.3), y + dy
            c.fill(c.poly([(x, y + dy * 0.4 - 2.4), tip, (x, y + dy * 0.4 + 2.4)]), 'leaf', 3 if s < 0 else 2)
    with layer(a) as h:
        head = h.ball(x, y, 7, 6.2, 'blue', [1, 2, 3], None, [0.24, 0.66])
        h.fill(head & (h.y > y + 2), 'blue', 1)
        if gape:
            throat = h.poly([(x - s * 3, y + 1), (x + s * 8, y + 1 - gape), (x + s * 8, y + 1 + gape)])
            h.fill(head & throat, 'blood', 1)
        else:
            h.fill(head & h.box(x - 1 if s > 0 else x - 7, y + 1, 8, 1), 'line', 0)
        for d in (1, 4):
            edge = gape * (d + 3) / 11
            teeth = [(column(d), y + 1 - edge), (column(d), y + 1 + edge)] if gape else [(column(d), y + 2)]
            h.dots(teeth, 'bone', 2)
    at = column(2)
    a.dots([(at, y - 4), (at, y - 3)] if gape else [(at - 1, y - 3), (at, y - 2), (at + 1, y - 3)], 'line', 0)


def rose_crown(a, x, y):
    rose(a, x - 8, y + 3, ROSEBUD)
    rose(a, x + 8, y + 3, ROSEBUD, 1)
    rose(a, x, y, ROSE)


def crescent_moon(a, x, y, r, thick, lift):
    """A crescent that lies on its back, with both horns up."""
    with layer(a) as c:
        moon = c.ellipse(x, y, r, r) & ~c.ellipse(x, y - lift, r - thick, r - thick)
        c.fill(moon, 'gold', 1)
        c.fill(moon & c.ellipse(x - r * 0.6, y - r * 0.4, r * 1.1, r * 1.1), 'gold', 2)
        c.fill(moon & ~c.ellipse(x - 0.8, y - 1.4, r, r), 'gold', 0)


def wild_nightbloom(p):
    """2 Nature + Moon: a night flower that has run wild, with a ruff of leaves, thorns and two hanging buds."""
    p = asleep(p)
    a = Art(76, 72)
    cx, g = 38, 72
    soil_foot(a, cx, 15, 3.6)
    a.outline()
    cy = g - 34 - p.up
    ruff(a, cx, cy, 4, 19.6, 4.2, 9, p)
    arm = act(p,
              ((2, -6), (10, -14), (16, -19), (18 + p.sway * 0.5, -15)),
              ((2, -6), (10, -14), (16, -18), (18, -14)),
              ((2, -6), (14, -22), (26, -28), (31, -19)),
              ((2, -6), (16, -18), (27, -21), (31, -14)))
    for s in SIDES:
        vine(a, [(cx + s * x, g + y) for x, y in arm], [4, 3.4, 2.8], [s * 0.36], 1 + (s < 0), 2.4)
        bud(a, cx + s * arm[-1][0], g + arm[-1][1] + 3, p.power > 0)
    vine(a, [(cx, g - 4), (cx - 2, g - 10), (cx + 1.6, g - 16), (cx, cy + 9)], [6, 5, 5])
    with layer(a) as f:
        petals(f, cx, cy, *act(p, (10.6, 5.4), (8, 4.8), (13.4, 6.4), (12, 5.8)), p.sway)
    flower_face(a, cx, cy, 9, p)
    leaves(a, cx, g - 3, 1, 13, 3, 3, p.sway * 0.5)
    rose(a, cx + 1, g - 5, ROSEBUD)
    pollen_burst(a, cx, cy, p, 26)
    return a


def silver_nightbloom(p):
    """Nature + 2 Moon: a flower of silver blades with blue ones behind them. Stars gather around it."""
    p = asleep(p)
    a = Art(76, 74)
    cx, g = 38, 74
    soil_foot(a, cx, 14, 3.4)
    cy = g - 33 - p.up
    for dx, widths, tone in ((0, [4, 4, 5], 2), (-1, [1, 1], 3)):
        a.fill(a.line([(cx + dx, cy + 9), (cx + dx - 1.4, g - 13), (cx + dx, g - 5)], widths), 'leaf', tone)
    a.outline()
    leaves(a, cx, g - 5, 1, 16, 9, 3.6, p.sway * 0.5, bend=2)
    far = act(p, 20, 16, 25, 22)
    silver_flower(a, cx, cy, 4, (far - 1, far), (5, 5.4), 8, p.sway)
    flower_face(a, cx, cy, 8.4, p)
    flying_blades(a, cx, cy, p, 28)
    twinkle(a, p, ((cx + 18, g - 50), (cx - 18, g - 18), (cx + 19, g - 20), (cx - 19, g - 49)))
    return a


def grand_wild_nightbloom(p):
    """3 Nature + Moon: a queen with a crown of roses on a nest of thorns. Two buds with teeth guard her."""
    p = asleep(p)
    a = Art(92, 82)
    cx, g = 46, 82
    soil_foot(a, cx, 19, 4)
    a.outline()
    cy = g - 37 - p.up
    vine(a, [(cx - 3, g - 4), (cx + 3, g - 12), (cx - 3, g - 20), (cx, cy + 9)], [7, 6, 6], (0.3, -0.5))
    ruff(a, cx, cy, 4, 22.4, 4.6, 10, p)
    reach, size = act(p, (11.4, 5.8), (8.4, 5.2), (14, 7), (12.6, 6.2))
    with layer(a) as f:
        petals(f, cx, cy, reach, size, p.sway)
    flower_face(a, cx, cy, 10, p)
    rose_crown(a, cx + p.sway * 0.6, cy - reach - 4)
    arm = act(p, ((3, -7), (11, -13), (17, -22 - p.up)), ((3, -7), (10, -13), (15, -15)),
              ((3, -7), (19, -20), (32, -26)), ((3, -7), (20, -14), (31, -16)))
    for s in SIDES:
        vine(a, [(cx + s * x, g + y) for x, y in arm], [5, 4.4, 4], [s * 0.4], 1 + (s < 0), 2.6)
        snapper(a, cx + s * (arm[-1][0] + 1), g + arm[-1][1], s, p)
    for s in SIDES:
        nest = [(cx - s * 14, g - 4), (cx, g - 9), (cx + s * 12, g - 9), (cx + s * 19, g - 4)]
        vine(a, nest, [4.4, 4.4, 4.4, 3.4], [s * 0.3, s * 0.62, s * 0.8], 1 + (s < 0), 2.8)
    pollen_burst(a, cx, cy, p, 28)
    return a


def grand_silver_nightbloom(p):
    """Nature + 3 Moon: a flower of silver blades that sleeps in the lap of a crescent, with stars on its horns."""
    p = asleep(p)
    a = Art(92, 84)
    cx, g = 46, 84
    soil_foot(a, cx, 18, 4)
    a.outline()
    leaves(a, cx, g - 5, 1, 20, 9, 4.4, p.sway * 0.5, bend=2)
    lift = p.up * 0.4
    crescent_moon(a, cx, g - 34 - lift, 23.6, 5, 8)
    cy = g - 40 - p.up
    far = act(p, 19, 15, 27, 22)
    silver_flower(a, cx, cy, 4, (far + 0.6, far), (4.6, 4.8), 10, p.sway)
    flower_face(a, cx, cy, 9, p)
    for s in SIDES:
        golden_star(a, cx + s * 21, g - 53 - round(lift) - 3 * max(0, p.power), 1 + wave(p, s, 0, 0, 1, 0))
    flying_blades(a, cx, cy, p, 31)
    pollen_burst(a, cx, cy, p, 32)
    return a


def twin_nightbloom(p):
    """2 Nature + 2 Moon: two flowers on one stem, a wild one and a silver one. They share a pillow of leaves."""
    p = asleep(p)
    a = Art(92, 84)
    cx, g = 46, 84
    soil_foot(a, cx, 18, 4)
    a.outline()
    apart = act(p, 0, -2, 4, 2)
    lx, ly = cx - 9 - apart, g - 30 - p.up
    rx, ry = cx + 9.6 + apart, g - 43 - p.up
    vine(a, [(cx + 3, g - 4), (cx - 4, g - 11), (cx - 4, g - 16), (lx, ly + 6)], [6, 5, 4.4], (0.3,))
    vine(a, [(cx - 3, g - 4), (cx + 4, g - 12), (cx + 6, g - 20), (rx, ry + 6)], [6, 5, 4.4], (-0.3, -0.6))
    far = act(p, 15.4, 12, 20, 17)
    silver_flower(a, rx, ry, 3, (far - 1, far), (4, 4.6), 8, p.sway)
    flower_face(a, rx, ry, 7.4, p, small=True)
    ruff(a, lx, ly, 3, 15.4, 3.4, 8, p)
    with layer(a) as f:
        petals(f, lx, ly, *act(p, (8, 4.2), (6.4, 3.8), (10, 5.2), (9, 4.8)), p.sway)
    flower_face(a, lx, ly, 7.4, p, small=True)
    leaves(a, cx, g - 4, 2, 21, 8, 4.4, p.sway * 0.5)
    pollen_burst(a, lx, ly, p, 20)
    flying_blades(a, rx, ry, p, 22)
    return a


BRAMBLES = {
    'blazing-bramble': blazing_bramble, 'wild-bramble': wild_bramble,
    'grand-blazing-bramble': grand_blazing_bramble, 'grand-wild-bramble': grand_wild_bramble,
    'twin-bramble': twin_bramble,
}
ECLIPSES = {
    'blazing-eclipse': blazing_eclipse, 'silver-eclipse': silver_eclipse,
    'grand-blazing-eclipse': grand_blazing_eclipse, 'grand-silver-eclipse': grand_silver_eclipse,
    'twin-eclipse': twin_eclipse,
}
NIGHTBLOOMS = {
    'wild-nightbloom': wild_nightbloom, 'silver-nightbloom': silver_nightbloom,
    'grand-wild-nightbloom': grand_wild_nightbloom, 'grand-silver-nightbloom': grand_silver_nightbloom,
    'twin-nightbloom': twin_nightbloom,
}
TOWERS = BRAMBLES | ECLIPSES | NIGHTBLOOMS

# Where their attacks start, counted from the pixel they stand on.
HEARTS = {
    'blazing-bramble': (0, -15), 'wild-bramble': (0, -15),
    'grand-blazing-bramble': (0, -16), 'grand-wild-bramble': (0, -18), 'twin-bramble': (-12, -22),
    'blazing-eclipse': (-1, -30), 'silver-eclipse': (0, -31),
    'grand-blazing-eclipse': (0, -32), 'grand-silver-eclipse': (0, -34), 'twin-eclipse': (0, -30),
    'wild-nightbloom': (0, -32), 'silver-nightbloom': (0, -31),
    'grand-wild-nightbloom': (0, -35), 'grand-silver-nightbloom': (0, -38), 'twin-nightbloom': (0, -35),
}


def sprites():
    return standing(TOWERS, ECLIPSES)
