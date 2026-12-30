"""The towers that players build beside the path. So far there is one: the Lantern.

    blender --background --factory-startup --python-exit-code 1 \
        --python tools/blender/towers.py -- <output folder> [<preview folder>]

"lantern_tower" is everything that stands still. "lantern_lamp" is the hanging
lantern alone. Its origin is the point where it hangs, so the game can swing it.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
from props import moss_cushion, paint_carved, paving, ring_outline, sign, stone_color  # noqa: E402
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

LIMITS = {"lantern_tower": 3000, "lantern_lamp": 1200}

# The middle of the braided trunk: x, y, z and how thick the braid is there.
SPINE = [
    (0.00, 0.00, 0.30, 1.15),
    (-0.10, 0.02, 0.75, 0.98),
    (-0.38, 0.06, 1.30, 0.90),
    (-0.54, 0.10, 1.90, 0.90),
    (-0.47, 0.12, 2.52, 0.92),
    (-0.16, 0.10, 3.00, 0.95),
    (0.24, 0.04, 3.13, 0.90),
    (0.53, -0.07, 3.05, 0.64),
]
# The neck goes on alone, dips into a hook for the lantern and flicks up again.
NECK = [
    (0.30, 0.02, 3.13, 0.15),
    (0.55, -0.08, 3.04, 0.14),
    (0.69, -0.18, 2.82, 0.11),
    (0.79, -0.26, 2.65, 0.088),
    (0.94, -0.30, 2.68, 0.08),
    (1.05, -0.32, 2.88, 0.065),
    (1.01, -0.32, 3.10, 0.04),
    (0.89, -0.32, 3.13, 0.01),
]
# Where the lantern hangs, and the middle of its flame. The game uses both points.
HANG = Vector((0.81, -0.27, 2.64))
LAMP_SIZE = 0.93
# The flame burns in front of the middle, or the roof would hide it from the game's camera.
FLAME = HANG + Vector((0, -0.14, -1.02)) * LAMP_SIZE
# The middle of the flat spot for upgrades.
SADDLE = Vector((0.05, 0.075, 3.31))
STONES = 6
# The glass from bottom to top as (radius, height below the hanging point). It is
# widest low down, so that its panes look up towards the camera.
GLASS = [(0.27, -1.36), (0.46, -1.22), (0.55, -1.03), (0.52, -0.83), (0.40, -0.63), (0.25, -0.48)]
PANES = 6


# --- Helpers ---------------------------------------------------------------


def loft(name, rows, closed_ends=(True, True), material=MATTE, smooth=False):
    """Skin over rows of points with the same count. `rows` go from bottom to top."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in row] for row in rows]
    count = len(rows[0])
    for a, b in zip(rings, rings[1:]):
        for s in range(count):
            bm.faces.new((a[s], a[(s + 1) % count], b[(s + 1) % count], b[s]))
    if closed_ends[0]:
        bm.faces.new(list(reversed(rings[0])))
    if closed_ends[1]:
        bm.faces.new(rings[-1])
    for face in bm.faces:
        face.material_index = material
    bm.normal_update()
    obj = part(name, bm)
    if smooth:
        soften(obj)
    return obj


