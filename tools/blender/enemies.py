"""Models the first enemies: fallen forest animals that the dark sends back as bone and shadow.

    blender --background --factory-startup --python-exit-code 1 \
        --python tools/blender/enemies.py -- <output folder> [preview folder]

Both walk towards Blender's -Y. The game lets the cloth flutter: the lower a vertex,
and for the hound the further back, the more it moves.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
from shapes import GLOW, MATTE, UP, clamp, finish, grain, part, ramp, tint  # noqa: E402

LIMITS = {"hollow": 1500, "hound": 1100}

VOID = tint("#08060d")  # inside of hoods and sockets
SHADOW = tint("#1a1322")
FOLD = tint("#32253f")
FRAY = tint("#66517f")
BONE = tint("bone")
BONE_PALE = tint("#d6caa9")
BONE_OLD = tint("#7a6c5c")
BONE_DARK = tint("#3b3230")
EMBER = tint("#ff4a2e")
EMBER_CORE = tint("#ffb066")


def old_bone(co, pale=0.0):
    """Bone with dirty patches. `pale` from 0 to 1 is for the parts that catch the eye."""
    stain = ramp(grain(co, 5.5, 3) + 0.35 * grain(co, 13.0, 5), 0.0, 0.5)
    return c.mix(c.mix(BONE, BONE_PALE, pale), BONE_OLD, 0.8 * stain * (1 - 0.45 * pale))


class Creature:
    """Collects every part of a creature in one mesh, with a colour for each vertex."""

    def __init__(self, name, seed):
        self.name = name
        self.random = c.rng(seed)
        self.bm = bmesh.new()
        self.tones = []
        self.soft = []

    def vert(self, co, tone, soft=False):
        self.tones.append(tone)
        self.soft.append(1.0 if soft else 0.0)
        return self.bm.verts.new(co)

    def face(self, verts, material=MATTE):
        self.bm.faces.new(verts).material_index = material

    def loft(self, rings, soft=False):
        """Skins rings of (position, colour). A ring runs anticlockwise when it is seen from the
        side the loft is heading to. The last one is closed, or it is a single point as a tip."""
        made = [[self.vert(co, tone, soft) for co, tone in ring] for ring in rings]
        for a, b in zip(made, made[1:]):
            for i in range(len(a)):
                j = (i + 1) % len(a)
                self.face((a[i], a[j], b[0]) if len(b) == 1 else (a[i], a[j], b[j], b[i]))
        if len(made[-1]) > 2:
            self.face(made[-1])

    def bone(self, points, sides=5, pale=0.2, dark_root=0.0, steps=1):
        """A bone along control points (x, y, z, radius). It ends in a point if the last radius is 0."""
        path = [Vector(p) for p in points]
        if steps > 1:
            path = c.smooth_path(path, steps)
        rings, normal = [], None
        for i, p in enumerate(path):
            here = p.to_3d()
            way = (path[min(i + 1, len(path) - 1)].to_3d() - path[max(i - 1, 0)].to_3d()).normalized()
            if normal is None:
                normal = UP if abs(way.z) < 0.9 else Vector((0, 1, 0))
            normal = (normal - way * normal.dot(way)).normalized()
            side = way.cross(normal)
            t = i / (len(path) - 1)
            shade = dark_root * (1 - ramp(t, 0.0, 0.45))
            if p.w <= 0.001:
                rings.append([(here, old_bone(here, min(1.0, pale + 0.5)))])
                break
            ring = []
            for s in range(sides):
                angle = math.tau * s / sides
                out = normal * math.cos(angle) + side * math.sin(angle)
                co = here + out * p.w
                tone = c.mix(old_bone(co, clamp(pale + 0.45 * t)), BONE_DARK, max(shade, 0.35 * clamp(-out.z)))
                ring.append((co, tone))
            rings.append(ring)
        self.loft(rings)

    def rag(self, path, widths, outward, thick=0.03, tatter=0.35, skew=0.0):
        """A torn strip of shadow with thickness and frayed, lighter edges. It ends in a point.

        `outward` is the side that looks away from the body, one direction or one per point.
        `tatter` from 0 to 1 says how much the edges are bitten away. `skew` moves the tip to one
        side, so that the end looks ripped off instead of grown like a leaf.
        """
        path = [Vector(p) for p in path]
        rings = []
        for i, p in enumerate(path[:-1]):
            way = (path[i + 1] - path[max(i - 1, 0)]).normalized()
            out = Vector(outward[i] if isinstance(outward, list) else outward)
            out = (out - way * out.dot(way)).normalized()
            across = way.cross(out)
            t = i / (len(path) - 1)
            edge = c.mix(FOLD, FRAY, ramp(t, 0.0, 0.7))
            deep = thick * (1 - 0.4 * t)
            left, right = (widths[i] / 2 * (1 - tatter * self.random.random() * (1 if i else 0)) for _ in range(2))
            rings.append(
                [
                    (p + out * deep, c.mix(c.mix(SHADOW, FOLD, 0.2 + 0.8 * t), FRAY, 0.6 * ramp(t, 0.45, 1.0))),
                    (p + across * left, edge),
                    (p - out * deep, VOID),
                    (p - across * right, edge),
                ]
            )
        side = self.random.choice((-1, 1)) * skew * widths[-1] / 2
        rings.append([(path[-1] + across * side, FRAY)])
        self.loft(rings)

    def spike(self, base, tip, width, along, pale=0.5):
        """A small four-sided bone point, such as a vertebra or a tooth."""
        base, tip = Vector(base), Vector(tip)
        way = (tip - base).normalized()
        a = (Vector(along) - way * way.dot(Vector(along))).normalized()
        b = way.cross(a)
        root = c.mix(old_bone(base, pale), BONE_DARK, 0.45)
        ring = [(base + a * width, root), (base + b * width * 0.6, root), (base - a * width, root), (base - b * width * 0.6, root)]
        self.loft([ring, [(tip, old_bone(tip, clamp(pale + 0.4)))]])

    def eye(self, place, center, normal, size, slant, side, deep=0.12):
        """A deep socket with a raised brow and a burning ember in it.

        `place` moves it onto the skull, whose surface is opened there. `side` is 1 or -1.
        """
        n, middle = Vector(normal).normalized(), Vector(center)
        hit, _, index, _ = self.surface().ray_cast(place @ (middle + n), -(place.to_3x3() @ n).normalized())
        middle = place.inverted() @ hit
        self.bm.faces.ensure_lookup_table()
        bmesh.ops.delete(self.bm, geom=[self.bm.faces[index]], context="FACES_ONLY")
        # Outward and up along the skull. The outer corner is lifted, like a scowl.
        right = Vector((side, 0, 0))
        right = (right - n * right.dot(n)).normalized()
        up = n.cross(right) * side
        lean = Matrix.Rotation(slant * side, 3, n)
        right, up = lean @ right, lean @ up

        def ring(scale, lift, tone, brow=0.0, count=8):
            points = []
            for i in range(count):
                angle = side * math.tau * i / count
                x, y = math.cos(angle), math.sin(angle)
                co = middle + (right * x * size[0] + up * y * size[1]) * scale + n * (lift + brow * max(0.0, y))
                points.append((place @ co, tone(co, y)))
            return points

        self.loft(
            [
                ring(1.5, -0.05, lambda co, y: c.mix(old_bone(co), BONE_DARK, 0.45)),
                ring(1.16, 0.035, lambda co, y: old_bone(co, 0.75 + 0.2 * y), brow=0.035),
                ring(0.92, -0.02, lambda co, y: c.mix(BONE_DARK, VOID, 0.75)),
                ring(0.6, -deep, lambda co, y: VOID),
            ]
        )
        # The ember: a slanted almond, brighter in the middle.
        outline = [(1.0, 0.16), (0.35, 0.62), (-0.45, 0.42), (-0.95, -0.22), (-0.3, -0.52), (0.55, -0.4)]
        spots = [middle + (right * x * size[0] + up * y * size[1]) * 0.8 - n * 0.02 for x, y in outline[::side]]
        rim = [self.vert(place @ co, EMBER) for co in spots]
        core = self.vert(place @ (middle + n * 0.025), EMBER_CORE)
        for i in range(len(rim)):
            self.face((rim[i], rim[(i + 1) % len(rim)], core), GLOW)
        return place @ middle

    def surface(self):
        """What has been built so far, to place things on it."""
        self.bm.faces.index_update()
        self.bm.normal_update()
        return BVHTree.FromBMesh(self.bm)

    def crack(self, rays, width, lift=0.006, spindle=False):
        """A dark, jagged line that lies on the surface, where the rays (start, direction) hit it.

        It thins out towards its end, or towards both ends as a `spindle`. Returns (position, normal) of its points.
        """
        tree = self.surface()
        spots = []
        for start, way in rays:
            hit, normal, *_ = tree.ray_cast(Vector(start), Vector(way).normalized())
            if hit is None:
                raise ValueError(f"The crack misses the surface at {start}")
            spots.append((hit + normal * lift, normal))
        rows = []
        for i, (p, normal) in enumerate(spots):
            way = (spots[min(i + 1, len(spots) - 1)][0] - spots[max(i - 1, 0)][0]).normalized()
            across = way.cross(normal).normalized()
            t = i / (len(spots) - 1)
            half = width / 2 * (math.sin(math.pi * (0.06 + 0.88 * t)) if spindle else 1 - 0.75 * t)
            rows.append((self.vert(p - across * half, VOID), self.vert(p + across * half, VOID)))
        for a, b in zip(rows, rows[1:]):
            self.face((a[0], a[1], b[1], b[0]))
        return spots

    def build(self, fit=None, angle=42, **shade):
        """Finishes the mesh. `fit` is a last matrix for its size and place."""
        self.bm.transform(fit or Matrix.Identity(4))
        self.bm.normal_update()
        obj = part(self.name, self.bm)
        obj.data.attributes.new("Soft", "FLOAT", "POINT").data.foreach_set("value", self.soft)
        tones = iter(self.tones)
        c.paint(obj, lambda *_: next(tones))
        finish(obj, angle, **shade)
        return obj


def skull(body, place, rings, wobble):
    """The top of a skull that faces -Y, from rings (y, profile) that run from the back to the nose.

    A profile is one half of a cross-section, [(x, z)] from top to bottom. A ring with a third
    value has the nose hole in its top. `wobble` keeps the halves from being exact mirrors.
    """
    made = []
    for y, profile, *hole in rings:
        left = [(Vector((-x, y, z)), i) for i, (x, z) in enumerate(profile) if x > 0]
        right = [(Vector((x, y, z)), i) for i, (x, z) in enumerate(profile)]
        ring = []
        for co, i in left + right[::-1]:
            co += Vector([body.random.uniform(-wobble, wobble) for _ in range(3)])
            tone = c.mix(old_bone(co, 0.75 if i < 2 else 0.35), BONE_DARK, 0.55 if i > 2 else 0)
            ring.append((place @ co, VOID if hole and i == 0 else tone))
        made.append(ring)
    body.loft(made)


def shell(creature, rows, columns):
    """Cloth in folds around a path. A row is (center, radius x, radius d, tilt, fold, tone, shift per column)."""
    rings = []
    for center, rx, rd, tilt, fold, tone, shift in rows:
        up = Vector((0, math.cos(math.radians(tilt)), math.sin(math.radians(tilt))))
        ring = []
        for i in range(columns):
            angle = math.tau * (i + 0.5) / columns
            ridge = i % 2
            swell = 1 + fold * (1 if ridge else -1)
            co = Vector(center) + Vector((1, 0, 0)) * rx * swell * math.cos(angle) + up * rd * swell * math.sin(angle)
            if shift:
                co += shift(i, ridge)
            ring.append((co, tone(ridge)))
        rings.append(ring)
    creature.loft(rings)


def cloth(light):
    """The colour of a row of cloth: folds catch a little light, valleys stay dark."""
    return lambda ridge: c.mix(SHADOW, FOLD, light + 0.5 if ridge else light * 0.4)


def frayed(ridge):
    return FRAY if ridge else c.mix(FOLD, FRAY, 0.35)


def void(ridge):
    return VOID


def arm(body, joints, reach, claw, spread, sleeve, trail, size=1.0, fingers=4, cuff=0.36):
    """A bony arm in a torn sleeve, with long claws that fan out around `reach`.

    `sleeve` holds the radii at shoulder, elbow and cuff, and `cuff` says how far down the
    forearm it ends. `trail` is where the rag on it hangs.
    """
    shoulder, elbow, wrist = (Vector(p) for p in joints)
    reach = Vector(reach).normalized()
    way = (wrist - elbow).normalized()
    hand = wrist + reach * 0.12 * size
    body.bone(
        [(*elbow, 0.055 * size), (*elbow.lerp(wrist, 0.55), 0.042 * size), (*wrist, 0.062 * size), (*hand, 0.08 * size)],
        sides=5,
        pale=0.35,
        dark_root=0.6,
    )
    side = reach.cross(UP).normalized()
    top = side.cross(reach)
    for i in range(fingers):
        fan = (i / (fingers - 1) - 0.5) * 2
        out = (reach + side * fan * spread * 1.5 + top * (0.24 - 0.2 * abs(fan))).normalized()
        length = claw * (1 - 0.2 * abs(fan)) * body.random.uniform(0.88, 1.12)
        start = wrist + reach * 0.07 * size + side * fan * 0.06 * size
        knuckle = start + out * length * 0.42
        end = knuckle + (out - top * 0.88).normalized() * length * 0.7
        end.z = max(end.z, 0.02)
        body.bone([(*start, 0.04 * size), (*knuckle, 0.048 * size), (*end, 0.0)], sides=4, pale=0.7)

    rings = []
    rows = (
        (shoulder, elbow - shoulder, sleeve[0], SHADOW),
        (elbow, wrist - shoulder, sleeve[1], c.mix(SHADOW, FOLD, 0.7)),
        (elbow.lerp(wrist, cuff), way, sleeve[2], FRAY),
        (elbow.lerp(wrist, cuff - 0.24), way, sleeve[2] * 0.5, VOID),
    )
    for k, (p, along, radius, tone) in enumerate(rows):
        along = along.normalized()
        n = (UP - along * UP.dot(along)).normalized()
        b = along.cross(n)
        ring = []
        for s in range(6):
            angle = math.tau * s / 6
            co = p + (n * math.cos(angle) + b * math.sin(angle)) * radius
            if k == 2:
                co += along * (body.random.uniform(0.06, 0.14) if s % 2 else -0.08)
            ring.append((co, tone))
        rings.append(ring)
    body.loft(rings, soft=True)
    start, trail = elbow.lerp(wrist, 0.1), Vector(trail)
    outward = Vector((1 if elbow.x > 0 else -1, 0, 0.3))
    body.rag(
        [start, start + trail * 0.4, start + trail * 0.72, start + trail],
        [sleeve[1] * 1.7, sleeve[1] * 1.8, sleeve[1] * 1.1],
        outward,
    )


# --- Hollow -------------------------------------------------------------------


def hollow():
    """The shambler: a hunched cloak of shadow under a stag's skull."""
    body = Creature("hollow", 11)
    rnd = body.random

    # The cloak from its torn hem up over the hump and forward into the hood.
    columns = 14
    drop = [rnd.uniform(0.0, 0.3) for _ in range(columns)]
    short = [rnd.uniform(0.0, 0.28) for _ in range(columns)]
    lip = [rnd.uniform(-0.10, 0.06) for _ in range(columns)]
    lip[1] = 0.22  # one deep tear on the side of the hood

    shell(
        body,
        [
            ((0, 0.14, 1.00), 0.62, 0.56, 0, 0.13, frayed, lambda i, r: UP * (-0.14 - drop[i] if r else 0.13)),
            ((0, 0.15, 1.30), 0.53, 0.48, 0, 0.10, cloth(0.3), None),
            ((0, 0.15, 1.64), 0.50, 0.45, 6, 0.06, cloth(0.3), None),
            ((0, 0.08, 1.94), 0.47, 0.42, 26, 0.04, cloth(0.4), None),
            ((0, -0.10, 2.06), 0.43, 0.38, 56, 0.05, cloth(0.5), None),
            ((0, -0.32, 2.04), 0.42, 0.39, 84, 0.05, cloth(0.7), None),
            ((0, -0.52, 1.98), 0.43, 0.42, 98, 0.07, frayed, lambda i, r: Vector((0, lip[i], 0.4 * lip[i]))),
            ((0, -0.42, 2.00), 0.34, 0.32, 94, 0.0, void, None),
            ((0, -0.05, 2.00), 0.20, 0.18, 80, 0.0, void, None),
        ],
        columns,
    )
    # A torn mantle over the shoulders.
    shell(
        body,
        [
            ((0, 0.13, 1.44), 0.65, 0.58, 3, 0.11, frayed, lambda i, r: UP * (-0.10 - short[i] if r else 0.10)),
            ((0, 0.12, 1.70), 0.57, 0.52, 10, 0.08, cloth(0.45), None),
            ((0, 0.07, 1.95), 0.44, 0.39, 27, 0.04, cloth(0.4), None),
        ],
        columns,
    )

    # The long rags below it, down to just above the ground.
    count = 12
    for i in range(count):
        angle = math.tau * (i + 0.3) / count + rnd.uniform(-0.12, 0.12)
        out = Vector((math.cos(angle), math.sin(angle), 0))
        side = Vector((-out.y, out.x, 0))
        long = rnd.choice((0.0, 0.0, 0.08, 0.2, 0.38))
        swing = rnd.uniform(-0.14, 0.14)
        middle = Vector((0, 0.14, 0))
        path = [
            middle + out * 0.46 + UP * 1.20,
            middle + out * 0.56 + side * swing * 0.1 + UP * 0.84,
            middle + out * 0.62 + side * swing * 0.45 + UP * (0.54 + long * 0.5),
            middle + out * 0.70 + side * swing * 0.9 + UP * (0.27 + long * 0.8),
            middle + out * (0.84 + 0.14 * rnd.random()) + side * swing * 1.8 + UP * (0.08 + long),
        ]
        wide = rnd.uniform(0.85, 1.2)
        body.rag(path, [0.36 * wide, 0.42 * wide, 0.41 * wide, 0.34 * wide], out, skew=0.9)

    # The skull, pushed forward and down out of the hood, a little crooked.
    place = (
        Matrix.Translation((0.02, -0.60, 1.96))
        @ Matrix.Rotation(math.radians(7), 4, "Y")
        @ Matrix.Rotation(math.radians(-5), 4, "Z")
        @ Matrix.Rotation(math.radians(34), 4, "X")
        @ Matrix.Scale(1.06, 4)
    )
    rings = [
        (0.32, [(0, 0.12), (0.13, 0.10), (0.18, -0.05), (0.11, -0.16), (0, -0.17)]),
        (0.14, [(0, 0.24), (0.17, 0.21), (0.25, 0.00), (0.15, -0.17), (0, -0.18)]),
        (-0.05, [(0, 0.25), (0.20, 0.22), (0.31, 0.02), (0.17, -0.16), (0, -0.17)]),
        (-0.26, [(0, 0.16), (0.12, 0.14), (0.23, -0.02), (0.15, -0.16), (0, -0.17)]),
        (-0.44, [(0, 0.10), (0.09, 0.075), (0.145, -0.05), (0.12, -0.16), (0, -0.16)]),
        (-0.60, [(0, 0.07), (0.08, 0.02), (0.13, -0.08), (0.11, -0.17), (0, -0.17)]),
        (-0.67, [(0, -0.05), (0.075, -0.01), (0.125, -0.09), (0.105, -0.18), (0, -0.18)], "hole"),
        (-0.80, [(0, -0.09), (0.05, -0.08), (0.085, -0.13), (0.06, -0.19), (0, -0.19)]),
    ]
    skull(body, place, rings, 0.012)
    eyes = [body.eye(place, (side * 0.215, -0.145, 0.10), (side * 0.62, -0.42, 0.66), (0.145, 0.118), 0.35, side) for side in (1, -1)]
    down = place.to_3x3() @ Vector((0, 0, -1))
    body.crack([(place @ Vector((x, y, 0.6)), down) for x, y in ((0.0, 0.04), (0.045, -0.06), (-0.01, -0.15), (0.05, -0.25), (0.02, -0.36))], 0.05)
    report("hollow", eyes, place)

    # One whole antler and one that broke off.
    beam = [(*(place @ Vector((0.13, 0.08, 0.15))), 0.075), (0.38, -0.34, 2.46, 0.072), (0.70, -0.22, 2.60, 0.064), (0.96, -0.24, 2.84, 0.054), (1.02, -0.44, 3.14, 0.0)]
    body.bone(beam, sides=5, pale=0.5, dark_root=0.6, steps=2)
    for tine in (
        [(0.36, -0.34, 2.44, 0.055), (0.42, -0.64, 2.50, 0.044), (0.40, -0.84, 2.70, 0.0)],
        [(0.70, -0.22, 2.60, 0.055), (0.79, -0.50, 2.70, 0.042), (0.76, -0.66, 2.93, 0.0)],
        [(0.84, -0.21, 2.72, 0.05), (1.08, -0.04, 2.84, 0.036), (1.18, 0.02, 3.06, 0.0)],
    ):
        body.bone(tine, sides=4, pale=0.6)
    stump = [(*(place @ Vector((-0.13, 0.08, 0.15))), 0.075), (-0.34, -0.32, 2.45, 0.075), (-0.50, -0.27, 2.55, 0.072), (-0.60, -0.26, 2.58, 0.066)]
    body.bone(stump, sides=5, pale=0.5, dark_root=0.6)
    body.spike((-0.57, -0.23, 2.59), (-0.69, -0.24, 2.68), 0.05, (0, 1, 0), pale=0.9)
    body.spike((-0.57, -0.30, 2.55), (-0.68, -0.33, 2.58), 0.04, (0, 1, 0), pale=0.9)
    body.bone([(-0.34, -0.32, 2.43, 0.055), (-0.46, -0.62, 2.49, 0.044), (-0.42, -0.80, 2.68, 0.0)], sides=4, pale=0.6)
    # A shred of cloth that caught in it.
    body.rag([(0.62, -0.22, 2.58), (0.66, -0.19, 2.36), (0.62, -0.13, 2.10)], [0.13, 0.16], (0, -1, 0.2), thick=0.02)

    # Two long arms: one reaches for the light, one drags low.
    arm(body, [(0.36, 0.0, 1.55), (0.74, -0.34, 1.36), (0.66, -0.92, 1.30)], (-0.12, -1.0, -0.10), 0.56, 0.34, (0.21, 0.16, 0.19), (0.04, 0.14, -0.72))
    arm(body, [(-0.36, 0.0, 1.45), (-0.74, -0.22, 1.05), (-0.70, -0.74, 0.80)], (0.10, -0.95, -0.38), 0.54, 0.30, (0.21, 0.16, 0.19), (-0.06, 0.18, -0.62))

    # Torn points that stand off the shoulders and break up the outline.
    for x, y, z, tx, ty, tz in ((0.40, 0.22, 1.84, 0.92, 0.42, 1.52), (-0.42, 0.10, 1.80, -0.90, 0.20, 1.62), (-0.24, 0.36, 1.86, -0.52, 0.86, 1.60)):
        start, tip = Vector((x, y, z)), Vector((tx, ty, tz))
        body.rag([start, start.lerp(tip, 0.5) + UP * 0.06, tip], [0.34, 0.24], (0, 0, 1), thick=0.03)

    # The spine has worn through the cloth over the hump.
    pivot = Vector((0, 0.0, 1.72))
    rays = []
    for degrees, x in ((12, 0.0), (32, 0.03), (52, -0.02), (72, 0.02), (90, -0.03), (106, 0.0)):
        way = Vector((x, math.sin(math.radians(degrees)), math.cos(math.radians(degrees))))
        rays.append((pivot + way * 2, -way))
    spine = body.crack(rays, 0.26, lift=0.012, spindle=True)
    for i, (spot, normal) in enumerate(spine[:-1]):
        back = (spine[i + 1][0] - spot).normalized()
        base = spot.lerp(spine[i + 1][0], 0.4)
        size = (0.8, 1.0, 1.1, 1.0, 0.75)[i]
        body.spike(base - normal * 0.05, base + (normal + back * 0.7).normalized() * 0.24 * size, 0.10 * size, back, pale=0.45)
    return body.build(strength=0.5, distance=0.6)


