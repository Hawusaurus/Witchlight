"""The small towers: one for every element, and one for every merge of two.

`towers_pure.py` and `towers_mixed.py` have the merges of three and four, and use the tools in here.

Every tower is a function that draws one frame in a given `Pose`. The poses are shared, so all towers
breathe and strike in the same rhythm. Heights count upwards from `g`, the lower edge of the picture.
"""
import math
from dataclasses import dataclass, replace

from pix import Art, Sprite


@dataclass(frozen=True)
class Pose:
    """How a tower holds itself in one frame."""
    turn: int = 0         # frame of the idle loop, for flames, rays and stars
    up: int = 0           # pixels the body stretches up, below 0 it squashes
    sway: int = 0         # pixels that tips of hats and leaves lean to the right
    power: int = 0        # -1 gathers strength, 2 strikes, 1 follows through
    eyes: str = 'open'
    mouth: str = 'smile'

    @property
    def girth(self):
        """A squashed body gets wider, a stretched one gets thinner."""
        return round(-self.up / 3)

    @property
    def face(self):
        """How far the face moves up with the body."""
        return round(self.up * 0.6)


IDLE = (
    Pose(0),
    Pose(1, up=1, sway=1),
    Pose(2, up=1),
    Pose(3, sway=-1, eyes='blink'),
)
ATTACK = (
    Pose(0, up=-3, sway=-1, power=-1, eyes='squeeze', mouth='puff'),
    Pose(1, up=4, sway=2, power=2, eyes='wide', mouth='shout'),
    Pose(2, up=2, sway=-1, power=1, mouth='gasp'),
    Pose(3, up=-1),
)

# Faces as text: `/` starts a new row, a dot is empty. Right eyes are mirrored, unless they have a glint (o).
SMALL_EYES = {
    'open': '.../.#./.#.',
    'blink': '.../.../###',
    'sleep': '.../#.#/.#.',
    'squeeze': '##./..#/##.',
}
BIG_EYES = {
    'open': '..../.o#./.##./.##.',
    'blink': '..../..../####',
    'sleep': '..../#..#/.##.',
    'squeeze': '##../..#./...#/..#./##..',
    'wide': '.##./oo##/oo##/####/.##.',
    'glow': '.##./#ok#/#kk#/#kk#/.##.',
}
SMALL_MOUTHS = {
    'smile': 'rr',
    'puff': '##',
    'shout': '.####./#mmmm#/#mttm#/.####.',
    'gasp': '##/##',
}
BIG_MOUTHS = {
    'smile': '#..#/.##.',
    'grump': '####/o..o',
    'grin': '#....#/.####./..o...',
    'puff': '.##.',
    'shout': '.######./#mmmmmm#/#mmmmmm#/#mttttm#/.#tttt#./..####..',
    'gasp': '.##./#mm#/#mm#/.##.',
}
INK = {'#': ('line', 0), 'k': ('line', 0), 'o': ('bone', 2), 'r': ('fox', 1), 'm': ('blood', 0), 't': ('pink', 0)}


# --- faces

def write(a, x, y, text, ink, mirror=False):
    """Draws a shape from the texts above, with its top left corner at x, y."""
    rows = text.split('/')
    a.rows(x, y, '\n'.join(r[::-1] for r in rows) if mirror else '\n'.join(rows), ink)


def eyes(a, cx, y, gap, kind, big=False, ink=INK):
    """Two eyes, each `gap` pixels away from the middle."""
    text = (BIG_EYES if big else SMALL_EYES)[kind]
    write(a, cx - gap - (4 if big else 3), y, text, ink)
    write(a, cx + gap, y, text, ink, mirror='o' not in text)