def inside_out(obj):
    """Turns the faces around. The game only draws faces that look at the camera, so
    the near side of the object stays open and the far side becomes its background."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def front(normal):
    """How far a face looks at the player. The moon stands behind the towers, so
    these faces get no light of their own and are painted a little brighter."""
    return clamp(0.25 - 0.75 * normal.y)


def lamp_light(pick, strength=0.4, reach=2.2):
    """Adds the mint light that the lantern throws on whatever faces it."""
    teal = tint("#4fd6a4")
    # From further in front than the real flame, so that the side the player sees is lit.
    source = FLAME + Vector((-0.1, -0.7, 0.15))

    def lit(co, normal, detail, along):
        way = source - co
        distance = way.length
        facing = clamp(normal.dot(way / distance) * 1.1 + 0.05)
        return c.mix(pick(co, normal, detail, along), teal, strength * facing * clamp(1.15 - distance / reach) * (0.5 + 0.5 * detail))

    return lit


def living_bark(seed, moss=0.0):
    """Lighter and smoother than the bark of the wild trees, because this one is cared for."""
    dark, bark, light, green = tint("#231c2c"), tint("#7c6783"), tint("#c4afc0"), tint("moss")

    def pick(co, normal, detail, along):
        rgb = c.mix(dark, bark, 0.1 + 0.9 * detail)
        rgb = c.mix(rgb, light, detail * clamp(0.5 * front(normal) + 0.45 * normal.z + 0.35 * grain(co, 2.4, seed)))
        return c.mix(rgb, green, moss * clamp(normal.z * 1.4 - 0.2) * clamp(1.0 - co.z) * clamp(0.6 + grain(co, 3, seed)))

    return pick


def metal_color(seed):
    dark, iron, worn = tint("#1c2030"), tint("#454d68"), tint("#97a2bd")

    def pick(co, normal, detail, along):
        rgb = c.mix(dark, iron, 0.45 + 0.4 * normal.z + 0.3 * grain(co, 6, seed))
        return c.mix(rgb, worn, 0.85 * detail * clamp(0.6 + 0.4 * normal.z))

    return pick


# --- Trunk -----------------------------------------------------------------


def frames(path):
    """Position, direction and two axes across it for every point of a path."""
    result, normal = [], Vector((1, 0, 0))
    for i, p in enumerate(path):
        tangent = (path[min(i + 1, len(path) - 1)].to_3d() - path[max(i - 1, 0)].to_3d()).normalized()
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        result.append((p.to_3d(), tangent, normal, tangent.cross(normal)))
    return result


def strand(azimuth, turns, thick=0.165, offset=0.15):
    """One of three roots: it climbs over the stones, then winds up around the spine."""
    path = c.smooth_path([Vector(p) for p in SPINE], 3)
    a = math.radians(azimuth)
    points = [
        Vector((*polar(0.90, a + 0.16, -0.10), 0.03)),
        Vector((*polar(0.80, a + 0.06, 0.14), 0.08)),
        Vector((*polar(0.60, a, 0.33), 0.115)),
        Vector((*polar(0.34, a - 0.05, 0.43), 0.155)),
    ]
    last = len(path) - 1
    for i, (p, (center, _, normal, side)) in enumerate(zip(path, frames(path))):
        if i < 2:
            continue
        angle = a + turns * math.tau * (i - 1) / last
        out = normal * math.cos(angle) + side * math.sin(angle)
        points.append(Vector((*(center + out * offset * p.w), thick * p.w)))
    return points


def trunk():
    parts = []
    for i, azimuth in enumerate((-60, 60, 180)):
        root = sweep(strand(azimuth, 1.25), "Strand", steps=1, sides=9, strands=3, groove=0.32, twist=2.4)
        soften(root)
        drop_below(root, -0.05)
        paint_detail(root, lamp_light(living_bark(30 + i, moss=0.5)))
        parts.append(root)
    neck = sweep(NECK, "Neck", steps=2, sides=8, strands=2, groove=0.25, twist=2.0)
    soften(neck)
    paint_detail(neck, lamp_light(living_bark(40)))
    parts.append(neck)
    # Press the wood flat below the saddle.
    for obj in parts:
        for vertex in obj.data.vertices:
            if (vertex.co - SADDLE).to_2d().length < 0.4:
                vertex.co.z = min(vertex.co.z, SADDLE.z - 0.02)
    parts += [saddle(), *leaves()]
    # Shorter toes in the gaps between. The one at the back would never be seen.
    for i, azimuth in enumerate((-120, 0)):
        a = math.radians(azimuth)
        toe = [
            (-0.12, 0.02, 0.86, 0.02),
            (*polar(0.16, a, 0.60), 0.09),
            (*polar(0.36, a, 0.44), 0.10),
            (*polar(0.60, a + 0.03, 0.33), 0.08),
            (*polar(0.88, a + 0.16, -0.08), 0.02),
        ]
        toe = sweep(toe, "Toe", steps=2, sides=6, strands=0)
        soften(toe)
        drop_below(toe, -0.05)
        paint_detail(toe, lamp_light(living_bark(50 + i, moss=0.6)))
        parts.append(toe)
    return parts


def band(at, width, thick):
    """A pale strip of bark, wound twice around the braid at the fraction `at` of the spine."""
    path = c.smooth_path([Vector(p) for p in SPINE], 6)
    index = round(at * (len(path) - 1))
    center, tangent, normal, side = frames(path)[index]
    girth = path[index].w * 0.31
    rows, detail = [], []
    # The edges turn inwards and close the gaps between the strands.
    for shift, radius, mark in ((-0.75, -0.18, 0.0), (-0.5, thick, 0.8), (-0.05, thick * 1.2, 0.9), (0.05, thick * 0.4, 0.0), (0.14, thick * 1.2, 1.0), (0.5, thick, 0.8), (0.80, -0.18, 0.0)):
        rows.append([
            center + tangent * width * shift + (normal * math.cos(a) + side * math.sin(a)) * (girth + radius)
            for a in (math.tau * s / 10 for s in range(10))
        ])
        detail += [mark] * 10
    wrap = loft("Band", rows, (False, False))
    set_detail(wrap, detail)
    dark, pale, bright = tint("#4a3f4c"), tint("bone"), tint("#e0d3b4")
    paint_detail(wrap, lamp_light(lambda co, n, d, _: c.mix(c.mix(dark, pale, d), bright, d * front(n) + 0.2 * grain(co, 9)), 0.6))
    return wrap


def leaves():
    """Fresh leaves: this wood is alive, unlike the trees around the glade."""
    dark, green, light = tint("#2c5a35"), tint("#5c9a4c"), tint("#b4e07f")
    parts = []
    # Root of the leaf, direction and length.
    for root, way, size in (
        ((-0.72, 0.02, 2.44), (-0.75, 0.25, 0.75), 0.40),
        ((-0.72, -0.02, 2.38), (-1.0, -0.15, 0.05), 0.42),
        ((-0.71, -0.03, 2.33), (-0.55, -0.35, -0.75), 0.34),
        ((0.62, -0.14, 3.14), (0.55, 0.45, 0.65), 0.34),
        ((0.66, -0.20, 3.06), (1.0, 0.10, 0.10), 0.32),
    ):
        root, way = Vector(root), Vector(way).normalized()
        # They turn their upper side to the player.
        up = Vector((0, -0.65, 0.75))
        up = (up - way * up.dot(way)).normalized()
        across = way.cross(up)
        bm = bmesh.new()
        middle = [bm.verts.new(root + way * size * t + up * size * h) for t, h in ((0.0, 0.0), (0.36, 0.05), (0.70, 0.02), (1.0, -0.14))]
        detail = [0.0, 0.25, 0.45, 1.0]
        sides = []
        for k in (-1, 1):
            sides.append([bm.verts.new(root + way * size * t + across * size * w * k + up * size * h) for t, w, h in ((0.22, 0.23, 0.10), (0.60, 0.25, 0.09))])
            detail += [0.65, 0.9]
        for k, (low, high) in enumerate(sides):
            for corners in ((middle[0], low, middle[1]), (middle[1], low, high, middle[2]), (middle[2], high, middle[3])):
                bm.faces.new(corners if k == 0 else list(reversed(corners)))
        bm.normal_update()
        if sum((f.normal for f in bm.faces), Vector()).dot(up) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        leaf = part("Leaf", bm)
        set_detail(leaf, detail)
        paint_detail(leaf, lambda co, n, d, _: c.mix(c.mix(dark, green, d * 2), light, d * 1.5 - 0.5))
        parts.append(leaf)
    return parts


def saddle():
    """A flat, worn spot on top of the crook. It stays empty: upgrades will sit here."""
    turns = [math.tau * i / 12 for i in range(12)]
    rows = [[SADDLE + Vector((math.cos(a) * x, math.sin(a) * y, z)) for a in turns] for x, y, z in ((0.39, 0.31, -0.23), (0.34, 0.28, -0.075), (0.25, 0.20, 0.0))]
    pad = loft("Saddle", rows, (False, True))
    set_detail(pad, [0.4] * 12 + [0.7] * 12 + [0.6] * 12)
    paint_detail(pad, living_bark(45))
    return pad


# --- Foot ------------------------------------------------------------------


def kerb(outline, top, slope):
    """A stone of the ring. Like paving(), but only its top gets a worn border, which saves triangles."""
    stone, level = paving("Stone", outline, top, slope, bevel=0.035, inset=0)
    bm = bmesh.new()
    bm.from_mesh(stone.data)
    worn = bm.verts.layers.float["Detail"]
    for vertex in bm.verts:
        vertex[worn] = clamp(vertex.co.z * 5 - 0.2)
    face = max(bm.faces, key=lambda f: f.calc_area() * f.normal.z)
    bmesh.ops.inset_region(bm, faces=[face], thickness=0.045, use_even_offset=True, use_boundary=True)
    for vertex in face.verts:
        vertex[worn] = 0.0
    bm.to_mesh(stone.data)
    bm.free()
    return stone, level


def foot():
    """A ring of carved stones. The three in front carry signs of light."""
    rnd = c.rng(5)
    stones, parts = [], []
    # Only the big strokes of the signs, because these stones are small.
    signs = {0: sign("flame", 0.34)[:1], 1: sign("moon", 0.32)[:1], 5: sign("sprout", 0.30)}
    for i in range(STONES):
        middle = math.radians(-90 + 360 / STONES * i)
        half = math.pi / STONES
        outline = ring_outline(rnd, 0.36, 0.88, middle - half, middle + half, gap=0.09, arcs=2, rough=0.015, chips=0.3)
        out = polar(1, middle)
        slope = rnd.uniform(0.42, 0.5)
        stone, level = kerb(outline, 0.34 + rnd.uniform(-0.03, 0.03), (-out.x * slope, -out.y * slope))
        if i in signs:
            up = (Vector((0, 1, 0)) - out).normalized()
            right = Vector((up.y, -up.x, 0))
            heart = out * 0.62

            def place(u, v, lift, heart=heart, up=up, right=right, level=level):
                spot = heart + up * v + right * u
                return Vector((spot.x, spot.y, level(spot.x, spot.y) + lift))

            carve(stone, signs[i], place, width=0.065, depth=0.045)
        grey, pale = stone_color(60 + i, rnd.uniform(0.6, 0.85), 0.45), tint("#98a2ba")

        def lit(co, normal, detail, along, grey=grey):
            return c.mix(grey(co, normal, detail, along), pale, 0.8 * front(normal) * (0.35 + 0.65 * detail))

        paint_carved(stone, lamp_light(lit, 0.4, 2.6))
        paint_detail(stone, lambda *_: tint("#2fbf8d"), GLOW)
        stones.append(stone)
    whole = c.join(stones, "Stones")
    drop_below(whole, 0.0)
    for degrees, r, size, seed in ((98, 0.66, 0.2, 3), (28, 0.72, 0.2, 5), (152, 0.7, 0.18, 6)):
        spot = polar(r, math.radians(degrees))
        parts.append(moss_cushion(whole, (spot.x, spot.y), size, seed, thick=0.035, segments=8, rings=2, drip=0.08))
    return [whole, *parts]


def lantern_tower():
    parts = [*foot(), *trunk(), band(0.92, 0.17, 0.03), band(0.33, 0.20, 0.02)]
    return finish(c.join(parts, "lantern_tower"), strength=0.6, distance=0.5)


# --- Lamp ------------------------------------------------------------------

def glass():
    """The far side of the glass, seen from inside."""
    sides = PANES * 2
    rows = []
    for r, z in GLASS:
        flat = r * math.cos(math.pi / PANES)
        # Corners sit behind the ribs, and every pane is flat.
        rows.append([polar(r if s % 2 == 0 else flat, -math.pi / 2 + math.pi / PANES * (s + 1), z) for s in range(sides)])
    shell = inside_out(loft("Glass", [[p + HANG for p in row] for row in rows], material=GLOW))
    corner = [1.0 if s % 2 == 0 else 0.0 for _ in GLASS for s in range(sides)]
    set_detail(shell, corner)
    deep, mint = tint("#084a44"), tint("#1fa67c")

    def pick(co, normal, edge, along):
        height = (co.z - HANG.z + 1.36) / 0.88
        return c.mix(mint, deep, 0.55 * edge + 0.75 * height)

    paint_detail(shell, pick)
    return shell


def tongue(profile, scale, name):
    """A pointed flame. The profile lists (height, radius, bend)."""
    sides = 8
    foot = Vector((0, -0.14, -1.30))
    rows = []
    for z, r, bend in profile:
        middle = HANG + foot + Vector((bend, 0, z)) * scale
        rows.append([middle + polar(r * scale, math.tau * s / sides) for s in range(sides)])
    return loft(name, rows, material=GLOW, smooth=True)


def flame():
    """The same picture as the Witchlight: a warm core in front of a mint flame."""
    outer = [(0.0, 0.10, 0), (0.07, 0.20, 0), (0.20, 0.235, 0), (0.37, 0.18, 0.02), (0.54, 0.10, 0.04), (0.68, 0.05, 0.0), (0.82, 0.004, -0.08)]
    glow = inside_out(tongue(outer, 1.0, "Glow"))
    deep, mint = tint("#2bb586"), tint("#4be3a8")
    paint_detail(glow, lambda co, *_: c.mix(mint, deep, (co.z - HANG.z + 1.1) / 0.6))
    core = tongue([(z + 0.03, r, bend) for z, r, bend in outer if r != 0.10 or z == 0.0], 0.64, "Core")
    warm, ember = tint("#ffe7a6"), tint("#ffc56e")
    low = min(v.co.z for v in core.data.vertices)
    paint_detail(core, lambda co, *_: c.mix(warm, ember, 0.7 * abs((co.z - low) / 0.52 - 0.35) / 0.65))
    return [glow, core]


def ribs():
    """Horns that hold the glass and curl out from under the roof."""
    dark, horn = metal_color(7), tint("bone")
    parts = []
    for i in range(PANES):
        a = -math.pi / 2 + math.pi / PANES + math.tau * i / PANES
        shape = [
            (0.18, -1.44, 0.03), (0.34, -1.35, 0.042), (0.50, -1.21, 0.045), (0.585, -1.03, 0.045), (0.555, -0.83, 0.043),
            (0.44, -0.63, 0.042), (0.32, -0.50, 0.046), (0.42, -0.405, 0.042), (0.545, -0.35, 0.028), (0.58, -0.23, 0.004),
        ]
        rib = sweep([(*(HANG + polar(r, a, z)), w) for r, z, w in shape], "Rib", steps=1, sides=4, strands=0)
        soften(rib)

        def pick(co, normal, detail, along):
            rgb = c.mix(dark(co, normal, 0.35, along), horn, 1.6 * clamp(along * 3 - 2.1))
            inward = clamp(-normal.dot(polar(1, a)))
            return c.mix(rgb, tint("#2c8a76"), 0.6 * inward * clamp(3 - along * 4))

        paint_detail(rib, pick)
        parts.append(rib)
    return parts


def roof():
    sides = PANES * 2
    phase = -math.pi / 2 + math.pi / PANES
    profile = [(0.22, -0.52), (0.335, -0.475), (0.30, -0.41), (0.17, -0.32), (0.095, -0.23), (0.05, -0.15)]
    rows, detail = [], []
    for k, (r, z) in enumerate(profile):
        rows.append([HANG + polar(r * (1.0 if s % 2 == 0 else 0.88), phase + math.tau * s / sides, z) for s in range(sides)])
        detail += [(0.9 if s % 2 == 0 else 0.15) if k > 1 else (0.0, 0.8)[k] for s in range(sides)]
    hat = loft("Roof", rows)
    set_detail(hat, detail)
    paint_detail(hat, metal_color(8))
    return hat


def base():
    profile = [(0.015, -1.60), (0.07, -1.52), (0.10, -1.46), (0.28, -1.42), (0.32, -1.37)]
    plate = loft("Base", [[HANG + polar(r, math.tau * s / 8, z) for s in range(8)] for r, z in profile])
    set_detail(plate, [d for d in (0.8, 0.8, 0.1, 0.2, 0.9) for _ in range(8)])
    paint_detail(plate, metal_color(9))
    return plate


def loop():
    """The ring that hangs around the hook. It is open towards the sides, across the branch."""
    bm = bmesh.new()
    rings = []
    for i in range(10):
        a = math.tau * i / 10
        out = Vector((0, math.cos(a), math.sin(a)))
        middle = HANG + Vector((0, 0, -0.03)) + out * 0.115
        rings.append([bm.verts.new(middle + out * u + Vector((w, 0, 0))) for u, w in ((0.026, 0), (0, 0.03), (-0.026, 0), (0, -0.03))])
    for a, b in zip(rings, rings[1:] + rings[:1]):
        for s in range(4):
            bm.faces.new((a[s], a[(s + 1) % 4], b[(s + 1) % 4], b[s]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ring = part("Loop", bm)
    set_detail(ring, [0.6] * 40)
    paint_detail(ring, metal_color(10))
    return ring


def lantern_lamp():
    # Built where it hangs, so that the baked shadows are right, then moved to its own origin.
    lamp = finish(c.join([glass(), *flame(), *ribs(), roof(), base(), loop()], "lantern_lamp"), strength=0.55, distance=0.25)
    lamp.data.transform(Matrix.Scale(LAMP_SIZE, 4) @ Matrix.Translation(-HANG))
    lamp.location = HANG
    bpy.context.view_layer.update()
    return lamp


# --- Output ----------------------------------------------------------------


def build():
    c.reset()
    # The lantern relies on this: only the inside of its glass is visible.
    bpy.data.materials["Glow"].use_backface_culling = True
    models = [lantern_tower(), lantern_lamp()]
    for obj in models:
        count = c.triangles(obj)
        low, high = (tuple(round(pick(v.co[k] for v in obj.data.vertices), 2) for k in range(3)) for pick in (min, max))
        print(f"BUILT {obj.name}: {count} of {LIMITS[obj.name]} triangles, from {low} to {high}")
        if count > LIMITS[obj.name]:
            print(f"WARNING {obj.name} has too many triangles")
    return models


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    tower, lamp = build()
    c.export([tower, lamp], os.path.join(args[0], "towers.glb"))
    if len(args) > 1:
        # The lamp keeps its place, so the tower is shown complete.
        for tilt in (50, 15):
            c.preview([tower], os.path.join(args[1], f"lantern_{tilt}.png"), spacing=3.0, tilt=tilt, zoom=1.45)


if __name__ == "__main__":
    main()