# --- Hound --------------------------------------------------------------------


def hound():
    """The hunter: a wolf's skull and two claws, with a body of shadow streaming behind."""
    body = Creature("hound", 23)
    rnd = body.random

    # A deep chest and a narrow waist, like a greyhound's.
    columns = 10
    lip = [rnd.uniform(-0.09, 0.05) for _ in range(columns)]
    shell(
        body,
        [
            ((0, 0.46, 0.40), 0.16, 0.12, 72, 0.12, frayed, lambda i, r: Vector((0, 0.16 if r else -0.08, 0))),
            ((0, 0.18, 0.48), 0.20, 0.17, 74, 0.08, cloth(0.3), None),
            ((0, -0.10, 0.58), 0.28, 0.27, 78, 0.07, cloth(0.35), None),
            ((0, -0.34, 0.67), 0.30, 0.29, 82, 0.05, cloth(0.45), None),
            ((0, -0.53, 0.73), 0.31, 0.31, 88, 0.09, frayed, lambda i, r: Vector((0, lip[i], 0))),
            ((0, -0.42, 0.70), 0.20, 0.18, 84, 0.0, void, None),
        ],
        columns,
    )

    # Tails of shadow behind, and shreds from the shoulders. They wave and end at different lengths.
    for x, y, z, turn, long, rise, wide, steps, skew in (
        (0.00, 0.16, 0.54, 0.05, 1.00, -0.02, 0.22, 6, 0.0),
        (0.09, 0.18, 0.48, 0.28, 0.82, -0.14, 0.21, 5, 0.0),
        (-0.09, 0.18, 0.48, -0.24, 0.94, -0.12, 0.21, 5, 0.0),
        (0.04, 0.12, 0.38, 0.08, 0.72, -0.26, 0.22, 4, 0.6),
        (0.22, -0.26, 0.76, 0.24, 0.84, -0.26, 0.24, 4, 0.6),
        (-0.22, -0.22, 0.76, -0.28, 0.72, -0.30, 0.24, 4, 0.6),
        (0.14, -0.24, 0.40, 0.18, 0.84, -0.27, 0.28, 4, 0.8),
        (-0.14, -0.18, 0.40, -0.20, 0.72, -0.29, 0.28, 4, 0.8),
        (0.16, 0.06, 0.44, 0.24, 0.52, -0.36, 0.28, 3, 0.8),
        (-0.16, 0.02, 0.44, -0.26, 0.60, -0.36, 0.28, 3, 0.8),
    ):
        path, facing = [], []
        phase = rnd.uniform(0, math.tau)
        for i in range(steps + 1):
            t = i / steps
            wave = 0.10 * min(1.0, t * 1.6)
            height = z + rise * t + 0.6 * wave * math.cos(phase + t * 5.0)
            path.append(Vector((x + turn * t + math.sin(phase + t * 5.5) * wave, y + long * t, max(height, 0.05))))
            facing.append(Vector((x * 1.8, 0, 1)))
        body.rag(path, [wide * (1.05 - 0.55 * i / steps) for i in range(steps)], facing, skew=skew)

    # Torn points of the shroud that stand up like ears.
    for x, tx, ty, tz in ((0.17, 0.36, -0.34, 1.20), (-0.17, -0.33, -0.24, 1.12)):
        start, tip = Vector((x, -0.44, 0.88)), Vector((tx, ty, tz))
        body.rag([start, start.lerp(tip, 0.45), tip], [0.24, 0.20], (x * 1.5, -1, 0.4), thick=0.04, tatter=0.1)

    # The wolf's skull, jaws open.
    place = (
        Matrix.Translation((0.0, -0.64, 0.74))
        @ Matrix.Rotation(math.radians(-6), 4, "Y")
        @ Matrix.Rotation(math.radians(5), 4, "Z")
        @ Matrix.Rotation(math.radians(9), 4, "X")
        @ Matrix.Scale(1.2, 4)
    )
    rings = [
        (0.18, [(0, 0.12), (0.08, 0.09), (0.15, 0.00), (0.10, -0.09), (0, -0.10)]),
        (0.09, [(0, 0.21), (0.13, 0.16), (0.22, 0.02), (0.14, -0.09), (0, -0.10)]),
        (-0.03, [(0, 0.21), (0.17, 0.17), (0.31, -0.01), (0.18, -0.09), (0, -0.09)]),
        (-0.19, [(0, 0.12), (0.10, 0.10), (0.21, -0.02), (0.15, -0.09), (0, -0.09)]),
        (-0.31, [(0, 0.075), (0.085, 0.055), (0.14, -0.02), (0.125, -0.09), (0, -0.09)]),
        (-0.46, [(0, 0.065), (0.085, 0.035), (0.13, -0.03), (0.115, -0.10), (0, -0.09)]),
        (-0.53, [(0, -0.015), (0.08, 0.01), (0.12, -0.04), (0.105, -0.10), (0, -0.09)], "hole"),
        (-0.59, [(0, -0.05), (0.055, -0.035), (0.08, -0.06), (0.07, -0.10), (0, -0.09)]),
    ]
    skull(body, place, rings, 0.009)
    eyes = [body.eye(place, (side * 0.20, -0.11, 0.08), (side * 0.52, -0.52, 0.66), (0.135, 0.092), 0.5, side) for side in (1, -1)]
    fit = Matrix.Translation((0, 0.08, 0)) @ Matrix.Scale(0.93, 4)
    report("hound", [fit @ e for e in eyes], fit @ place)

    jaw = place @ Matrix.Translation((0, 0.04, -0.12)) @ Matrix.Rotation(math.radians(30), 4, "X")
    rows = []
    for y, wide, top, deep in ((0.04, 0.18, 0.02, 0.10), (-0.20, 0.14, 0.0, 0.09), (-0.42, 0.105, 0.0, 0.08), (-0.52, 0.06, 0.03, 0.05)):
        ring = [(wide, top), (0, top - 0.03), (-wide, top), (-wide * 0.7, top - deep), (wide * 0.7, top - deep)]
        tone = [old_bone(Vector((wide, y, 0)), 0.6), VOID, old_bone(Vector((-wide, y, 0)), 0.6), BONE_OLD, BONE_OLD]
        rows.append([(jaw @ Vector((x, y, z)), t) for (x, z), t in zip(ring, tone)])
    body.loft(rows)
    teeth = [(place, x, y, -0.07, -long) for x, y, long in ((0.095, -0.48, 0.18), (-0.095, -0.48, 0.14), (0.12, -0.32, 0.09), (-0.12, -0.32, 0.09))]
    teeth += [(jaw, x, y, -0.02, long) for x, y, long in ((0.075, -0.45, 0.16), (-0.075, -0.45, 0.16), (0.11, -0.28, 0.09), (-0.11, -0.28, 0.09))]
    for frame, x, y, z, long in teeth:
        base = frame @ Vector((x, y, z))
        body.spike(base, frame @ Vector((x * 1.05, y - 0.02, z + long)), 0.04, (0, 1, 0), pale=0.8)

    # Both front legs reach out for the next leap, one further than the other.
    arm(body, [(0.18, -0.28, 0.58), (0.42, -0.52, 0.38), (0.45, -1.02, 0.17)], (-0.08, -1.0, -0.06), 0.36, 0.34, (0.18, 0.10, 0.09), (0.06, 0.46, -0.10), size=0.95, fingers=3, cuff=0.26)
    arm(body, [(-0.18, -0.26, 0.54), (-0.44, -0.36, 0.36), (-0.50, -0.80, 0.12)], (-0.12, -1.0, -0.02), 0.34, 0.34, (0.18, 0.10, 0.09), (-0.06, 0.44, -0.10), size=0.95, fingers=3, cuff=0.26)

    # Vertebrae along the back.
    tree = body.surface()
    for y, size in ((-0.26, 1.0), (-0.08, 1.1), (0.10, 0.9), (0.26, 0.7)):
        spot, *_ = tree.ray_cast(Vector((0, y, 2)), Vector((0, 0, -1)))
        body.spike(spot - UP * 0.04, spot + Vector((0, 0.12, 0.16)) * size, 0.09 * size, (0, 1, 0), pale=0.45)
    return body.build(fit, strength=0.5, distance=0.45)


