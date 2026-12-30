"""Models the trees of the forest: twisted old trees, firs and a sapling.

    blender --background --factory-startup --python-exit-code 1 \
        --python tools/blender/trees.py -- <output folder> [preview folder]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise

from common import (
    apply_modifiers,
    bake_shade,
    color,
    displace,
    export,
    join,
    melt,
    mix,
    new_object,
    paint,
    preview,
    reset,
    rng,
    shade,
    smooth_path,
    triangles,
    tube,
)

UP = Vector((0, 0, 1))


def ramp(value, low, high):
    """0 below `low`, 1 above `high`, smooth in between."""
    t = min(1.0, max(0.0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def turn(a, b, t):
    """Direction between a and b."""
    return a.slerp(b, min(1.0, max(0.0, t)), a.lerp(b, t).normalized())


# --- Helpers for grown shapes -------------------------------------------------


def decimate(obj, target):
    """Reduces the mesh to at most `target` triangles."""
    count = triangles(obj)
    if count > target:
        obj.modifiers.new("Decimate", "DECIMATE").ratio = target / count
        apply_modifiers(obj)
    return obj


def trim_below(obj, z):
    """Removes everything under the height z. The hole is hidden in the ground."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    geometry = [*bm.verts, *bm.edges, *bm.faces]
    bmesh.ops.bisect_plane(bm, geom=geometry, plane_co=(0, 0, z), plane_no=UP, clear_inner=True)
    bm.to_mesh(obj.data)
    bm.free()


def oval(position, center, radii, into, depth):
    """How deep a position lies in a hollow, and how far from its middle (1 is the edge)."""
    into = Vector(into).normalized()
    side = into.cross(UP).normalized()
    rel = position - Vector(center)
    # It narrows to a point at the top, like an old wound.
    height = rel.dot(side.cross(into)) / radii[1]
    width = radii[0] * (1.0 - 0.5 * max(0.0, height))
    return rel.dot(into), math.hypot(rel.dot(side) / max(0.05, width), height)


def hollow(obj, **shape):
    """Presses an oval hollow with a raised rim into the surface. Needs a dense mesh."""
    into, depth = Vector(shape["into"]).normalized(), shape["depth"]
    for vertex in obj.data.vertices:
        level, reach = oval(vertex.co, **shape)
        if level < depth and reach < 1.6:
            inside = 1.0 - ramp(reach, 0.5, 1.02)
            rim = math.exp(-(((reach - 1.2) / 0.17) ** 2)) * 0.13
            vertex.co += into * ((depth - level) * inside - rim)
    obj.data.update()


