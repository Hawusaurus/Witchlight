"""The Thorn tower, the spikes it drives out of the ground, and the hedge of brambles.

    blender --background --factory-startup --python-exit-code 1 \
        --python tools/blender/thorns.py -- <output folder> [<preview folder>]

"thorn_tower" is everything that stands still. "thorn_heart" is the rose that beats
in the middle of it. Its origin is its own centre, and it needs room to swell.
"thorn_spikes" shoots out of the ground. "hedge_a", "hedge_b" and "hedge_c" are pieces of
the burning brambles between two bound towers. They look good from every side.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
from props import curve, moss_cushion, paint_carved, ring_outline, sign, stone_color  # noqa: E402
from shapes import (  # noqa: E402
    GLOW,
    MATTE,
    UP,
    carve,
    clamp,
    drop_below,
    finish,
    grain,
    paint_detail,
    part,
    polar,
    set_detail,
    soften,
    sweep,
    tint,
)
from towers import front, kerb  # noqa: E402

LIMITS = {
    "thorn_tower": 2600, "thorn_heart": 700, "thorn_spikes": 240,
    "hedge_a": 520, "hedge_b": 520, "hedge_c": 520,
}

# The middle of the rose on the tower. The game uses this point.
HEART = Vector((0.0, -0.06, 1.20))
# The rose looks up and a little towards the camera.
HEART_TILT = math.radians(30)
STONES = 6


# --- Helpers ---------------------------------------------------------------


def heart_light(pick, strength=0.55, reach=1.6):
    """Adds the light that the rose throws on whatever faces it."""
    rose = tint("#f29cf0")

    def lit(co, normal, detail, along):
        way = HEART + Vector((0, -0.25, 0.1)) - co
        distance = way.length
        facing = clamp(normal.dot(way / distance) * 1.1 + 0.05)
        return c.mix(pick(co, normal, detail, along), rose, strength * facing * clamp(1.2 - distance / reach) * (0.4 + 0.6 * detail))

    return lit


def briar_bark(seed, tone=0.0, tip=0.75, moss=0.0):
    """Violet bark that gets paler towards the tip."""
    dark, bark, light, pale = tint("#231a30"), tint("#6c5486"), tint("#a78cbd"), tint("#eadcec")

    def pick(co, normal, detail, along):
        rgb = c.mix(dark, bark, 0.12 + 0.88 * detail + tone)
        rgb = c.mix(rgb, light, detail * clamp(0.5 * front(normal) + 0.45 * normal.z + 0.35 * grain(co, 2.4, seed) + tone))
        rgb = c.mix(rgb, pale, tip * clamp(along * 2.2 - 1.3))
        return c.mix(rgb, tint("moss"), moss * clamp(normal.z * 1.4 - 0.2) * clamp(0.9 - co.z) * clamp(0.6 + grain(co, 3, seed)))

    return pick


def thorns(points, spots, thick=0.075, steps=4):
    """Thorns on a cane that runs along `points`. Every spot is (place along the cane from 0 to 1,
    direction as a vector, length). They hook back towards the root, as on a wild rose."""
    path = c.smooth_path([Vector(p) for p in points], steps)
    bm = bmesh.new()
    along = []
    for at, way, length in spots:
        place = at * (len(path) - 1)
        k = min(int(place), len(path) - 2)
        here = path[k].lerp(path[k + 1], place - k)
        tangent = (path[k + 1] - path[k]).to_3d().normalized()
        out = Vector(way)
        out = (out - tangent * out.dot(tangent)).normalized()
        side = tangent.cross(out)
        foot = here.to_3d() + out * here.w * 0.45
        wide = min(thick, 0.3 * length)
        rings = []
        for reach, size, back in ((0.0, 1.0, 0.0), (0.45, 0.52, 0.06)):
            middle = foot + out * (length + here.w * 0.5) * reach - tangent * length * back
            rings.append([bm.verts.new(middle + tangent * u * wide * size * 1.5 + side * v * wide * size) for u, v in ((1, 0), (0, 1), (-1, 0), (0, -1))])
            along += [reach] * 4
        tip = bm.verts.new(foot + out * (length + here.w * 0.5) - tangent * length * 0.42)
        along.append(1.0)
        low, high = rings
        for s in range(4):
            bm.faces.new((low[s], low[(s + 1) % 4], high[(s + 1) % 4], high[s]))
            bm.faces.new((high[s], high[(s + 1) % 4], tip))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = part("Thorns", bm)
    set_detail(obj, [0.6] * len(along), along)
    return obj


def paint_thorns(obj, foot="#5a4569", tip="#eadcec", light=None):
    low, high = tint(foot), tint(tip)

    def pick(co, normal, detail, along):
        return c.mix(low, high, along * (0.75 + 0.35 * front(normal)))

    paint_detail(obj, light(pick) if light else pick)
    return obj


def leaf(root, way, size, face=(0, -0.65, 0.75), curl=0.14, both=False, colors=("#2c5a35", "#5c9a4c", "#b4e07f")):
    """A leaf that turns its upper side to `face`. With `both` it can be seen from below too."""
    root, way, up = Vector(root), Vector(way).normalized(), Vector(face)
    up = (up - way * up.dot(way)).normalized()
    across = way.cross(up)
    bm = bmesh.new()
    detail = []
    dark, green, light = (tint(name) for name in colors)
    for under in (False, True) if both else (False,):
        ridge = [bm.verts.new(root + way * size * t + up * size * h) for t, h in ((0.0, 0.0), (0.40, 0.05), (1.0, -curl))]
        rims = [bm.verts.new(root + way * size * 0.45 + across * size * 0.27 * k + up * size * 0.13) for k in (-1, 1)]
        detail += [0.0, 0.25, 1.0, 0.8, 0.8] if not under else [0.0, 0.1, 0.4, 0.3, 0.3]
        for k, rim in enumerate(rims):
            for corners in ((ridge[0], rim, ridge[1]), (ridge[1], rim, ridge[2])):
                bm.faces.new(corners if (k == 0) != under else tuple(reversed(corners)))
    bm.normal_update()
    if next(iter(bm.faces)).normal.dot(up) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    obj = part("Leaf", bm)
    set_detail(obj, detail)
    paint_detail(obj, lambda co, n, d, _: c.mix(c.mix(dark, green, d * 2), light, d * 1.5 - 0.5))
    return obj


# --- Tower -----------------------------------------------------------------


def finger(azimuth, height, reach, swirl, thick, close):
    """One finger of the crown. It winds out of the middle, arches outwards and curls back in."""
    a = math.radians(azimuth)
    shape = [
        # distance, height, turn, thickness
        (0.15, 0.02, -1.20, 0.90),
        (0.22, 0.34, -0.75, 1.00),
        (0.46, 0.52, -0.25, 1.05),
        (0.88 * reach, 0.45 + 0.12 * height, -0.02, 0.98),
        (1.00 * reach, 0.36 + 0.36 * height, 0.08, 0.86),
        (0.92 * reach, 0.18 + 0.66 * height, 0.20, 0.66),
        (0.50 * reach + 0.45 * close, 0.96 * height, 0.36, 0.42),
        (close, 1.00 * height, 0.52, 0.27),
        (close - 0.14, 0.84 * height, 0.66, 0.02),
    ]
    return [Vector((*polar(r, a + turn * swirl, z), thick * w)) for r, z, turn, w in shape]


def toe(azimuth, bend, thick):
    """A low cane that creeps over the stones and rears its tip, with the view of the rose left free."""
    a = math.radians(azimuth)
    shape = [(0.10, 0.10, -0.9, 0.80), (0.30, 0.44, -0.4, 0.95), (0.60, 0.46, 0.0, 0.95), (0.86, 0.26, 0.15, 0.80), (1.02, 0.26, 0.30, 0.50), (1.02, 0.50, 0.38, 0.03)]
    return [Vector((*polar(r, a + turn * bend, z), thick * w)) for r, z, turn, w in shape]


def canes():
    parts = []
    crown = [
        # azimuth, height, reach, swirl, thickness, how far the tip closes in
        (-14, 1.72, 0.88, 0.8, 0.165, 0.74),
        (40, 2.05, 0.92, 0.8, 0.170, 0.60),
        (88, 2.50, 0.90, 1.5, 0.180, 0.46),
        (142, 2.24, 0.92, 0.8, 0.175, 0.56),
        (194, 1.82, 0.88, 0.8, 0.170, 0.72),
    ]
    stems = [(finger(*spec), math.radians(spec[0]), 0.8) for spec in crown]
    stems += [(toe(-64, 0.5, 0.125), math.radians(-64), 0.5), (toe(-118, -0.5, 0.125), math.radians(-118), -0.5)]
    for i, (points, a, swirl) in enumerate(stems):
        low = i >= len(crown)
        stem = sweep(points, "Cane", steps=2, sides=6, strands=2, groove=0.34, twist=3.0)
        soften(stem)
        paint_detail(stem, heart_light(briar_bark(i, moss=0.4)))
        parts.append(stem)
        out, side = polar(1, a + 0.1 * swirl), polar(1, a + 0.1 * swirl + math.pi / 2)
        if low:
            spots = [(0.52, UP + out * 0.3, 0.22), (0.72, out * 0.6 + UP * 0.8, 0.20)]
        else:
            turn = 1 if i % 2 else -1
            spots = [
                (0.45, out * 0.9 + side * turn * 0.7 - UP * 0.2, 0.25),
                (0.57, out - side * turn * 0.7 + UP * 0.4, 0.29),
                (0.70, out + side * turn * 0.6 + UP * 0.4, 0.29),
            ]
        parts.append(paint_thorns(thorns(points, spots, 0.09), light=heart_light))
    return parts


SIGNS = {
    0: [curve((-0.36, 0.42), (-0.30, -0.02), (0.0, -0.20), (0.30, -0.02), (0.36, 0.42), steps=2), [(0, -0.12), (0, -0.52)]],
    1: sign("claw", 1)[:2],
    5: sign("tide", 1),
}


def foot():
    """The ring of rune stones that all towers share, with signs in the colour of the rose."""
    rnd = c.rng(17)
    stones, parts = [], []
    for i in range(STONES):
        middle, half = math.radians(-90 + 360 / STONES * i), math.pi / STONES
        outline = ring_outline(rnd, 0.36, 0.87, middle - half, middle + half, gap=0.09, arcs=2 if i in SIGNS else 1, rough=0.015, chips=0.3)
        out = polar(1, middle)
        slope = rnd.uniform(0.42, 0.5)
        stone, level = kerb(outline, 0.33 + rnd.uniform(-0.03, 0.03), (-out.x * slope, -out.y * slope))
        if i in SIGNS:
            up = (Vector((0, 1, 0)) - out).normalized()
            right = Vector((up.y, -up.x, 0))
            heart = out * 0.63

            def place(u, v, lift, heart=heart, up=up, right=right, level=level):
                spot = heart + up * v + right * u
                return Vector((spot.x, spot.y, level(spot.x, spot.y) + lift))

            strokes = [[(x * 0.32, y * 0.32) for x, y in (line[0] if isinstance(line, tuple) else line)] for line in SIGNS[i]]
            carve(stone, strokes, place, width=0.062, depth=0.045)
        grey, pale = stone_color(80 + i, rnd.uniform(0.6, 0.85), 0.45), tint("#98a2ba")

        def lit(co, normal, detail, along, grey=grey):
            return c.mix(grey(co, normal, detail, along), pale, 0.8 * front(normal) * (0.35 + 0.65 * detail))

        paint_carved(stone, heart_light(lit, 0.3, 2.0))
        paint_detail(stone, lambda *_: tint("#b765e6"), GLOW)
        stones.append(stone)
    whole = c.join(stones, "Stones")
    drop_below(whole, 0.0)
    for degrees, r, size, seed in ((152, 0.74, 0.2, 3), (24, 0.74, 0.2, 5)):
        spot = polar(r, math.radians(degrees))
        parts.append(moss_cushion(whole, (spot.x, spot.y), size, seed, thick=0.035, segments=8, rings=2, drip=0.08))
    return [whole, *parts]


def thorn_tower():
    parts = [*foot(), *canes()]
    for root, way, size in (
        ((-0.82, -0.34, 0.68), (-0.6, -0.6, -0.3), 0.30),
        ((-0.86, -0.28, 0.80), (-0.8, -0.2, 0.6), 0.32),
        ((0.86, -0.24, 0.72), (0.8, -0.4, 0.1), 0.32),
        ((-0.60, 0.72, 1.45), (-0.8, 0.2, 0.6), 0.34),
    ):
        parts.append(leaf(root, way, size))
    return finish(c.join(parts, "thorn_tower"), strength=0.6, distance=0.5)


# --- Heart -----------------------------------------------------------------


def petal(azimuth, spread, profile, tones, seed):
    """A cupped petal, seen from both sides. The profile lists (distance, height, width) from
    its root to its rim, and `tones` holds (inside, outside, rim) as colours."""
    rnd = c.rng(seed)
    columns = 4
    bm = bmesh.new()
    marks = []
    for outside in (False, True):
        rows = []
        for k, (r, z, width) in enumerate(profile):
            t = k / (len(profile) - 1)
            row = []
            for i in range(columns + 1):
                u = 2 * i / columns - 1
                # The rim is round and folds outwards in the middle.
                drop = 0.10 * t * t * u * u * (1 + 0.3 * rnd.random())
                fold = 0.03 * t * t * (1 - u * u)
                row.append(bm.verts.new(polar(r + fold - 0.05 * t * u * u, azimuth + spread * width * u, z - drop)))
                marks.append((outside, t, abs(u)))
            rows.append(row)
        for a, b in zip(rows, rows[1:]):
            for i in range(columns):
                corners = (a[i], a[i + 1], b[i + 1], b[i])
                bm.faces.new(corners if outside else tuple(reversed(corners)))
    bm.normal_update()
    obj = part("Petal", bm)
    for polygon in obj.data.polygons:
        polygon.material_index = GLOW
    inside, outer, rim = (tint(name) for name in tones)
    shade = tint("#24104e")
    c.paint(obj, lambda *_: rim)
    for item, (outside, t, u) in zip(obj.data.color_attributes[c.COLOR_LAYER].data, marks):
        if outside:
            rgb = c.mix(c.mix(shade, outer, t * 1.5), rim, (t - 0.72) * 3 + 0.35 * (u - 0.6))
        else:
            rgb = c.mix(c.mix(inside, outer, t * 1.1), rim, (t - 0.72) * 3)
        item.color = (*rgb, 1.0)
    return obj


def thorn_heart():
    """A half-open wild rose. Every ring of petals is paler and brighter than the one around it."""
    parts = []
    rings = [
        # petals, turn, spread, profile, (inside, outside, rim)
        (5, 0.30, 0.74, [(0.05, -0.30, 0.5), (0.33, -0.20, 0.9), (0.44, 0.02, 1.0), (0.46, 0.15, 0.72)], ("#a548bd", "#6a38b8", "#bb8cff")),
        (4, 0.75, 0.90, [(0.05, -0.22, 0.5), (0.24, -0.10, 0.9), (0.31, 0.12, 1.0), (0.30, 0.25, 0.7)], ("#e573ad", "#9a42bc", "#ea9fe4")),
        (3, 0.10, 1.15, [(0.04, -0.10, 0.5), (0.14, 0.02, 0.9), (0.18, 0.20, 1.0), (0.15, 0.31, 0.7)], ("#ffbca4", "#cc5599", "#ffb0da")),
    ]
    for ring, (count, turn, spread, profile, tones) in enumerate(rings):
        for i in range(count):
            parts.append(petal(turn + math.tau * i / count, spread, profile, tones, ring * 10 + i))
    bud = bmesh.new()
    bmesh.ops.create_icosphere(bud, subdivisions=1, radius=0.10, matrix=Matrix.Translation((0, 0, 0.18)) @ Matrix.Diagonal((1, 1, 1.3, 1)))
    bud = part("Bud", bud)
    for polygon in bud.data.polygons:
        polygon.material_index = GLOW
    paint_detail(bud, lambda *_: tint("#ffdcb8"))
    parts.append(bud)
    for i in range(5):
        a = 0.30 + math.tau * (i + 0.5) / 5
        out = polar(1, a)
        parts.append(leaf(out * 0.12 - UP * 0.30, out + UP * 0.05, 0.40, face=(0, 0, 1), curl=-0.12, both=True, colors=("#1d3a2c", "#3f7348", "#8fc070")))
    rose = finish(c.join(parts, "thorn_heart"), strength=0.3, distance=0.2)
    rose.data.transform(Matrix.Rotation(HEART_TILT, 4, "X"))
    rose.location = HEART
    bpy.context.view_layer.update()
    return rose


# --- Spikes ----------------------------------------------------------------


def thorn_spikes():
    """Curved thorns, one tall and the others around it, that lean away from each other."""
    bm = bmesh.new()
    along = []
    spikes = [
        # distance from the middle, azimuth, height, thickness, lean outwards, turn
        (0.03, 70, 1.12, 0.185, 0.10, 0.0),
        (0.25, -80, 0.74, 0.150, 0.22, 0.5),
        (0.25, -8, 0.56, 0.130, 0.25, 0.9),
        (0.26, 140, 0.70, 0.140, 0.22, 0.2),
        (0.25, 206, 0.52, 0.125, 0.25, 0.7),
        (0.27, 62, 0.40, 0.110, 0.22, 0.4),
    ]
    for r, azimuth, height, thick, lean, turn in spikes:
        a = math.radians(azimuth)
        out, side = polar(1, a), polar(1, a + math.pi / 2)
        root = out * r
        rows = []
        for t, size, bend in ((-0.06, 1.05, -0.02), (0.22, 0.86, 0.55), (0.55, 0.55, 1.0), (0.82, 0.24, 0.80)):
            middle = root + UP * height * t + out * lean * bend
            rows.append([bm.verts.new(middle + (out * math.cos(q) + side * math.sin(q)) * thick * size) for q in (turn + math.tau * s / 4 for s in range(4))])
            along += [max(t, 0)] * 4
        tip = bm.verts.new(root + UP * height + out * lean * 0.25)
        along.append(1.0)
        for low, high in zip(rows, rows[1:]):
            for s in range(4):
                bm.faces.new((low[s], low[(s + 1) % 4], high[(s + 1) % 4], high[s]))
        for s in range(4):
            bm.faces.new((rows[-1][s], rows[-1][(s + 1) % 4], tip))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = part("thorn_spikes", bm)
    set_detail(obj, [1.0] * len(along), along)
    dark, bark, pale = tint("#432c5e"), tint("#a482c4"), tint("#fbeef6")

    def pick(co, normal, detail, along):
        return c.mix(c.mix(dark, bark, along * 1.9 + 0.1 * grain(co, 5)), pale, (along - 0.25) * 1.9)

    paint_detail(obj, pick)
    return finish(obj, strength=0.45, distance=0.3)


# --- Hedge -----------------------------------------------------------------


def stem(points, sides=4, steps=2):
    """The rings of a cane that ends in a point. Returns (rings of positions, tip)."""
    path = c.smooth_path([Vector(p) for p in points], steps)
    rings, normal = [], None
    for i, p in enumerate(path[:-1]):
        tangent = (path[i + 1].to_3d() - path[max(i - 1, 0)].to_3d()).normalized()
        if normal is None:
            normal = Vector((0, 1, 0)) - tangent * tangent.y
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        side = tangent.cross(normal)
        turns = [math.tau * (s + 0.5) / sides + 0.12 * i for s in range(sides)]
        rings.append([p.to_3d() + (normal * math.cos(a) + side * math.sin(a)) * p.w for a in turns])
    return rings, path[-1].to_3d()


def hedge(name, stems, seed):
    """A piece of hedge. A stem is (points, thorns, cracks): thorns are (place along the cane from
    0 to 1, direction, length) and cracks (first ring, side of the cane) with glowing coals inside."""
    rnd = c.rng(seed)
    bm = bmesh.new()
    marks = []  # how pale and how hot every vertex is

    def vert(co, along, heat=0.0):
        marks.append((along, heat))
        return bm.verts.new(co)

    for points, spots, cracks in stems:
        rings, tip = stem(points)
        sides, last = len(rings[0]), len(rings)
        hot = {(i, s) for first, lane in cracks for i in (first + 1, first + 2) for s in (lane, (lane + 1) % sides)}
        rows = [[vert(co, i / last, 1.0 if (i, s) in hot else 0.0) for s, co in enumerate(ring)] for i, ring in enumerate(rings)]
        point = vert(tip, 1.0)
        for a, b in zip(rows, rows[1:]):
            for s in range(sides):
                bm.faces.new((a[s], a[(s + 1) % sides], b[(s + 1) % sides], b[s]))
        for s in range(sides):
            bm.faces.new((rows[-1][s], rows[-1][(s + 1) % sides], point))
        for first, lane in cracks:
            # A jagged sliver that lies on one side of the cane, over three rings.
            line = []
            for k, half in enumerate((0.0, 0.17, 0.13, 0.0)):
                low, high = rings[first + k][lane], rings[first + k][(lane + 1) % sides]
                middle = sum(rings[first + k], Vector()) / sides
                lift = ((low + high) / 2 - middle).normalized() * 0.007
                at = 0.5 + (0.12 if k % 2 else -0.12) * rnd.choice((-1, 1))
                line.append([vert(low.lerp(high, at + w) + lift, 0.0, 2.0 + (1 if half else 0)) for w in ((-half, half) if half else (0,))])
            (a,), (b, d), (e, f), (g,) = line
            for corners in ((a, d, b), (b, d, f, e), (e, f, g)):
                bm.faces.new(corners).material_index = GLOW
        path = c.smooth_path([Vector(p) for p in points], 4)
        for at, way, length in spots:
            place = at * (len(path) - 1)
            k = min(int(place), len(path) - 2)
            here = path[k].lerp(path[k + 1], place - k)
            tangent = (path[k + 1] - path[k]).to_3d().normalized()
            out = Vector(way)
            out = (out - tangent * out.dot(tangent)).normalized()
            side = tangent.cross(out)
            foot, reach, wide = here.to_3d() + out * here.w * 0.35, length + here.w * 0.65, 0.21 * length
            low, high = (
                [vert(foot + out * reach * t - tangent * length * back + (tangent * math.cos(q) * 1.35 + side * math.sin(q)) * wide * size, pale) for q in (0, math.tau / 3, math.tau * 2 / 3)]
                for t, size, back, pale in ((0.0, 1.0, 0.0, 0.25), (0.5, 0.56, 0.08, 0.8))
            )
            end = vert(foot + out * reach - tangent * length * 0.6, 1.6)
            for q in range(3):
                bm.faces.new((low[q], low[(q + 1) % 3], high[(q + 1) % 3], high[q]))
                bm.faces.new((high[q], high[(q + 1) % 3], end))
    bm.normal_update()
    body = part(name, bm)
    set_detail(body, [heat for _, heat in marks], [along for along, _ in marks])
    dark, bark, light, pale = tint("#1b1426"), tint("#463559"), tint("#80689a"), tint("#d9c6de")
    ember, warm, core = tint("#b8521f"), tint("#ffab52"), tint("#ffe7a6")

    def pick(co, normal, heat, along):
        rgb = c.mix(dark, bark, 0.45 + 0.5 * normal.z + 0.4 * grain(co, 4, seed))
        rgb = c.mix(rgb, light, clamp(0.7 * normal.z + 0.3 * grain(co, 3, seed)))
        rgb = c.mix(rgb, pale, 0.85 * clamp(along * 1.2 - 0.6))
        return c.mix(rgb, ember, 0.55 * heat)

    paint_detail(body, pick, MATTE)
    paint_detail(body, lambda co, n, heat, _: c.mix(warm, core, heat - 2.6), GLOW)
    for polygon in body.data.polygons:
        polygon.use_smooth = True
    return finish(body, angle=62, strength=0.55, distance=0.4)


def hedge_a():
    """A hook and a horn rear out of the top, away from each other."""
    return hedge(
        "hedge_a",
        [
            ([(-0.76, 0.10, 0.20, 0.100), (-0.30, 0.24, 0.57, 0.135), (0.24, 0.10, 0.66, 0.130), (0.62, -0.13, 0.39, 0.100), (0.80, -0.19, 0.07, 0.020)],
             [(0.34, (-0.2, 0.9, 0.6), 0.38)], [(1, 0), (3, 3)]),
            ([(0.76, 0.13, 0.26, 0.100), (0.34, -0.14, 0.39, 0.130), (-0.16, -0.29, 0.50, 0.130), (-0.58, -0.13, 0.31, 0.095), (-0.80, 0.02, 0.04, 0.020)],
             [(0.42, (0.2, -1, 0.4), 0.38)], [(1, 3), (3, 0)]),
            ([(-0.08, -0.48, -0.10, 0.151), (-0.42, -0.32, 0.53, 0.135), (-0.22, 0.02, 0.90, 0.118), (0.00, 0.34, 0.66, 0.095), (0.04, 0.50, -0.05, 0.034)],
             [(0.25, (-0.8, -0.8, 0.2), 0.40), (0.52, (-0.8, 0.1, 0.9), 0.36), (0.74, (-0.4, 0.9, 0.5), 0.32)], [(2, 1)]),
            ([(0.18, 0.48, -0.10, 0.146), (0.54, 0.27, 0.57, 0.130), (0.32, -0.06, 0.87, 0.110), (0.18, -0.34, 0.59, 0.088), (0.24, -0.48, -0.05, 0.034)],
             [(0.27, (0.9, 0.7, 0.3), 0.40), (0.72, (0.5, -0.9, 0.5), 0.34)], [(2, 2)]),
            ([(-0.05, 0.22, -0.10, 0.160), (0.08, 0.26, 0.70, 0.145), (0.06, 0.16, 1.24, 0.122), (-0.22, 0.04, 1.62, 0.084), (-0.58, -0.06, 1.52, 0.012)],
             [(0.36, (0.8, 0.8, 0.3), 0.38), (0.56, (0.9, 0.3, 0.5), 0.38), (0.74, (0.6, 0.5, 0.8), 0.29)], [(2, 3)]),
            ([(0.24, -0.24, -0.10, 0.130), (0.16, -0.18, 0.64, 0.118), (0.32, 0.06, 1.10, 0.095), (0.56, 0.18, 1.44, 0.064), (0.66, 0.24, 1.80, 0.010)],
             [(0.46, (-0.5, -0.9, 0.5), 0.34), (0.70, (0.9, -0.5, 0.2), 0.29)], [(1, 0)]),
        ],
        1,
    )


def hedge_b():
    """Two canes cross like blades above the tangle."""
    return hedge(
        "hedge_b",
        [
            ([(-0.78, -0.11, 0.24, 0.100), (-0.32, -0.26, 0.53, 0.130), (0.20, -0.14, 0.57, 0.130), (0.62, 0.11, 0.39, 0.100), (0.80, 0.18, 0.06, 0.020)],
             [(0.38, (-0.1, -1, 0.5), 0.38)], [(1, 3), (3, 0)]),
            ([(0.76, -0.14, 0.20, 0.100), (0.32, 0.19, 0.46, 0.130), (-0.18, 0.29, 0.55, 0.130), (-0.60, 0.10, 0.37, 0.095), (-0.80, -0.03, 0.07, 0.020)],
             [(0.40, (0.3, 1, 0.4), 0.38)], [(1, 0), (3, 3)]),
            ([(0.06, -0.50, -0.10, 0.151), (0.44, -0.34, 0.53, 0.135), (0.26, 0.00, 0.84, 0.115), (0.00, 0.35, 0.63, 0.095), (-0.04, 0.50, -0.05, 0.034)],
             [(0.27, (0.7, -0.9, 0.2), 0.40), (0.72, (-0.2, 1, 0.4), 0.34)], [(2, 2)]),
            ([(-0.50, -0.08, -0.10, 0.160), (-0.52, -0.05, 0.68, 0.148), (-0.26, 0.08, 1.27, 0.126), (0.10, 0.20, 1.64, 0.086), (0.46, 0.24, 1.56, 0.012)],
             [(0.26, (-0.9, -0.6, 0.3), 0.40), (0.46, (-0.8, -0.4, 0.7), 0.38), (0.62, (-0.3, 0.8, 0.8), 0.34), (0.78, (0.5, -0.8, 0.5), 0.27)], [(2, 3), (4, 1)]),
            ([(0.68, 0.14, -0.10, 0.150), (0.54, 0.10, 0.62, 0.140), (0.28, -0.06, 1.10, 0.116), (-0.10, -0.16, 1.36, 0.082), (-0.40, -0.22, 1.72, 0.012)],
             [(0.28, (1, 0.6, 0.2), 0.40), (0.50, (0.9, 0.2, 0.6), 0.36), (0.72, (-0.6, -0.8, 0.1), 0.31)], [(2, 0)]),
            ([(-0.16, 0.48, -0.08, 0.123), (-0.34, 0.37, 0.52, 0.112), (-0.50, 0.06, 0.73, 0.090), (-0.56, -0.27, 0.64, 0.055), (-0.52, -0.43, 0.33, 0.010)],
             [(0.44, (-0.6, 0.9, 0.5), 0.34)], [(1, 1)]),
        ],
        2,
    )


def hedge_c():
    """A broad knot with a loop and a horn on top."""
    return hedge(
        "hedge_c",
        [
            ([(-0.78, 0.03, 0.24, 0.100), (-0.28, -0.21, 0.50, 0.135), (0.22, -0.26, 0.55, 0.130), (0.62, -0.03, 0.35, 0.100), (0.80, 0.10, 0.06, 0.020)],
             [(0.44, (0.1, -1, 0.5), 0.38)], [(1, 0), (3, 3)]),
            ([(0.78, 0.03, 0.28, 0.100), (0.28, 0.24, 0.55, 0.130), (-0.22, 0.22, 0.48, 0.130), (-0.62, -0.03, 0.31, 0.095), (-0.80, -0.11, 0.04, 0.020)],
             [(0.40, (0.2, 1, 0.5), 0.38)], [(1, 3), (3, 0)]),
            ([(-0.22, 0.46, -0.10, 0.151), (-0.58, 0.26, 0.59, 0.138), (-0.32, -0.10, 0.92, 0.118), (-0.02, -0.37, 0.66, 0.095), (0.04, -0.50, -0.05, 0.034)],
             [(0.27, (-0.9, 0.6, 0.3), 0.40), (0.50, (-0.6, -0.2, 1), 0.36), (0.74, (0.2, -1, 0.4), 0.32)], [(2, 2)]),
            ([(0.26, -0.47, -0.10, 0.148), (0.62, -0.26, 0.57, 0.134), (0.36, 0.10, 0.87, 0.114), (0.10, 0.37, 0.64, 0.092), (0.04, 0.50, -0.05, 0.034)],
             [(0.27, (0.9, -0.7, 0.3), 0.40), (0.72, (-0.1, 1, 0.5), 0.34)], [(2, 1)]),
            ([(0.10, -0.10, -0.10, 0.160), (0.28, 0.00, 0.66, 0.144), (0.18, 0.12, 1.22, 0.120), (-0.16, 0.18, 1.50, 0.088), (-0.48, 0.12, 1.26, 0.050), (-0.42, 0.02, 0.96, 0.010)],
             [(0.40, (0.9, 0.3, 0.5), 0.36), (0.56, (0.3, 0.8, 0.9), 0.34)], [(2, 3)]),
            ([(-0.20, -0.22, -0.10, 0.125), (-0.10, -0.20, 0.58, 0.112), (0.14, -0.18, 1.02, 0.088), (0.42, -0.18, 1.34, 0.060), (0.60, -0.24, 1.70, 0.010)],
             [(0.66, (0.8, 0.6, 0.1), 0.31)], [(1, 0)]),
        ],
        3,
    )


# --- Output ----------------------------------------------------------------

BUILDERS = (thorn_tower, thorn_heart, thorn_spikes, hedge_a, hedge_b, hedge_c)


def build():
    c.reset()
    models = [make() for make in BUILDERS]
    for obj in models:
        count = c.triangles(obj)
        low, high = (tuple(round(pick(v.co[k] for v in obj.data.vertices), 2) for k in range(3)) for pick in (min, max))
        print(f"BUILT {obj.name}: {count} of {LIMITS[obj.name]} triangles, from {low} to {high}")
        if count > LIMITS[obj.name]:
            print(f"WARNING {obj.name} has too many triangles")
    return models


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    tower, heart, *others = models = build()
    c.export(models, os.path.join(args[0], "thorns.glb"))
    if len(args) > 1:
        for tilt in (50, 15):
            for obj in models:
                obj.hide_render = obj not in (tower, heart)
            # The heart keeps its place, so the tower is shown complete.
            c.preview([tower], os.path.join(args[1], f"thorn_{tilt}.png"), spacing=3.0, tilt=tilt, zoom=1.45)
            for obj in models:
                obj.hide_render = obj not in others
            c.preview(others, os.path.join(args[1], f"hedge_{tilt}.png"), spacing=1.7, tilt=tilt, zoom=1.3)


if __name__ == "__main__":
    main()