def mouth(a, cx, y, kind, big=False, ink=INK):
    text = (BIG_MOUTHS if big else SMALL_MOUTHS)[kind]
    write(a, cx - len(text.split('/')[0]) // 2, y, text, ink)


def cheeks(a, cx, y, gap, colour, puffed, big=False):
    """Rosy cheeks. They swell when the tower holds its breath."""
    w = 3 if big else 2
    for x in (cx - gap - w, cx + gap):
        a.fill(a.box(x, y, w, 1), *colour)
        if puffed:
            a.fill(a.box(x - 1, y - 1, w + 2, 3, 1), *colour)


def brows(a, cx, y, gap, colour, p, big=False):
    """Two slanted, grumpy brows. Wide eyes push them up."""
    y -= 2 if p.eyes == 'wide' else 1
    text = 'bb../..bb' if big else 'b../.b.'
    for x, mirror in ((cx - gap - (4 if big else 3), False), (cx + gap, True)):
        write(a, x, y, text, {'b': colour}, mirror)


# --- parts that several towers share

def stone_foot(a, cx, rx=8, ry=3.5):
    a.ball(cx, a.h - ry - 0.6, rx, ry, 'stone', [1, 2, 3], None, [0.45, 0.8])


def soil_foot(a, cx, rx=8.5, ry=2.8):
    a.ball(cx, a.h - ry - 0.8, rx, ry, 'wood', [0, 1, 2], None, [0.4, 0.75])


def post(a, x, y, w, h, ramp, step):
    """An upright post with light from the left."""
    edge = max(1, w // 4)
    a.fill(a.box(x, y, w, h), ramp, step)
    a.fill(a.box(x, y, edge, h), ramp, step + 1)
    a.fill(a.box(x + w - edge, y, edge, h), ramp, step - 1)


def witch_hat(a, cx, y, points, sway):
    """A witch hat with its brim at `y`. The points go around it, seen from the middle of the brim."""
    top = min(py for _, py in points)
    hat = a.poly([(cx + px + sway * (max(0, -py) / -top) ** 2, y + py) for px, py in points])
    band = points[1][1]
    a.fill(hat, 'plum', 1)
    a.fill(hat & (a.x < cx - (a.y - y - top * 0.55) * 0.38), 'plum', 2)
    a.fill(hat & (a.y > y + 0.6), 'plum', 0)
    a.fill(hat & (a.y > y + band) & (a.y < y + band + (1.6 if top > -12 else 2.4)), 'gold', 0)


def thorns(a, cx, reach, rows, tip):
    """Pale thorns on both sides: `rows` lists height and length, `tip` moves their points down."""
    for s in (-1, 1):
        for y, length in rows:
            a.fill(a.poly([(cx + s * reach, y - 2.2), (cx + s * (reach + 3 + length), y - 1.8 + tip), (cx + s * reach, y + 2.4)]), 'bone', 2 if s < 0 else 1)


def flame(a, x, y, w, h, lean):
    """A flame in three tones, from the outside to the core."""
    for size, ramp, step in ((1, 'fox', 1), (0.76, 'fox', 2), (0.48, 'gold', 1)):
        ww, hh = w * size, h * size
        a.fill(a.ellipse(x, y - ww * 0.4, ww, ww) | a.poly([(x - ww, y - ww * 0.5), (x + lean * size, y - hh), (x + ww, y - ww * 0.5)]), ramp, step)


def sun_ray(a, cx, cy, k, angle, far, p):
    """Ray number `k` of a sun. Every other ray is longer, and in the idle loop they trade places."""
    trade = (0, 0.5, 1, 0.5)[p.turn]
    far += 2.5 * (trade if k % 2 else 1 - trade)
    t = math.radians(angle)
    a.fill(a.poly([(cx + math.cos(t + d) * q, cy + math.sin(t + d) * q) for d, q in ((-0.2, 10), (0, far), (0.2, 10))]), 'fox', 2 if k % 2 else 3)


def behind(a, other):
    """Puts another picture of the same size behind everything that is already there."""
    other.stamp(a, 0, 0)
    a.stamp(other, 0, 0)


def star(a, x, y, size, ramp='blue', step=3):
    """A twinkling star: nothing, a dot, a cross, or a big cross."""
    reach = {0: (), 1: (0,), 2: (-1, 0, 1), 3: (-2, -1, 0, 1, 2)}[size]
    a.dots([(x + d, y) for d in reach] + [(x, y + d) for d in reach], ramp, step)


def twinkle(a, p, places):
    """Stars behind the tower that light up one after the other. All of them flare when it strikes."""
    sky = Art(a.w, a.h)
    for k, (x, y) in enumerate(places):
        size = {-1: 0, 1: 2, 2: 3}.get(p.power, (2, 1, 0, 1)[(p.turn + k) % 4])
        star(sky, x, y, size)
    behind(a, sky)


def beams(a, cx, cy, near, far, angles, ramp, step):
    """Short strokes of light that point away from the middle."""
    for t in angles:
        c, s = math.cos(math.radians(t)), math.sin(math.radians(t))
        a.fill(a.line([(cx + c * near, cy + s * near), (cx + c * far, cy + s * far)], [1, 1]), ramp, step)


def pollen(a, cx, cy, p):
    """A ring of pollen puffs that flies apart when the tower strikes."""
    reach, size = {2: (23, 2), 1: (25, 1.2)}[p.power]
    cloud = Art(a.w, a.h)
    for k in range(9):
        t = math.radians(k * 40 - 90)
        x, y = round(cx + math.cos(t) * reach), round(cy + math.sin(t) * reach * 0.94)
        cloud.fill(cloud.ellipse(x, y, size, size), *(('gold', 2), ('plum', 4), ('blue', 3))[k % 3])
    behind(a, cloud)


def crumbs(a, cx, y, reach):
    """Soil that jumps up on both sides."""
    for s in (-1, 1):
        for dx, dy in ((0, -2), (2, -5), (4, -1)):
            a.fill(a.box(cx + s * (reach + dx) - 1, y + dy, 2, 2), 'wood', 1 + (dx == 2))


def asleep(p):
    """The moon towers sleep until they strike."""
    return replace(p, eyes='sleep') if p.eyes in ('open', 'blink') and p.power < 1 else p


# --- one element

def lantern(p):
    """Sun: a fat glass lamp under a little witch hat roof. The hat jumps when the light bursts out."""
    a = Art(34, 46)
    cx, g = 17, 46
    stone_foot(a, cx)
    post(a, cx - 2, g - 14, 4, 10, 'wood', 2)
    a.fill(a.box(cx - 5, g - 13, 10, 2), 'wood', 1)
    a.fill(a.box(cx - 5, g - 13, 10, 1), 'wood', 3)
    w, top = 7 + p.girth, g - 25 - p.up
    glass = a.box(cx - w, top, 2 * w, 12 + p.up, 4)
    a.fill(glass, 'gold', 1)
    a.fill(glass & a.ellipse(cx - 1, top + 6, 5 + p.power, 4.6 + p.power), 'gold', 2)
    a.fill(glass & ((a.y > g - 15) | (a.x > cx + w - 2)), 'gold', 0)
    if p.power == 2:
        a.shift(glass, 1)
    y = g - 21 - p.face
    cheeks(a, cx, y + 3, 3, ('fox', 3), p.power < 0)
    if p.power == 2:
        eyes(a, cx, y, 1, 'open', big=True)
        mouth(a, cx, y + 5, p.mouth)
    else:
        eyes(a, cx, y, 1, p.eyes)
        mouth(a, cx, y + 3, p.mouth)
    jump = 3 if p.power == 2 else p.power == 1
    witch_hat(a, cx, top + 1 - jump, [(-9.5, 0), (-6, -3.4), (-3, -8.4), (2.5, -10.8), (1.6, -7.6), (5, -3.4), (9.5, 0), (7, 1.4), (-7, 1.4)], p.sway)
    a.outline()
    if p.power == 2:
        beams(a, cx, g - 20, 10.5, 14, (-28, 0, 28, 152, 180, 208), 'gold', 2)
    return a


def thorn(p):
    """Nature: a chubby rose bulb with a grumpy little face. It stomps to drive its vines through the ground."""
    a = Art(38, 44)
    cx, g = 19, 44
    soil_foot(a, cx)
    lift = {-1: -3, 2: 2, 1: 2}.get(p.power, 0)
    longer = p.power == 2
    thorns(a, cx, 5, ((g - 17 - p.face, 4 + longer), (g - 10 - p.face // 2, 3.6 + longer)), lift)
    drop = 1 if p.power > 0 else -p.sway * 0.5
    for s in (-1, 1):
        a.fill(a.poly([(cx, g - 5), (cx + s * 9, g - 9.5 + drop), (cx + s * (11.5 + p.girth), g - 6 + drop), (cx + s * 7, g - 3)]), 'leaf', 1 + (s < 0))
    ry = 8.4 + p.up / 2
    a.ball(cx, g - 4.2 - ry, 8.4 + p.girth, ry, 'plum', [1, 2, 3], None, [0.1, 0.78])
    top = g - 23 - p.up
    spread = 1 + p.power * 0.12
    for dx, dy, rx, r, steps in ((0, -4, 4.6, 4.2, [3, 4]), (-5, -0.6, 4.4, 4, [3, 4]), (5, -0.6, 4.4, 4, [2, 3, 4]), (0, 2.6, 5, 3.4, [3, 4])):
        petal = Art(a.w, a.h)
        petal.ball(cx + dx * spread + p.sway * 0.5 * (dy < -1), top + dy, rx, r, 'plum', steps)
        petal.outline('plum', 1)
        a.stamp(petal, 0, 0)
    a.fill(a.box(cx - 2, top - 2, 4, 2), 'gold', 0)
    a.fill(a.box(cx - 1, top - 3, 2, 3), 'gold', 1)
    y = g - 16 - p.face
    cheeks(a, cx, y + 5, 4, ('pink', 0), p.power < 0)
    eyes(a, cx, y, 1, p.eyes, big=True)
    brows(a, cx, y, 1, ('plum', 0), p, big=True)
    mouth(a, cx, y + 5, p.mouth, ink=INK | {'r': ('line', 0)})
    a.outline()
    if p.power == 2:
        crumbs(a, cx, g - 4, 12)
    return a


def crescent(p):
    """Moon: a sleepy crescent on a night blue pillar. It wakes up and grows fuller when it strikes."""
    p = asleep(p)
    a = Art(36, 46)
    cx, g = 18, 46
    stone_foot(a, cx)
    post(a, cx - 3, g - 16, 6, 12, 'blue', 1)
    a.fill(a.box(cx - 5, g - 16, 10, 2), 'blue', 2)
    r = 9.4 + p.up / 2
    y = g - 15.6 - r
    fuller = {1: 1.5, 2: 4}.get(p.power, 0)
    moon = a.ellipse(cx - 1, y, 9.4 + p.girth, r) & ~a.ellipse(cx + 5.4 + 2 * fuller, y - 3 - fuller, 7 + fuller, 7.4 + fuller)
    a.fill(moon, 'gold', 2)
    a.fill(moon & ~a.ellipse(cx - 2.4, y - 1.4, 9, r - 0.4), 'gold', 1)
    if p.power == 2:
        a.shift(moon, 1)
    f = round(y)
    if p.power == 2:
        cheeks(a, cx - 2, f + 3, 5, ('pink', 1), False)
        eyes(a, cx - 2, f - 1, 1, 'open', big=True)
        mouth(a, cx - 2, f + 4, p.mouth)
    else:
        write(a, cx - 7, f - 1, SMALL_EYES[p.eyes], INK)
        write(a, cx - 2, f + 2, SMALL_EYES[p.eyes], INK, mirror=True)
        mouth(a, cx - 3, f + 4 + abs(p.power), p.mouth)
        a.dots([(cx - 7, f + 2), (cx - 6, f + 3)], 'pink', 1)
    a.outline()
    twinkle(a, p, ((cx + 7, g - 29), (cx + 4, g - 25), (cx + 13, g - 22)))
    return a


# --- two elements

def midsummer_lamp(p):
    """Sun + Sun: a proud little summer sun in a big witch hat."""
    a = Art(54, 60)
    cx, g = 27, 60
    stone_foot(a, cx, 14, 3.6)
    post(a, cx - 3, g - 14, 6, 9, 'wood', 2)
    ry = 11.4 + p.up / 2
    rx, cy = 12 + p.girth, g - 13.6 - ry
    far = 15.5 + {-1: -2.5, 1: 2, 2: 5}.get(p.power, 0)
    for k in range(-1, 3):
        for angle in (k * 22, 180 - k * 22):
            sun_ray(a, cx, cy, k, angle, far, p)
    a.fill(a.box(cx - 9, g - 14, 18, 2), 'wood', 1)
    disc = a.ellipse(cx, cy, rx, ry)
    a.fill(disc, 'gold', 0)
    a.fill(a.ellipse(cx - 0.6, cy - 0.4, rx - 1, ry - 1), 'gold', 1)
    a.fill(a.ellipse(cx - 2, cy - 1.4, rx - 4 + p.power, ry - 3.8 + p.power), 'gold', 2)
    if p.power == 2:
        a.shift(disc, 1)
    y = g - 27 - p.face
    cheeks(a, cx, y + 5, 6, ('fox', 3), p.power < 0, big=True)
    eyes(a, cx, y, 3, p.eyes, big=True)
    mouth(a, cx, y + 5, p.mouth, big=True)
    jump = 2 if p.power == 2 else 0
    witch_hat(a, cx, g - 34 - p.up - jump, [(-13, 0), (-7, -3.4), (-3, -11), (5, -14.6), (3.6, -10.4), (7, -3.4), (13, 0), (10, 2.4), (-10, 2.4)], p.sway)
    a.outline()
    return a


# Side views of a rose. The numbers are tones of plum.
ROSE = '...344432.../..34111432../.3413341432./.1341114321./441334332122/444133331222/.4441331222./..44411222../....4422....'
ROSEBUD = '..3443../.341143./.134431./41344312/44133122/.441122./..4422..'


def rose(a, x, y, text, darker=0):
    """A rose with a dark edge. Its middle is at x, y."""
    rows = text.split('/')
    r = Art(len(rows[0]) + 2, len(rows) + 2)
    write(r, 1, 1, text, {str(s): ('plum', max(0, s - darker)) for s in range(5)})
    r.outline()
    a.stamp(r, x - r.w / 2, y - r.h / 2)


def thorn_thicket(p):
    """Nature + Nature: a fat briar bush with roses on its head and rosebuds for fists, grumpy and very pleased with it."""
    a = Art(58, 62)
    cx, g = 29, 62
    soil_foot(a, cx, 14, 3.4)
    elbow, hand = {
        -1: ((17, -20), (18, -31)),
        2: ((19, -19), (21, -7)),
        1: ((18, -16), (21, -7)),
    }.get(p.power, ((16, -12), (18, -22 - p.up)))
    for s in (-1, 1):
        a.fill(a.line([(cx + s * x, g + y) for x, y in ((9, -15), elbow, hand)], [4, 3, 3]), 'leaf', 1 + (s < 0))
        x, y = (elbow[0] + hand[0]) / 2, (elbow[1] + hand[1]) / 2 + 1.4
        a.fill(a.poly([(cx + s * x, g + y - 2), (cx + s * (x + 5.4), g + y - 1.4), (cx + s * x, g + y + 2)]), 'bone', 2 if s < 0 else 1)
    ry = 14.6 + p.up / 2
    rx = 12.6 + p.girth
    cy = g - 4.6 - ry
    thorns(a, cx, 9, ((cy - 5, 4), (g - 9, 3)), -p.power)
    bush = a.ellipse(cx, cy, rx - 2, ry - 1)
    for angle in (-20, 20, 60, 120, 160, 200):
        t = math.radians(angle)
        bush |= a.ellipse(cx + math.cos(t) * (rx - 3), cy + math.sin(t) * (ry - 4), 5, 5)
    a.ball(cx, cy, rx + 3, ry + 1, 'leaf', [1, 2, 3], bush, [0.06, 0.56])
    for dx, dy in ((-9, -5), (-9, 6), (-4, 11), (5, 10), (9, 5), (9, -5)):
        x, y = cx + dx, round(cy) + dy
        a.dots([(x - 2, y + 1), (x - 1, y), (x, y), (x + 1, y), (x + 2, y + 1)], 'leaf', 4 if dx < -4 else 3)
    y = g - 23 - p.face
    cheeks(a, cx, y + 5, 6, ('pink', 0), p.power < 0, big=True)
    eyes(a, cx, y, 2, p.eyes, big=True)
    brows(a, cx, y, 2, ('line', 0), p, big=True)
    mouth(a, cx, y + 5, 'grin' if p.mouth == 'smile' else p.mouth, big=True)
    top = cy - ry
    for s in (-1, 1):
        a.fill(a.poly([(cx + s * 2, top + 2), (cx + s * 7, top - 8), (cx + s * 8, top + 3)]), 'bone', 2 if s < 0 else 1)
    if p.power == 2:
        crumbs(a, cx, g - 4, 21)
    a.outline()
    for dx, dy, darker in ((-9, 3, 0), (9, 3, 1), (0, 0, 0)):
        rose(a, cx + dx + p.sway * (dx == 0), top + dy, ROSE, darker)
    for s in (-1, 1):
        rose(a, cx + s * hand[0], g + hand[1], ROSEBUD, s > 0)
    return a


def half_moon(p):
    """Moon + Moon: a big half lit moon in a nightcap, tucked into its cloud. It rises and fills up when it strikes."""
    p = asleep(p)
    a = Art(56, 64)
    cx, g = 28, 64
    stone_foot(a, cx, 14, 3.6)
    post(a, cx - 6, g - 16, 12, 11, 'blue', 1)
    a.fill(a.box(cx - 9, g - 16, 18, 2), 'blue', 2)
    star(a, cx, g - 9, 2, 'gold', 1)
    rise = {-1: -4, 1: 4, 2: 7}.get(p.power, p.up)
    r = 14 + max(0, p.power) * 0.5
    y = g - 30 - rise
    moon = a.ellipse(cx, y, 14, r) & (a.y < g - 18)
    a.fill(moon, 'gold', 1)
    a.fill(moon & a.ellipse(cx - 6 + 2 * max(0, p.power), y - 1, 13, r), 'gold', 2)
    for dx, dy, size in ((-11, -3, 1.6), (-9, 8, 1.6)):
        a.fill(moon & a.ellipse(cx + dx, y + dy, size + 0.4, size), 'gold', 1)
    a.fill(moon & a.ellipse(cx + 10.5, y + 5, 2.4, 2), 'gold', 0)
    if p.power == 2:
        a.shift(moon, 1)
    eyes(a, cx, y - 3, 2, p.eyes, big=True)
    cheeks(a, cx, y + 2, 6, ('pink', 1), p.power < 0, big=True)
    mouth(a, cx, y + 2, 'gasp' if p.power == 0 else p.mouth, big=p.power > 0)
    a.outline()
    nightcap(a, cx, y - round(r), p)
    if p.power == 0:
        size = (1.6, 2.6, 3.6, 2.6)[p.turn]
        bubble = Art(a.w, a.h)
        bubble.fill(bubble.ellipse(cx + 1 + size, y + 4 - size / 2, size, size), 'blue', 3)
        bubble.outline('blue', 1)
        a.stamp(bubble, 0, 0)
    cloud = Art(a.w, a.h)
    puffs = [(cx + dx * (1 - p.power * 0.05), g - 19 + dy, size) for dx, dy, size in ((-14, 0.6, 3.4), (14, 0.6, 3.4), (0, 0.4, 4.2), (-7.4, -0.6, 5), (7.4, -0.6, 5))]
    for x, y, size in puffs:
        cloud.fill(cloud.ellipse(x, y, size, size), 'blue', 2)
    for x, y, size in puffs:
        cloud.fill(cloud.ellipse(x - 0.4, y - 1.4, size - 0.6, size - 1.4), 'blue', 3)
    cloud.outline()
    a.stamp(cloud, 0, 0)
    twinkle(a, p, ((cx + 21, g - 33), (cx - 21, g - 42), (cx - 22, g - 29), (cx + 24, g - 26)))
    return a


def nightcap(a, x, top, p):
    """A blue cap that hangs down on the right, with a star at its tip."""
    cap = Art(a.w, a.h)
    tx, ty = x + 17 + p.sway, top + 9 - p.up
    m = cap.poly([(x - 7, top + 2), (x - 5, top - 3), (x + 1, top - 6), (x + 8, top - 5), (x + 14, top), (tx + 1, ty), (tx - 2, ty), (x + 11, top + 4), (x + 7, top + 3)])
    cap.fill(m, 'blue', 1)
    cap.fill(m & (cap.y < top - 2.4 + abs(cap.x - x - 3) * 0.4), 'blue', 2)
    cap.fill(cap.line([(x - 7, top + 3), (x, top + 1), (x + 7, top + 3)], [3, 3]), 'bone', 2)
    star(cap, round(tx) - 1, round(ty) + 1, 2, 'gold', 1)
    cap.outline(corners=True)
    a.stamp(cap, 0, 0)


def burning_bramble(p):
    """Sun + Nature: a grumpy bramble whose head is on fire."""
    a = Art(50, 58)
    cx, g = 25, 58
    soil_foot(a, cx, 14, 3.4)
    grow = {-1: -5, 1: 3, 2: 7}.get(p.power, 0)
    base = g - 28 - p.up
    left, middle, right = ((13, 18, 12), (15, 17, 11), (12, 19, 14), (14, 17, 13))[p.turn]
    for dx, h, w in ((-7, left, 4), (7, right, 4), (0, middle, 5.4)):
        flame(a, cx + dx, base, w, h + grow, dx * 0.1 + p.sway)
    thorns(a, cx, 8, ((g - 24 - p.face, 4), (g - 17 - p.face // 2, 5), (g - 11, 4)), -p.power)
    for s in (-1, 1):
        a.fill(a.poly([(cx, g - 5), (cx + s * 13, g - 12), (cx + s * 17, g - 7), (cx + s * 10, g - 3)]), 'leaf', 1 + (s < 0))
    ry = 13 + p.up / 2
    a.ball(cx, g - 5 - ry, 12 + p.girth, ry, 'plum', [1, 2, 3], None, [0.18, 0.74])
    y = g - 20 - p.face
    a.fill(a.line([(cx - 11, y - 3), (cx - 5, y - 6), (cx + 1, y - 4), (cx + 7, y - 7), (cx + 11, y - 4)], [2, 2.6, 2]), 'leaf', 1)
    a.dots([(cx - 7, y - 7), (cx - 6, y - 7), (cx + 4, y - 7), (cx + 5, y - 7)], 'leaf', 4)
    cheeks(a, cx, y + 5, 6, ('pink', 0), p.power < 0, big=True)
    ink = INK | {'o': ('gold', 2), 'm': ('fox', 2), 't': ('gold', 2)}
    eyes(a, cx, y, 3, p.eyes, big=True, ink=ink)
    brows(a, cx, y, 4, ('plum', 0), p, big=True)
    mouth(a, cx, y + 6, 'grump' if p.mouth == 'smile' else p.mouth, big=True, ink=ink)
    a.outline()
    return a


def eclipse(p, night=False):
    """Sun + Moon: a dark moon slides over a golden sun, and they share one face. The one that strikes takes it all."""
    a = Art(64, 62)
    cx, g = 32, 62
    stone_foot(a, cx, 14, 3.6)
    post(a, cx - 4, g - 16, 8, 11, 'blue', 1)
    a.fill(a.box(cx - 4, g - 16, 4, 11), 'wood', 3)
    a.fill(a.box(cx - 8, g - 17, 8, 3), 'wood', 2)
    a.fill(a.box(cx, g - 17, 8, 3), 'blue', 0)
    r = 13 + p.up / 2
    cy = g - 17 - r
    slide = {1: 3, 2: 5}.get(p.power, 0) * (-1 if night else 1)
    sun, moon = cx - 5, cx + 6 + slide
    flare = {-1: -2, 1: 2, 2: 6}.get(p.power, 0) * (-0.4 if night else 1)
    for k in range(8):
        sun_ray(a, sun, cy, k, 108 + k * 23, 16 + flare, p)
    disc = a.ellipse(sun, cy, 13 + p.girth, r)
    a.fill(disc, 'gold', 1)
    a.fill(a.ellipse(sun - 1, cy - 1, 10.4 + p.girth, r - 2.6), 'gold', 2)
    if p.power == 2 and not night:
        a.shift(disc, 1)
    y = round(cy) - 3
    strikes = p.power > 0
    if strikes and not night:
        mouth(a, cx - 8, y + 5, p.mouth, big=True)
    cheeks(a, cx - 8, y + 5, 5, ('fox', 3), p.power < 0 and not night, big=True)
    eyes(a, cx - 8, y, 2, 'blink' if strikes and night else p.eyes, big=True)
    a.outline()

    dark = Art(a.w, a.h)
    face = dark.ellipse(moon, cy, 12.6 + p.girth, r - 0.4)
    dark.fill(face, 'blue', 0)
    dark.fill(face & ~dark.ellipse(moon - 3.4, cy - 1.4, 12.4, r), 'blue', 3 if p.power == 2 and night else 2)
    dark.dots([(moon + 6, cy - 7), (moon - 3, cy - 10), (moon + 3, cy + 9), (moon - 6, cy + 7), (moon + 7, cy + 2)], 'blue', 2)
    pale = INK | {'#': ('blue', 3)}
    cheeks(dark, moon - (1 if strikes and night else 9), y + 5, 5, ('plum', 2), False, big=True)
    if strikes and night:
        eyes(dark, moon - 1, y, 2, 'glow' if p.power == 2 else 'open', big=True, ink=pale)
        mouth(dark, moon - 1, y + 5, p.mouth, big=True)
    else:
        write(dark, moon - 9, y, BIG_EYES['sleep'], pale)
    dark.ramp[~face] = -1  # a cheek can stick out of the moon
    dark.outline()
    a.stamp(dark, 0, 0)
    if not strikes:
        write(a, cx - 9, y + 5, {'smile': '#../.##', 'puff': '.##'}[p.mouth], INK)
        write(a, cx - 5, y + 5, {'smile': '..#/##.', 'puff': '##.'}[p.mouth], pale)
    twinkle(a, p if night else replace(p, power=min(p.power, 0)), ((cx + 21, g - 42), (cx + 23, g - 27), (cx + 16, g - 49)))
    return a


def nightbloom(p):
    """Nature + Moon: a sleeping night flower. It closes, and then its petals burst open in a puff of pollen."""
    p = asleep(p)
    a = Art(56, 60)
    cx, g = 28, 60
    soil_foot(a, cx, 13, 3.2)
    cy = g - 31 - p.up
    a.fill(a.line([(cx, cy + 9), (cx - 1.4, g - 13), (cx, g - 5)], [4, 4, 5]), 'leaf', 2)
    droop = {-1: 2, 2: -3, 1: -1}.get(p.power, p.sway * 0.5)
    for s in (-1, 1):
        a.fill(a.poly([(cx, g - 7), (cx + s * 7, g - 16 + droop), (cx + s * 15, g - 16 + droop), (cx + s * 12, g - 9)]), 'leaf', 3 if s < 0 else 2)
        a.fill(a.line([(cx + s * 2, g - 8), (cx + s * 12, g - 14 + droop)], [1, 1]), 'leaf', 1)
    reach, size = {-1: (8.4, 4.8), 1: (12.4, 5.8), 2: (14, 6.4)}.get(p.power, (11, 5.6))
    for k in range(8):
        t = k * math.pi / 4 + math.pi / 8 + p.sway * 0.05
        a.ball(cx + math.cos(t) * reach, cy + math.sin(t) * reach * 0.92, size, size - 0.2, 'blue', [1, 2, 3] if k in (3, 4, 5, 6) else [0, 1, 2], None, [0.2, 0.7])
    a.fill(a.ellipse(cx, cy, 9.4, 8.8), 'gold', 0)
    disc = a.ellipse(cx - 0.5, cy - 0.4, 8.6, 8)
    a.fill(disc, 'gold', 3 if p.power == 2 else 2)
    y = round(cy) - 3
    cheeks(a, cx, y + 4, 4, ('pink', 1), p.power < 0)
    eyes(a, cx, y, 1, p.eyes, big=True)
    mouth(a, cx, y + 5, p.mouth)
    a.outline()
    if p.power > 0:
        pollen(a, cx, cy, p)
    else:
        twinkle(a, p, ((cx + 20, g - 47), (cx - 20, g - 20), (cx + 18, g - 16)))
    return a


TOWERS = {
    'lantern': lantern, 'thorn': thorn, 'crescent': crescent,
    'midsummer-lamp': midsummer_lamp, 'thorn-thicket': thorn_thicket, 'half-moon': half_moon,
    'burning-bramble': burning_bramble, 'eclipse': eclipse, 'nightbloom': nightbloom,
}

# Where attacks start, in pixels from the anchor. Less than 0 is up.
HEARTS = {
    'lantern': (0, -18), 'thorn': (0, -12), 'crescent': (-2, -24),
    'midsummer-lamp': (0, -23), 'thorn-thicket': (0, -18), 'half-moon': (0, -32),
    'burning-bramble': (0, -16), 'eclipse': (-4, -28), 'nightbloom': (0, -31),
}


def standing(towers, nights=()):
    """The pictures of these towers: at rest and for their attack. The ones in `nights` have a second attack."""
    def frames(draw, poses, **more):
        pictures = [draw(p, **more) for p in poses]
        return Sprite(pictures, (pictures[0].w // 2, pictures[0].h - 2))

    book = {}
    for name, draw in towers.items():
        book[name] = frames(draw, IDLE)
        book[f'{name}-attack'] = frames(draw, ATTACK)
    for name in nights:
        book[f'{name}-attack-night'] = frames(towers[name], ATTACK, night=True)
    return book


def sprites():
    return standing(TOWERS, ['eclipse'])