class Tree:
    """Collects limbs, melts them into one surface and paints it as old bark."""

    def __init__(self, name, seed, scale=1.0):
        self.name = name
        self.scale = scale  # of the bark, for small trees
        self.random = rng(seed)
        self.seed = seed
        # Without this, noise_vector() gives other values in every Blender process.
        noise.seed_set(seed)
        self.parts = []
        self.tips = []  # path and radii of every limb that ends in a point
        # Per point of every limb: position 0-2, radius 3, how far along towards a
        # tip 4, normal 5-7, side 8-10, distance along the limb 11, bark ridges 12.
        self.samples = []

    def limb(self, path, radii, sides=9, tip=(0.0, 1.0)):
        path = [Vector(p) for p in path]
        self.parts.append(tube(path, radii, sides=sides))
        ridge_count = 3 + min(4, int(max(radii) / self.scale * 7))
        normal, walked = None, 0.0
        for i, (point, radius) in enumerate(zip(path, radii)):
            tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            normal = normal or tangent.orthogonal()
            normal = (normal - tangent * normal.dot(tangent)).normalized()
            walked += (point - path[i - 1]).length if i else 0.0
            along = tip[0] + (tip[1] - tip[0]) * i / (len(path) - 1)
            self.samples.append((*point, radius, along, *normal, *tangent.cross(normal), walked, ridge_count))
        if tip[1] == 1.0:
            self.tips.append((path, radii))
        return path, radii

    def nearest(self, positions):
        """The limb point that each position belongs to."""
        samples = np.array(self.samples)
        centers, radii = samples[:, :3], samples[:, 3]
        found = []
        for chunk in np.array_split(positions, max(1, len(positions) // 4000)):
            squares = (chunk**2).sum(1)[:, None] + (centers**2).sum(1) - 2 * chunk @ centers.T
            found.append(samples[np.argmin(np.sqrt(np.maximum(squares, 0)) - radii, axis=1)])
        return np.concatenate(found)

    def grooves(self, positions):
        """Bark that winds along the limbs: 0 in a groove, 1 on a ridge."""
        near = self.nearest(positions)
        rel = positions - near[:, :3]
        angle = np.arctan2((rel * near[:, 8:11]).sum(1), (rel * near[:, 5:8]).sum(1))
        wander = np.array([noise.noise(Vector(p) * 0.9 / self.scale + Vector((self.seed, 0, 0))) for p in positions])
        walked = near[:, 11] + (rel * np.cross(near[:, 5:8], near[:, 8:11])).sum(1)
        phase = near[:, 12] * (angle + walked * 0.55 / self.scale) + wander * 3.0
        return np.abs(np.sin(phase / 2)) ** 0.8, near

    def carve_bark(self, obj, depth):
        """Cuts the grooves into the surface. Needs a dense mesh."""
        mesh = obj.data
        positions = np.empty(len(mesh.vertices) * 3)
        mesh.vertices.foreach_get("co", positions)
        positions = positions.reshape(-1, 3)
        normals = np.array([v.normal[:] for v in mesh.vertices])
        ridge, near = self.grooves(positions)
        radius = np.clip(near[:, 3], 0.0, 0.5)
        amount = (ridge - 0.65) * depth * radius * np.clip((radius / self.scale - 0.11) / 0.12, 0, 1)
        positions += normals * amount[:, None]
        mesh.vertices.foreach_set("co", positions.ravel())
        mesh.update()

    def sharpen_tips(self, obj, extra=0.05):
        """Pulls the end of every limb out to a point, which melting has rounded off."""
        vertices = obj.data.vertices
        for path, radii in self.tips:
            # Walk back from the tip to where the melted surface ends.
            for i in range(len(path) - 1, len(path) * 3 // 5, -1):
                point, reach = path[i], radii[i] + 0.035 * self.scale
                way = (path[i] - path[i - 1]).normalized()
                close = [v for v in vertices if (v.co - point).length < reach]
                if close:
                    end = max(close, key=lambda v: (v.co - point).dot(way))
                    end.co = path[-1] + (path[-1] - path[-2]).normalized() * extra * self.scale
                    break
        obj.data.update()

    def grow(self, points, thick, thin, power=1.0, steps=6, tip=(0.0, 1.0), knots=0.0, **options):
        """A limb through hand-placed points."""
        path = smooth_path(points, steps)
        last = len(path) - 1
        phase = self.random.uniform(0, 9)
        radii = []
        for i in range(len(path)):
            t = i / last
            bump = 1.0 + knots * noise.noise(Vector((phase, t * 7.0, 0))) * (1 - t)
            radii.append((thin + (thick - thin) * (1 - t) ** power) * bump)
        return self.limb(path, radii, tip=tip, **options)

    def claw(self, parent, at, directions, length, thick=None, thin=0.022, power=0.8, kink=0.16, steps=16, sides=7):
        """A hooked branch that leaves `parent` at the fraction `at`.

        It turns through the list of directions on its way, so the last one is
        where the hook points.
        """
        path, radii = parent
        index = min(len(path) - 1, round(at * (len(path) - 1)))
        point = path[index].copy()
        thick = thick or radii[index] * 0.72
        ways = [Vector(d).normalized() for d in directions]
        # Start inside the parent, so the joint swells like real wood.
        points = [point.copy()]
        phase = self.random.uniform(0, 50)
        for i in range(steps):
            t = i / (steps - 1)
            place = (t**1.15) * (len(ways) - 1)
            leg = min(len(ways) - 2, int(place))
            way = turn(ways[leg], ways[leg + 1], place - leg)
            wobble = noise.noise_vector(Vector((phase, t * 4.2, 0)))
            way = (way + wobble * kink * (1 - 0.5 * t)).normalized()
            point = point + way * length / steps
            points.append(point.copy())
        sizes = []
        for i in range(len(points)):
            t = i / (len(points) - 1)
            flare = 1.0 + 0.35 * math.exp(-((t / 0.09) ** 2))
            sizes.append((thin + (thick - thin) * (1 - t) ** power) * flare)
        return self.limb(points, sizes, sides=sides, tip=(0.25, 1.0))

    def twigs(self, parent, places, length, side=1.0):
        """Small hooks along a limb, on alternating sides."""
        path, radii = parent
        for at in places:
            index = min(len(path) - 2, round(at * (len(path) - 1)))
            tangent = (path[index + 1] - path[index - 1]).normalized()
            around = tangent.cross(Vector((0, 1, 0)) if abs(tangent.y) < 0.8 else UP).normalized()
            out = Matrix.Rotation(self.random.uniform(-0.9, 0.9), 3, tangent) @ (around * side)
            reach = length * self.random.uniform(0.85, 1.4) * (1.15 - 0.5 * at)
            thick = min(0.11, max(0.045, radii[index] * 0.62))
            hook = -tangent * 0.2 + out * 0.3 + UP * self.random.choice((-0.9, 0.9, 1.0))
            self.claw(parent, at, [out + tangent * 0.5, out + tangent * 0.8, hook], reach, thick, steps=12, sides=6)
            side = -side

    def root(self, start, angle, length, thick, curl=0.5, rise=0.55):
        """A root that leaves the foot at `start` and grips the ground."""
        out = Vector((math.cos(angle), math.sin(angle), 0))
        side = Vector((-out.y, out.x, 0)) * math.copysign(1, curl)
        start = Vector(start)
        bend = abs(curl) * length

        def at(along, across, height):
            return start + out * length * along + side * bend * across + UP * height

        hump = thick * self.random.uniform(0.35, 0.75)
        points = [
            at(0.0, 0.0, rise), at(0.16, -0.05, rise * 0.45), at(0.36, 0.12, hump), at(0.56, 0.42, thick * 0.05),
            at(0.76, 0.50, thick * 0.16), at(0.94, 0.26, 0.01 * self.scale), at(1.12, -0.08, -0.09 * self.scale),
        ]
        self.grow(points, thick, 0.03 * self.scale, power=1.15, steps=4, sides=7, tip=(0.0, 0.35), knots=0.25)
        # A side root that grips the other way.
        fork = [
            at(0.30, 0.04, hump * 0.8), at(0.46, -0.16, thick * 0.30), at(0.64, -0.50, thick * 0.08), at(0.78, -0.95, -0.09 * self.scale),
        ]
        self.grow(fork, thick * 0.55, 0.03 * self.scale, power=0.95, steps=4, sides=6, tip=(0.0, 0.35))

    def finish(self, target, voxel=0.03, smooth=3, bumps=0.06, bark=0.42, carve=None):
        obj = join(self.parts, self.name)
        melt(obj, voxel=voxel, smooth=smooth, triangles=10**9)
        displace(obj, strength=bumps, scale=1.7, seed=self.seed)
        self.carve_bark(obj, bark)
        if carve:
            hollow(obj, **carve)
        trim_below(obj, -0.3)
        decimate(obj, target)
        self.sharpen_tips(obj)
        obj.data.validate()
        shade(obj, 52)
        self.paint_bark(obj, carve)
        bake_shade(obj, strength=0.72, distance=0.8)
        return obj

    def paint_bark(self, obj, carve):
        dark, bark, light = color("bark_dark"), color("bark"), color("bark_light")
        pale, blue, moss = color("stone_light"), color("stone_dark"), color("moss")
        offset = Vector((self.seed * 3.3, 1.7, self.seed * 0.9))
        ridges, near = self.grooves(np.array([v.co[:] for v in obj.data.vertices]))
        limbs = iter(zip(ridges, near[:, 3], near[:, 4]))

        def pick(position, normal):
            ridge, radius, along = next(limbs)
            grain = noise.noise(position * 2.3 + offset)
            up = normal.z
            result = mix(dark, bark, 0.3 + 0.7 * ramp(position.z + grain * 0.6, 0.1, 2.2))
            result = mix(result, blue, 0.5 * ramp(-up, -0.1, 0.8))
            # Ridges catch the light, grooves stay dark. Thin twigs have neither.
            bark_relief = ramp(radius / self.scale, 0.09, 0.2)
            result = mix(result, light, 0.75 * bark_relief * ramp(ridge, 0.72, 1.0) * ramp(up, -0.5, 0.5))
            result = mix(result, dark, 0.85 * bark_relief * (1 - ramp(ridge, 0.1, 0.55)))
            result = mix(result, light, 0.5 * ramp(up + grain * 0.35, 0.2, 0.95))
            result = mix(result, light, 0.8 * ramp(along, 0.35, 0.9))
            result = mix(result, pale, 0.65 * ramp(along, 0.72, 1.0))
            low = 1.0 - ramp(position.z + grain * 0.8, 0.3, 1.1)
            result = mix(result, moss, 0.75 * low * ramp(up + grain * 1.1, 0.45, 0.95))
            # Moss also settles on thick limbs that lie flat.
            result = mix(result, moss, 0.5 * ramp(radius / self.scale, 0.2, 0.3) * ramp(up + grain * 1.1, 0.75, 1.15))
            if carve:
                level, reach = oval(position, **carve)
                front = 1 - ramp(level, carve["depth"], carve["depth"] + 0.1)
                result = mix(result, pale, 0.4 * front * math.exp(-(((reach - 1.2) / 0.12) ** 2)))
                result = mix(result, dark * 0.15, front * (1 - ramp(reach, 0.82, 1.06)))
            return result

        paint(obj, pick)


def winding(spine, turns, phase, offset, end=1.0, steps=26):
    """Points that wind around the spine. `offset(t)` is the distance from it."""
    path = smooth_path(spine, 10)
    points = []
    normal = Vector((1, 0, 0))
    for i in range(steps + 1):
        t = end * i / steps
        place = t * (len(path) - 1)
        index = min(len(path) - 2, int(place))
        center = path[index].lerp(path[index + 1], place - index)
        tangent = (path[index + 1] - path[index]).normalized()
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        side = tangent.cross(normal)
        angle = phase + turns * math.tau * t
        points.append(center + (normal * math.cos(angle) + side * math.sin(angle)) * offset(t))
    return points


# --- Twisted trees --------------------------------------------------------------


def twisted_a():
    """The Hook: a great arch that reaches over to one side, with a horn behind it."""
    tree = Tree("twisted_a", 11)
    arch = [
        (0.0, 0.0, -0.45), (-0.35, 0.0, 0.8), (-0.65, 0.05, 2.0), (-0.35, 0.1, 3.3), (0.45, 0.05, 4.6),
        (1.6, -0.1, 5.5), (2.75, -0.25, 5.55), (3.5, -0.35, 4.85), (3.5, -0.4, 4.0), (3.05, -0.42, 3.55), (2.7, -0.42, 3.75),
    ]
    main = tree.grow(arch, 0.68, 0.02, power=0.95, knots=0.2, sides=12)

    # A second stem winds around the first and leaves it as a horn.
    horn = [
        (1.0, 0.2, -0.4), (0.95, -0.15, 0.55), (0.3, -0.6, 1.6), (-0.75, -0.5, 2.6), (-1.2, 0.15, 3.5),
        (-1.45, 0.45, 4.6), (-1.1, 0.5, 5.7), (-1.35, 0.45, 6.5), (-1.95, 0.4, 7.0),
    ]
    second = tree.grow(horn, 0.46, 0.02, power=0.85, knots=0.2, sides=10)
    # A third one fills the back.
    tree.grow(
        [(-0.8, 0.55, -0.4), (-0.85, 0.6, 0.7), (-0.4, 0.75, 1.9), (0.2, 0.5, 3.0), (0.4, 0.1, 4.0), (0.95, 0.0, 4.95)],
        0.40, 0.16, power=0.7, sides=9, tip=(0.0, 0.3),
    )

    spur = tree.claw(main, 0.47, [(0.0, 0.1, 1), (0.6, 0.1, 0.9), (-0.3, 0.0, 1), (0.8, 0.1, 0.6)], 2.25, 0.20)
    talon = tree.claw(main, 0.60, [(0.6, -0.7, 0.4), (0.8, -0.9, -0.2), (0.0, -0.5, -1), (-0.7, 0, -0.7)], 2.1, 0.17)
    elbow = tree.claw(main, 0.27, [(0.9, -0.5, 0.0), (1, -0.4, 0.1), (0.4, -0.1, 1), (-0.6, 0, 0.8)], 2.3, 0.23)
    back = tree.claw(main, 0.53, [(0.3, 1, 0.5), (0.5, 1, 0.1), (0.6, 0.2, -0.9)], 2.0, 0.17)
    left = tree.claw(second, 0.53, [(-0.9, 0.2, 0.2), (-1, 0.3, 0.2), (-0.5, 0.3, 1), (0.6, 0.2, 0.8)], 2.1, 0.19)
    tree.claw(second, 0.72, [(0.5, 0.6, 0.5), (0.6, 0.7, 0.7), (-0.4, 0.3, 0.9)], 1.4, 0.12)
    tree.twigs(main, (0.68, 0.76, 0.84), 0.8, side=-1.0)
    for limb in (spur, talon, elbow, back, left):
        tree.twigs(limb, (0.42, 0.66), 0.75)

    tree.root((0.8, 0.1, 0), -0.2, 2.2, 0.36, curl=0.5)
    tree.root((0.55, -0.25, 0), -1.2, 1.9, 0.31, curl=-0.5)
    tree.root((-0.4, -0.2, 0), -2.35, 2.3, 0.37, curl=0.45)
    tree.root((-0.6, 0.3, 0), 2.8, 1.8, 0.33, curl=-0.6)
    tree.root((-0.4, 0.6, 0), 1.75, 1.8, 0.30, curl=0.4)
    tree.root((0.7, 0.3, 0), 0.8, 1.7, 0.28, curl=0.5)
    return tree.finish(4450)


def twisted_b():
    """The Hand: a squat, hollow trunk that opens into a grasping claw."""
    tree = Tree("twisted_b", 23)
    spine = [(0.2, 0, -0.45), (0.05, 0, 0.5), (-0.4, 0, 1.4), (-0.45, 0.05, 2.3), (-0.05, 0.1, 3.0)]
    core = tree.grow(spine, 0.80, 0.42, power=0.9, knots=0.1, sides=12, tip=(0.0, 0.2))
    tree.limb([(-0.1, 0.1, 2.7), (0.0, 0.1, 3.0), (0.05, 0.1, 3.2)], [0.5, 0.42, 0.12], sides=9, tip=(0.1, 0.2))
    turns, count = 0.75, 5
    lengths = (3.0, 3.7, 2.9, 3.6, 2.6)
    for i in range(count):
        end = math.radians(-50 + i * 360 / count)
        strand = tree.grow(
            winding(spine, turns, end - turns * math.tau, lambda t: 0.40 + 0.34 * abs(1 - 1.6 * t) ** 1.5, steps=12),
            0.42, 0.32, power=0.8, steps=3, sides=8, tip=(0.0, 0.2),
        )
        out = Vector((math.cos(end), math.sin(end), 0))
        rising = (strand[0][-1] - strand[0][-2]).normalized()
        across = Vector((-out.y, out.x, 0)) * tree.random.uniform(-0.35, 0.35)
        finger = tree.claw(
            strand, 1.0,
            [rising + out * 0.8, out + UP * 0.35 + across, out * 0.35 + UP + across, UP - out * 0.5, UP * 0.1 - out],
            lengths[i], 0.35, thin=0.02, power=0.9, kink=0.22, steps=20, sides=9,
        )
        # Knuckles and nails.
        tree.claw(finger, 0.33, [out - UP * 0.2, out - UP * 0.1, out * 0.2 - UP], 0.95, 0.12, steps=10)
        tree.claw(finger, 0.52, [out + UP * 0.3 - across, out + UP * 0.6, UP - out * 0.3], 1.15, 0.12, steps=10)
        tree.twigs(finger, (0.70,), 0.6)

    # One heavy arm hangs low on the open side.
    arm = tree.claw(
        core, 0.52, [(1, -0.35, 0.3), (1, -0.4, 0.4), (1, -0.3, -0.1), (0.3, 0, -1), (-0.8, 0.1, -0.3)], 3.2, 0.32, thin=0.02, kink=0.2
    )
    tree.twigs(arm, (0.40, 0.64), 0.9)

    for angle, length, thick, curl in (
        (-0.15, 2.4, 0.42, -0.4), (-0.95, 1.9, 0.34, 0.5), (-2.2, 2.1, 0.40, -0.5),
        (-3.0, 2.4, 0.40, 0.5), (2.2, 1.9, 0.36, -0.4), (1.1, 2.0, 0.38, 0.5),
    ):
        tree.root((0.55 * math.cos(angle), 0.55 * math.sin(angle), 0), angle, length, thick, curl=curl, rise=0.75)
    return tree.finish(
        4450, carve={"center": (-0.25, -0.95, 1.4), "radii": (0.42, 0.78), "into": (0.05, 1, -0.05), "depth": 0.72}
    )


def twisted_c():
    """The Corkscrew: two stems wound around each other, ending in a crook."""
    tree = Tree("twisted_c", 37)
    spine = [(0, 0, -0.45), (0.25, 0, 0.8), (0.55, 0.1, 1.9), (0.15, 0.1, 3.1), (-0.5, 0, 4.2), (-0.55, 0, 5.1)]
    gap = lambda t: 0.56 * (1 - t) ** 0.6 + 0.10
    one = winding(spine, 1.55, 0.3, gap, steps=16)
    two = winding(spine, 1.55, 0.3 + math.pi, gap, end=0.86, steps=14)
    crook = [
        (-0.35, -0.05, 5.8), (0.15, -0.1, 6.5), (1.0, -0.15, 6.8), (1.75, -0.2, 6.35), (1.8, -0.25, 5.55),
        (1.2, -0.27, 5.2), (0.8, -0.25, 5.55), (1.0, -0.25, 5.85),
    ]
    tree.limb([(0, 0, -0.45), (0, 0, 0.3), (0.05, 0, 0.8), (0.1, 0, 1.0)], [0.62, 0.55, 0.36, 0.1], sides=9, tip=(0.0, 0.1))
    main = tree.grow([*one, *crook], 0.52, 0.02, power=0.8, steps=3, knots=0.2, sides=10)
    fork = [(-1.35, 0.35, 4.85), (-2.1, 0.5, 5.2), (-2.5, 0.5, 5.95), (-2.2, 0.45, 6.6), (-1.75, 0.4, 6.75)]
    second = tree.grow([*two, *fork], 0.48, 0.02, power=0.8, steps=3, knots=0.2, sides=10)

    limbs = [
        tree.claw(main, 0.66, [(0.7, 0.5, 0.4), (0.9, 0.5, 0.0), (0.8, 0.2, -0.7), (-0.2, 0, -1)], 2.2, 0.18),
        tree.claw(second, 0.40, [(1, -0.4, 0.2), (1, -0.5, 0.3), (0.6, -0.2, 1), (-0.7, 0, 0.8)], 2.6, 0.23),
        tree.claw(main, 0.36, [(-1, -0.4, 0.1), (-1, -0.5, 0.1), (-0.7, -0.2, 0.9), (0.6, 0, 0.9)], 2.3, 0.21),
        tree.claw(second, 0.55, [(0.1, 1, 0.2), (0.3, 1, 0.3), (0.5, 0.2, 1)], 2.0, 0.17),
    ]
    tree.claw(second, 0.76, [(-0.6, -0.6, 0.2), (-0.8, -0.7, -0.2), (-0.4, -0.2, -1)], 1.4, 0.11)
    tree.claw(main, 0.76, [(-0.6, 0.2, 0.8), (-0.6, 0.2, 0.8), (-0.9, 0.2, 0.0)], 1.1, 0.10)
    tree.twigs(main, (0.82, 0.88), 0.8)
    tree.twigs(second, (0.86,), 0.7, side=-1.0)
    for limb in limbs:
        tree.twigs(limb, (0.4, 0.64), 0.75)

    for angle, length, thick, curl in (
        (0.2, 2.1, 0.34, 0.6), (-1.0, 1.8, 0.31, -0.5), (-2.1, 2.1, 0.34, 0.5), (3.0, 2.0, 0.34, -0.6), (1.6, 1.8, 0.31, 0.6),
    ):
        tree.root((0.4 * math.cos(angle), 0.4 * math.sin(angle), 0), angle, length, thick, curl=curl, rise=0.65)
    return tree.finish(4450)


def sapling_a():
    """A young one that already practises its hook."""
    tree = Tree("sapling_a", 5, scale=0.3)
    stem = tree.grow(
        [(0, 0, -0.35), (0.08, 0, 0.2), (-0.16, 0.02, 0.65), (0.06, 0, 1.1), (0.42, -0.04, 1.5), (0.82, -0.06, 1.6), (1.02, -0.07, 1.3), (0.88, -0.07, 1.12)],
        0.18, 0.012, power=0.95, steps=4, sides=8,
    )
    tree.grow([(0.16, 0.08, -0.3), (0.14, -0.1, 0.2), (-0.06, -0.12, 0.6), (-0.1, 0.03, 0.95), (0.1, 0.05, 1.25)], 0.11, 0.05, steps=4, sides=7, tip=(0.0, 0.3))
    horn = tree.claw(stem, 0.46, [(-0.8, 0.2, 0.5), (-0.8, 0.2, 0.6), (-0.1, 0.1, 1), (0.7, 0, 0.7)], 1.15, 0.085, thin=0.012, steps=10)
    tree.claw(stem, 0.34, [(0.8, -0.5, 0.2), (0.8, -0.5, 0.2), (0.2, -0.2, 1), (-0.3, 0, 1)], 0.75, 0.06, thin=0.012, steps=8)
    tree.claw(stem, 0.62, [(0.2, 0.5, 0.9), (0, 0.4, 1), (-0.5, 0.1, 0.8)], 0.65, 0.05, thin=0.012, steps=7)
    tree.claw(horn, 0.5, [(-0.6, -0.2, 0.2), (-0.7, -0.3, 0.2), (-0.3, -0.1, 0.9)], 0.38, 0.032, thin=0.01, steps=6)
    for angle, length, curl in ((0.3, 0.62, 0.5), (1.7, 0.5, -0.5), (3.1, 0.6, 0.6), (4.5, 0.6, -0.5)):
        tree.root((0.08 * math.cos(angle), 0.08 * math.sin(angle), 0), angle, length, 0.095, curl=curl, rise=0.18)
    return tree.finish(690, voxel=0.014, smooth=2, bumps=0.015, bark=0.3)


# --- Firs -----------------------------------------------------------------------


def fir(name, seed, spine, layers, width, foot, points=(9, 6), droop=0.5):
    """A crooked fir. Its skirts are folded stars, so it reads from above too."""
    random = rng(seed)
    path = smooth_path(spine, 10)
    walked = [0.0]
    for a, b in zip(path, path[1:]):
        walked.append(walked[-1] + (b - a).length)

    def along(t):
        """Position and direction at a fraction of the trunk's length."""
        place = min(1.0, max(0.0, t)) * walked[-1]
        index = next((i for i in range(len(path) - 2) if walked[i + 1] >= place), len(path) - 2)
        a, b = path[index], path[index + 1]
        return a.lerp(b, (place - walked[index]) / (walked[index + 1] - walked[index])), (b - a).normalized()

    tones = {}
    bm = bmesh.new()

    def add(position, tone):
        vertex = bm.verts.new(position)
        tones[len(bm.verts) - 1] = tone
        return vertex

    dark, needles, light = color("needles_dark"), color("needles"), color("needles_light")
    fringe = mix(light, color("leaf_light"), 0.55)

    hems = [foot + (0.82 - foot) * (layer / layers) ** 0.94 for layer in range(layers + 1)]
    for layer in range(layers):
        level = layer / (layers - 1)
        size = (width * (1 - level) ** 0.85 * 0.86 + 0.34) * random.uniform(0.92, 1.08)
        count = round(points[0] + (points[1] - points[0]) * level)
        center, tangent = along(hems[layer])
        # Every skirt starts well inside the one above it.
        reach_up = hems[layer] + (hems[layer + 1] - hems[layer]) * 1.45
        height = (along(reach_up)[0] - center).length
        above, tangent_above = along(reach_up)
        axis = turn(UP, tangent, 0.8 - 0.35 * level)
        axis = (axis + Vector((random.uniform(-1, 1), random.uniform(-1, 1), 0)) * 0.12).normalized()
        x = axis.orthogonal().normalized()
        y = axis.cross(x)
        spin = random.uniform(0, math.tau)
        fresh = 0.3 * level
        sag = size * droop

        def place(angle, radius, z):
            return center + (x * math.cos(angle) + y * math.sin(angle)) * radius + axis * z

        def crown(angle, radius):
            """On the spine further up, so that skirts follow every bend."""
            out = x * math.cos(angle) + y * math.sin(angle)
            return above + (out - tangent_above * out.dot(tangent_above)) * radius

        rows = []
        step = math.tau / count
        for i in range(count):
            angle = spin + step * (i + random.uniform(-0.14, 0.14))
            long = random.choice((0.82, 0.95, 1.0, 1.08, 1.22))
            reach = size * long
            hang = sag * random.uniform(0.8, 1.25) * long
            swirl = 0.10 + random.uniform(-0.08, 0.08)
            hem = mix(light, fringe, 0.35)
            rows.append({
                "top": add(crown(angle, 0.10 + size * 0.07), mix(dark, needles, level * 0.9)),
                "ridge": add(place(angle, reach * 0.46, height * 0.28), mix(mix(dark, needles, 0.85), light, fresh)),
                "back": add(place(angle + swirl * 0.5, reach * 0.80, -hang * 0.12), mix(needles, light, 0.75)),
                "tip": add(place(angle + swirl * 2.0, reach * 1.04, -hang * 0.95), fringe),
                "left": add(place(angle - step * 0.33, reach * 0.80, -hang * 0.62), hem),
                "right": add(place(angle + step * 0.36, reach * 0.76, -hang * 0.55), hem),
                "left_notch": add(place(angle - step * 0.17 + swirl, reach * 0.76, -hang * 0.38), light),
                "right_notch": add(place(angle + step * 0.20 + swirl, reach * 0.78, -hang * 0.38), light),
                "valley": add(place(angle + step * 0.5, size * 0.56, -hang * 0.02), mix(dark, needles, 0.4 + 0.5 * level)),
                "under": add(place(angle, size * 0.12, height * 0.35), dark),
            })
        for i, row in enumerate(rows):
            after, before = rows[(i + 1) % count], rows[i - 1]
            top, ridge, back, tip = row["top"], row["ridge"], row["back"], row["tip"]
            left, right, left_notch, right_notch = row["left"], row["right"], row["left_notch"], row["right_notch"]
            valley, under = row["valley"], row["under"]
            for face in (
                (top, before["valley"], ridge),
                (top, ridge, valley),
                (top, valley, after["top"]),
                (ridge, before["valley"], left),
                (ridge, left, left_notch),
                (ridge, left_notch, back),
                (ridge, back, right_notch),
                (ridge, right_notch, right),
                (ridge, right, valley),
                (back, left_notch, tip),
                (back, tip, right_notch),
                (under, tip, left_notch),
                (under, left_notch, left),
                (under, left, before["valley"]),
                (under, right_notch, tip),
                (under, right, right_notch),
                (under, valley, right),
                (under, after["under"], valley),
            ):
                bm.faces.new(face)
    bm.normal_update()
    skirts = new_object("Skirts", bm)
    paint_order = [tones[i] for i in range(len(tones))]
    layer_colors = iter(paint_order)
    paint(skirts, lambda *_: next(layer_colors))

    # The bent tip.
    start = 0.74
    tip_path = [along(start + (1 - start) * i / 8)[0] for i in range(9)]
    spire = tube(tip_path, [0.22, 0.20, 0.175, 0.145, 0.115, 0.09, 0.065, 0.04, 0.007], sides=5, name="Spire")
    length = (tip_path[-1] - tip_path[0]).length
    paint(spire, lambda p, n: mix(needles, fringe, ramp((p - tip_path[0]).length / length, 0.25, 1.0)))

    # The trunk with its foot.
    trunk_path = [along(foot * 1.35 * i / 5)[0] for i in range(6)]
    girth = width * 0.165
    trunk = [tube(trunk_path, [girth * k for k in (1.7, 1.35, 1.0, 0.9, 0.85, 0.8)], sides=7, name="Trunk", ridges=0.12, twist=1.2)]
    turns = random.uniform(0, math.tau)
    for i in range(4):
        angle = turns + i * math.tau / 4 + random.uniform(-0.3, 0.3)
        out = Vector((math.cos(angle), math.sin(angle), 0))
        long = girth * random.uniform(3.0, 4.2)
        root = [UP * girth * 1.6, out * long * 0.45 + UP * girth * 0.35, out * long - UP * 0.16]
        trunk.append(tube(root, [girth * 0.7, girth * 0.5, 0.03], sides=5, name="Root"))
    trunk = join(trunk, "Trunk")
    bark_dark, bark, bark_light, moss = color("bark_dark"), color("bark"), color("bark_light"), color("moss")

    def pick_bark(position, normal):
        result = mix(bark_dark, bark, 0.35 + ramp(position.z, 0.0, 0.8))
        result = mix(result, bark_light, 0.6 * ramp(normal.z, 0.0, 0.8))
        return mix(result, moss, 0.8 * ramp(normal.z, 0.25, 0.7) * (1 - ramp(position.z, 0.4, 0.9)))

    paint(trunk, pick_bark)
    obj = join([skirts, spire, trunk], name)
    shade(obj, 38)
    bake_shade(obj, strength=0.72, distance=1.1)
    return obj


def fir_a():
    """Leans, then nods over at the tip like a witch's hat."""
    spine = [(0, 0, -0.35), (0.05, 0, 1.2), (0.25, 0, 3.0), (0.2, 0.05, 4.9), (-0.15, 0.05, 6.4), (-0.05, 0, 7.5), (0.25, -0.05, 8.25), (0.85, -0.1, 8.6), (1.4, -0.12, 8.35), (1.5, -0.12, 7.9)]
    return fir("fir_a", 3, spine, layers=6, width=2.35, foot=0.20, points=(10, 5), droop=0.27)


def fir_b():
    """Tall and narrow with an S-shaped back."""
    spine = [(0, 0, -0.35), (-0.1, 0, 1.4), (-0.45, 0, 3.4), (-0.1, 0.1, 5.4), (0.4, 0.1, 6.9), (0.45, 0, 7.7), (0.15, 0, 8.35), (-0.45, 0.05, 8.45), (-0.85, 0.1, 8.6), (-0.8, 0.12, 8.95)]
    return fir("fir_b", 8, spine, layers=7, width=1.95, foot=0.19, points=(8, 5), droop=0.42)


def fir_c():
    """Short and broad, bowed down to one side."""
    spine = [(0, 0, -0.35), (0.1, 0, 0.9), (0.0, 0.05, 2.4), (-0.35, 0.05, 3.9), (-0.95, 0, 5.2), (-1.6, 0, 6.3), (-2.2, -0.05, 6.85), (-2.9, -0.1, 6.8), (-3.3, -0.1, 7.15)]
    return fir("fir_c", 14, spine, layers=5, width=2.6, foot=0.20, points=(10, 6), droop=0.30)


BUILDERS = (twisted_a, twisted_b, twisted_c, fir_a, fir_b, fir_c, sapling_a)


def main():
    arguments = sys.argv[sys.argv.index("--") + 1 :]
    reset()
    trees = [build() for build in BUILDERS]
    export(trees, os.path.join(arguments[0], "trees.glb"))
    if len(arguments) > 1:
        folder = arguments[1]
        os.makedirs(folder, exist_ok=True)
        views = [("twisted", trees[:3], 7.5, 1.02), ("firs", trees[3:6], 7.0, 1.05), ("sapling", trees[6:], 2.5, 0.95)]
        for name, group, spacing, zoom in views:
            for tree in trees:
                tree.hide_render = tree not in group
            for tilt in (50, 12):
                preview(group, os.path.join(folder, f"{name}_{tilt}.png"), spacing=spacing, tilt=tilt, zoom=zoom)


main()