# --- Output -------------------------------------------------------------------


def report(name, eyes, head):
    """Prints where things are in the game's axes, for health bars and effects."""
    places = [Vector((p.x, p.z, -p.y)) for p in (*eyes, head.translation)]
    print(f"PLACES {name}: eyes and skull at {', '.join(str(tuple(round(x, 2) for x in p)) for p in places)}")


def turned(obj, degrees):
    """A copy that looks into another direction, for previews."""
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.data.transform(Matrix.Rotation(math.radians(degrees), 4, "Z"))
    copy.hide_render = False
    bpy.context.scene.collection.objects.link(copy)
    return copy


def render(models, folder):
    os.makedirs(folder, exist_ok=True)
    for material in bpy.data.materials:
        # As in the game, where faces cannot be seen from behind.
        material.use_backface_culling = True
    for obj in models:
        obj.hide_render = True
    small = []
    for obj, spacing in zip(models, (2.8, 2.5)):
        copies = [turned(obj, angle) for angle in (0, 50, 180, 270)]
        for tilt in (50, 15):
            c.preview(copies, os.path.join(folder, f"{obj.name}_{tilt}.png"), spacing=spacing, size=(1800, 680), tilt=tilt, zoom=1.1)
        for copy in copies:
            copy.hide_render = True
        small += copies
    for copy in small:
        copy.hide_render = False
    # One unit is 40 pixels here, as in the game at 1920x1080.
    spacing = 2.8
    width = round(40 * 36 / 50 * 1.45 * spacing * len(small))
    c.preview(small, os.path.join(folder, "game_size.png"), spacing=spacing, size=(width, 200), tilt=50)


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    c.reset()
    models = [hollow(), hound()]
    for obj in models:
        count = c.triangles(obj)
        low = [min(v.co[i] for v in obj.data.vertices) for i in range(3)]
        high = [max(v.co[i] for v in obj.data.vertices) for i in range(3)]
        print(f"BUILT {obj.name}: {count} of {LIMITS[obj.name]} triangles, from {[round(x, 2) for x in low]} to {[round(x, 2) for x in high]}")
        if count > LIMITS[obj.name]:
            print(f"WARNING {obj.name} has too many triangles")
    c.export(models, os.path.join(args[0], "enemies.glb"))
    if len(args) > 1:
        render(models, args[1])


if __name__ == "__main__":
    main()
