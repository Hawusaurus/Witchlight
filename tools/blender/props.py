"""Props for the forest glade: the altar, old stones, rocks, a stump and plants.

    blender --background --factory-startup --python-exit-code 1 \
        --python tools/blender/props.py -- <output folder> [<preview folder> [<names>]]

`names` is an optional comma-separated list. Then only those props are built and
rendered, and the .glb file is left alone.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402

UP = Vector((0, 0, 1))
MATTE, GLOW, CRACK = 0, 1, 2


# --- Helpers ---------------------------------------------------------------


def tint(name):
    return c.color(name)


def clamp(value, low=0.0, high=1.0):
    return min(high, max(low, value))


def polar(radius, angle, z=0.0):
    return Vector((math.cos(angle) * radius, math.sin(angle) * radius, z))


def grain(co, scale, seed=0):
    """Noise from about -1 to 1."""
    return noise.noise(co * scale + Vector((seed * 13.7, seed * 7.3, seed * 3.1)))


def part(name, bm):
    """A new object that can use both materials: slot 0 is Matte, slot 1 is Glow.

    Slot 2 is Matte again and marks the ground of dark cracks until paint_carved() is done.
    """
    obj = c.new_object(name, bm)
    obj.data.materials.append(bpy.data.materials["Glow"])
    obj.data.materials.append(bpy.data.materials["Matte"])
    return obj


def set_detail(obj, detail, along=None):
    """Stores hints for paint_detail: `detail` marks raised edges, `along` the way from root to tip."""
    for name, values in (("Detail", detail), ("Along", along)):
        if values is not None:
            obj.data.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", values)


def soften(obj):
    """Marks a part that finish() shades smoothly everywhere, such as moss."""
    obj.data.attributes.new("Soft", "FLOAT", "POINT").data.foreach_set("value", [1.0] * len(obj.data.vertices))


def paint_detail(obj, pick, material=None):
    """Like paint(), but calls `pick(position, normal, detail, along)`, for one material if given."""
    mesh = obj.data
    mesh.update()
    layer = mesh.color_attributes.get(c.COLOR_LAYER)
    if layer is None:
        c.paint(obj, lambda *_: Vector((0, 0, 0)))
        layer = mesh.color_attributes[c.COLOR_LAYER]
    detail, along = mesh.attributes.get("Detail"), mesh.attributes.get("Along")
    wanted = range(len(mesh.vertices)) if material is None else vertices_of(obj, material)
    for i in wanted:
        vertex = mesh.vertices[i]
        rgb = pick(vertex.co, vertex.normal, detail.data[i].value if detail else 0, along.data[i].value if along else 0)
        layer.data[i].color = (*rgb, 1.0)


def vertices_of(obj, material):
    found = set()
    for polygon in obj.data.polygons:
        slot = obj.material_slots[polygon.material_index].material
        if slot and slot.name == ("Matte", "Glow")[material]:
            found.update(polygon.vertices)
    return sorted(found)


def finish(obj, angle=50, **shade):
    """Smooth shading with flat planes and soft edges, then baked shadows that spare the glow.

    Edges sharper than `angle` stay hard, except inside parts marked with soften().
    """
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    for face in bm.faces:
        face.smooth = True
    soft = bm.verts.layers.float.get("Soft")
    for edge in bm.edges:
        hard = edge.is_manifold and edge.calc_face_angle(0) > math.radians(angle)
        edge.smooth = not hard or bool(soft and all(v[soft] > 0.5 for v in edge.verts))
    bm.to_mesh(mesh)
    bm.free()
    weighted = obj.modifiers.new("Weighted", "WEIGHTED_NORMAL")
    weighted.keep_sharp = True
    c.apply_modifiers(obj)
    lit = vertices_of(obj, GLOW)
    colors = [tuple(mesh.color_attributes[c.COLOR_LAYER].data[i].color) for i in lit]
    c.bake_shade(obj, **shade)
    layer = obj.data.color_attributes[c.COLOR_LAYER]
    for i, rgba in zip(lit, colors):
        layer.data[i].color = rgba
    return obj


def soft_normals(obj, direction):
    """Replaces the normals with `direction(position, normal)`, for thin leaves lit from above."""
    mesh = obj.data
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.update()
    mesh.normals_split_custom_set_from_vertices([direction(v.co, v.normal).normalized() for v in mesh.vertices])


def sweep(points, name="Root", steps=4, sides=12, strands=4, groove=0.3, twist=0.0):
    """A tapering root along control points (x, y, z, radius), ending in a sharp tip.

    `strands` presses grooves into it, so that it reads as strands grown together.
    """
    path = c.smooth_path([Vector(p) for p in points], steps)
    bm = bmesh.new()
    rings, detail, along = [], [], []
    normal = None
    per = sides // strands if strands else sides
    for i, p in enumerate(path[:-1]):
        here = p.to_3d()
        tangent = (path[i + 1].to_3d() - path[max(i - 1, 0)].to_3d()).normalized()
        if normal is None:
            normal = (UP - tangent * UP.dot(tangent)).normalized() if abs(tangent.z) < 0.9 else tangent.orthogonal().normalized()
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        side = tangent.cross(normal)
        t = i / (len(path) - 1)
        ring = []
        for s in range(sides):
            angle = math.tau * s / sides + twist * t
            deep = strands and s % per == 0
            radius = max(p.w, 0.004) * (1 - groove if deep else 1.0)
            ring.append(bm.verts.new(here + (normal * math.cos(angle) + side * math.sin(angle)) * radius))
            detail.append(0.0 if deep else 1.0)
            along.append(t)
        rings.append(ring)
    tip = bm.verts.new(path[-1].to_3d())
    detail.append(1.0)
    along.append(1.0)
    for a, b in zip(rings, rings[1:]):
        for s in range(sides):
            bm.faces.new((a[s], a[(s + 1) % sides], b[(s + 1) % sides], b[s]))
    for s in range(sides):
        bm.faces.new((rings[-1][s], rings[-1][(s + 1) % sides], tip))
    bm.normal_update()
    obj = part(name, bm)
    set_detail(obj, detail, along)
    return obj


def cut_block(size, planes):
    """A convex stone: a box cut by planes given as (azimuth, elevation, distance) in degrees and units."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((*size, 1)))
    for azimuth, elevation, distance in [*planes, (0, -90, 0.16)]:
        a, e = math.radians(azimuth), math.radians(elevation)
        way = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        bmesh.ops.bisect_plane(
            bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=way * distance, plane_no=way, clear_outer=True
        )
        rim = [e for e in bm.edges if e.is_boundary]
        if rim:
            bmesh.ops.holes_fill(bm, edges=rim, sides=0)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.02)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def rounded(co):
    return tuple(round(x, 4) for x in co)


def in_order(bm):
    """Sorts vertices and faces by place. Blender's bevel leaves them in a different order on every run."""
    rank = {v: i for i, v in enumerate(sorted(bm.verts, key=lambda v: rounded(v.co)))}
    bm.verts.sort(key=lambda v: rank[v])
    bm.verts.index_update()
    # Faces also have to start at the same corner, or they are split into triangles differently.
    faces = []
    for face in bm.faces:
        corners = list(face.verts)
        first = min(range(len(corners)), key=lambda i: corners[i].index)
        faces.append((corners[first:] + corners[:first], face.material_index))
    bmesh.ops.delete(bm, geom=list(bm.faces), context="FACES_ONLY")
    for corners, material in sorted(faces, key=lambda f: [v.index for v in f[0]]):
        bm.faces.new(corners).material_index = material
    bm.normal_update()


def chisel(name, bm, bevel=0.05, inset=0.07, sharp=0.35):
    """Softens the edges of a stone and gives each plane a border, so that edges can be painted worn."""
    bm.normal_update()
    edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > sharp]
    worn = bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
    worn = set(worn["faces"])
    # Faces that meet at a flat angle belong to one plane and share one border.
    groups, seen = [], set(worn)
    for face in bm.faces:
        if face in seen:
            continue
        group, queue = [], [face]
        seen.add(face)
        while queue:
            here = queue.pop()
            group.append(here)
            for edge in here.edges:
                for other in edge.link_faces:
                    if other not in seen:
                        seen.add(other)
                        queue.append(other)
        groups.append(group)
    planes = []
    for group in groups:
        inside = set(group)
        rim = sum(e.calc_length() for f in group for e in f.edges if not all(o in inside for o in e.link_faces))
        width = min(inset, 0.9 * sum(f.calc_area() for f in group) / max(rim, 1e-6))
        if width > inset * 0.4:
            bmesh.ops.inset_region(bm, faces=group, thickness=width, depth=0, use_even_offset=True, use_boundary=True)
            planes += group
    inner = {rounded(v.co) for f in planes for v in f.verts}
    in_order(bm)
    detail = [0.0 if rounded(v.co) in inner else 1.0 for v in bm.verts]
    obj = part(name, bm)
    set_detail(obj, detail)
    return obj


def boolean(obj, cutter):
    """Cuts `cutter` out of `obj`. Faces keep the material slot they had in the cutter."""
    modifier = obj.modifiers.new("Cut", "BOOLEAN")
    modifier.operation, modifier.solver, modifier.object = "DIFFERENCE", "EXACT", cutter
    modifier.material_mode = "INDEX"
    c.apply_modifiers(obj)
    bpy.data.objects.remove(cutter)


def add_groove(bm, line, width, depth, place, closed=False, taper=0.35, ground=GLOW):
    """Adds the cutter for one carved stroke. `place(u, v, lift)` puts a drawing onto the stone."""
    line = [Vector(p) for p in line]
    count = len(line)
    rows = []
    for i, p in enumerate(line):
        before = line[(i - 1) % count] if closed or i else p
        after = line[(i + 1) % count] if closed or i < count - 1 else p
        way = (after - before).normalized()
        across = Vector((-way.y, way.x))
        t = i / max(1, count - 1)
        half = width / 2 * (1 if closed else taper + (1 - taper) * math.sin(math.pi * clamp(0.12 + 0.8 * t)) ** 0.7)
        row = []
        for lift, spread in ((-depth, 0.8), (0.12, 1.6)):
            for sign in (-1, 1):
                q = p + across * half * spread * sign
                row.append(bm.verts.new(place(q.x, q.y, lift)))
        rows.append(row)
    pairs = list(zip(rows, rows[1:] + ([rows[0]] if closed else [])))
    for a, b in pairs:
        bm.faces.new((a[0], b[0], b[1], a[1])).material_index = ground
        bm.faces.new((a[2], a[3], b[3], b[2]))
        bm.faces.new((a[0], a[2], b[2], b[0]))
        bm.faces.new((a[1], b[1], b[3], a[3]))
    if not closed:
        for row, order in ((rows[0], (0, 1, 3, 2)), (rows[-1], (0, 2, 3, 1))):
            bm.faces.new([row[i] for i in order])


def carve(obj, strokes, place, width=0.09, depth=0.05, ground=GLOW):
    """Carves strokes into a stone, with glowing or dark ground. A stroke is a list of points or (points, closed)."""
    for i, stroke in enumerate(strokes):
        line, closed = stroke if isinstance(stroke, tuple) else (stroke, False)
        cutter = bmesh.new()
        # Slightly different depths keep crossing strokes from sharing one plane.
        add_groove(cutter, line, width, depth + i * 0.0015, place, closed, ground=ground)
        bmesh.ops.recalc_face_normals(cutter, faces=cutter.faces)
        boolean(obj, part("Cutter", cutter))


def split_materials(obj):
    """Gives the glow its own vertices, so that its colour does not run into the stone."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    rim = [e for e in bm.edges if len({f.material_index == GLOW for f in e.link_faces}) > 1]
    bmesh.ops.split_edges(bm, edges=rim)
    bm.to_mesh(obj.data)
    bm.free()


def resize(obj, factor):
    obj.data.transform(Matrix.Scale(factor, 4))
    return obj


def drop_below(obj, z):
    """Removes faces that lie completely below `z`, where nobody sees them."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    hidden = [f for f in bm.faces if all(v.co.z < z for v in f.verts)]
    bmesh.ops.delete(bm, geom=hidden, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()


def moss_cushion(target, center, size, seed, thick=0.05, segments=12, rings=3, drip=0.16, lobes=0.4):
    """A cushion of moss that lies on `target` and hangs over its edges."""
    mesh = target.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
    rnd = c.rng(seed)
    down = Vector((0, 0, -1))

    def ground(x, y):
        hit = tree.ray_cast(Vector((x, y, 10)), down)
        return hit[0]

    # The centre may lie over a gap, so take the nearest stone around it.
    tries = [(center[0] + math.cos(i) * i * 0.012, center[1] + math.sin(i) * i * 0.012) for i in range(30)]
    center = next((spot for spot in tries if ground(*spot)), center)
    top = ground(*center)
    if top is None:
        raise ValueError(f"No stone below the moss at {center}")
    bm = bmesh.new()
    middle = bm.verts.new(top + UP * thick * 1.25)
    detail, rows = [1.0], []
    reach = [size * (1 - lobes * rnd.random()) for _ in range(segments)]
    last = [(top, False)] * segments
    for ring in range(1, rings + 1):
        row = []
        for s in range(segments):
            angle = math.tau * (s + 0.3 * (ring % 2)) / segments
            before, hanging = last[s]
            r = reach[s] * ring / rings
            spot = ground(center[0] + math.cos(angle) * r, center[1] + math.sin(angle) * r)
            if spot and spot.z > before.z + 0.3 * size / rings + 0.03:
                spot = Vector((spot.x, spot.y, before.z))  # a wall: stay at its foot
            if hanging or spot is None or spot.z < before.z - 0.7 * size / rings - 0.05:
                out = Vector((math.cos(angle), math.sin(angle), 0))
                spot = before + out * (0.035 if not hanging else 0.01) - UP * drip * (0.4 + 0.8 * rnd.random())
                hanging = True
            last[s] = (spot, hanging)
            lift = -0.025 if ring == rings else thick * (1.1 - 0.5 * (ring / rings) ** 2) * (0.75 + 0.5 * rnd.random())
            row.append(bm.verts.new(spot + UP * (lift if not hanging or ring < rings else -0.01)))
            detail.append(1 - ring / rings)
        rows.append(row)
    for s in range(segments):
        bm.faces.new((middle, rows[0][s], rows[0][(s + 1) % segments]))
        for a, b in zip(rows, rows[1:]):
            bm.faces.new((a[s], b[s], b[(s + 1) % segments], a[(s + 1) % segments]))
    bm.normal_update()
    obj = part("Moss", bm)
    set_detail(obj, detail)
    soften(obj)
    paint_detail(obj, moss_color(seed))
    return obj


# --- Colours ---------------------------------------------------------------


def moss_color(seed):
    dark, moss, light = tint("leaf_dark"), tint("moss"), tint("leaf_light")

    def pick(co, normal, detail, along):
        rgb = c.mix(dark, moss, 0.35 + 0.9 * detail + 0.25 * grain(co, 5, seed))
        return c.mix(rgb, light, 0.55 * detail * clamp(normal.z) * (0.7 + 0.6 * grain(co, 3, seed + 1)))

    return pick


def stone_color(seed, tone=0.0, height=1.0, glow=None):
    dark, stone, light, violet = tint("stone_dark"), tint("stone"), tint("stone_light"), tint("bark_light")

    def pick(co, normal, detail, along):
        rise = clamp(co.z / height)
        up = clamp(normal.z * 0.5 + 0.5)
        rgb = c.mix(dark, stone, 0.15 + 0.55 * rise + 0.5 * up + 0.35 * grain(co, 1.7, seed) + tone)
        rgb = c.mix(rgb, violet, 0.3 * clamp(0.5 - normal.z) + 0.15 * clamp(grain(co, 1.1, seed + 4)))
        rgb = c.mix(rgb, light, detail * (0.42 + 0.5 * up) * (0.65 + 0.35 * rise))
        rgb = c.mix(rgb, tint("moss"), clamp(0.5 - rise * 1.3) * (0.8 + 0.5 * grain(co, 2, seed + 2)))
        return rgb if glow is None else glow(co, normal, rgb)

    return pick


def bark_color(seed, inward=0.0, moss=0.0):
    dark, bark, light = tint("bark_dark"), tint("bark"), tint("bark_light")
    teal, green = tint("#2c8a76"), tint("moss")

    def pick(co, normal, detail, along):
        rgb = c.mix(dark, bark, 0.15 + 0.85 * detail)
        rgb = c.mix(rgb, light, detail * clamp(0.3 + 0.45 * normal.z + 0.45 * grain(co, 2.2, seed)))
        flat = Vector((co.x, co.y, 0))
        if inward and flat.length > 0.01:
            facing = clamp(-normal.dot(flat.normalized()))
            rgb = c.mix(rgb, teal, inward * facing * (0.35 + 0.65 * detail))
        if moss:
            rgb = c.mix(rgb, green, moss * clamp(normal.z * 1.4 - 0.2) * clamp(1.1 - co.z) * clamp(0.6 + grain(co, 3, seed)))
        return rgb

    return pick


def glow_color(core=0.2, seed=0):
    mint, cream = tint("witchlight"), tint("witchlight_core")
    return lambda co, normal, detail, along: c.mix(mint, cream, core * clamp(0.5 + 0.9 * grain(co, 2.5, seed)))


def paint_carved(obj, stone):
    """Paints carved stone: the glow, light on the walls of the grooves, and the stone itself."""
    split_materials(obj)
    mesh = obj.data
    lit = {rounded(mesh.vertices[i].co) for i in vertices_of(obj, GLOW)}
    mint = tint("witchlight")

    def matte(co, normal, detail, along):
        rgb = stone(co, normal, detail, along)
        return c.mix(rgb, mint, 0.55) if rounded(co) in lit else rgb

    paint_detail(obj, matte, MATTE)
    paint_detail(obj, glow_color(), GLOW)
    layer = mesh.color_attributes[c.COLOR_LAYER]
    for polygon in mesh.polygons:
        if polygon.material_index == CRACK:
            polygon.material_index = MATTE
            for i in polygon.vertices:
                layer.data[i].color = (*tint("#0f1018"), 1.0)


# --- Signs -----------------------------------------------------------------


def arc(cx, cy, radius, start, end, count=7):
    """An arc in degrees."""
    angles = [math.radians(start + (end - start) * i / (count - 1)) for i in range(count)]
    return [(cx + math.cos(a) * radius, cy + math.sin(a) * radius) for a in angles]


def curve(*points, steps=3):
    return [(p.x, p.y) for p in c.smooth_path([(x, y, 0) for x, y in points], steps)]


# The signs of the glade, drawn within about -0.5 to 0.5. They are invented, not historical runes.
SIGNS = {
    "flame": [
        curve((0.05, 0.55), (-0.3, 0.0), (-0.22, -0.42), (0.1, -0.5), (0.34, -0.2), (0.2, 0.12)),
        curve((0.05, 0.12), (-0.02, -0.08), (0.06, -0.26), steps=2),
    ],
    "moon": [arc(0.08, 0, 0.45, 55, 305, 9), arc(0.14, 0, 0.12, 100, 330, 5)],
    "eye": [arc(0, -0.32, 0.62, 33, 147, 6), arc(0, 0.32, 0.62, 213, 327, 6), [(0, 0.16), (0, -0.16)]],
    "sprout": [
        curve((0, -0.55), (0.05, -0.1), (0, 0.2)),
        curve((0.02, -0.08), (0.36, 0.1), (0.3, 0.5)),
        curve((0.02, -0.25), (-0.36, -0.05), (-0.34, 0.38)),
    ],
    "claw": [
        curve((-0.42, 0.42), (-0.22, 0.0), (-0.34, -0.45)),
        curve((-0.06, 0.52), (0.12, 0.0), (0.0, -0.52)),
        curve((0.3, 0.42), (0.44, 0.0), (0.32, -0.4)),
    ],
    "spiral": [[(math.cos(a) * r, math.sin(a) * r) for a, r in ((0.7 * i, 0.08 + 0.037 * i) for i in range(13))]],
    "tide": [
        curve((-0.5, 0.12), (-0.22, 0.34), (0.08, 0.14), (0.45, 0.36)),
        curve((-0.45, -0.28), (-0.12, -0.08), (0.2, -0.28), (0.5, -0.06)),
    ],
    "horns": [curve((-0.42, 0.5), (-0.4, 0.05), (0, -0.12), (0.4, 0.05), (0.42, 0.5)), [(0, -0.1), (0, -0.55)]],
}


def sign(name, size, tall=1.0):
    result = []
    for stroke in SIGNS[name]:
        line, closed = stroke if isinstance(stroke, tuple) else (stroke, False)
        result.append(([(x * size, y * size * tall) for x, y in line], closed))
    return result


def crack(rnd, start, end, bends=4, rough=0.06):
    """A jagged line from start to end."""
    a, b = Vector(start), Vector(end)
    across = (b - a).normalized().orthogonal()
    line = [a.lerp(b, i / bends) + across * rough * rnd.uniform(0.5, 1) * (1 if i % 2 else -1) for i in range(1, bends)]
    return [a, *line, b]


# --- Altar -----------------------------------------------------------------


def paving(name, outline, top, lean=(0, 0), base=-0.12, bevel=0.045, inset=0.07):
    """A flat stone with the given outline. Returns it with `height(x, y)` of its upper side."""
    middle = sum((Vector(p) for p in outline), Vector((0, 0))) / len(outline)

    def height(x, y):
        return top + (x - middle.x) * lean[0] + (y - middle.y) * lean[1]

    bm = bmesh.new()
    upper = [bm.verts.new((x, y, height(x, y))) for x, y in outline]
    lower = []
    for x, y in outline:
        out = (Vector((x, y)) - middle) * 1.03 + middle
        lower.append(bm.verts.new((out.x, out.y, base)))
    bm.faces.new(upper)
    bm.faces.new(list(reversed(lower)))
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        bm.faces.new((lower[i], lower[j], upper[j], upper[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return chisel(name, bm, bevel, inset), height


def ring_outline(rnd, r0, r1, a0, a1, gap=0.05, arcs=2, rough=0.05, chips=0.5):
    """The outline of one stone in a ring of paving."""
    outer = [(r1 + rnd.uniform(-rough, rough), a0 + (a1 - a0) * i / arcs) for i in range(arcs + 1)]
    inner = [(r0 + rnd.uniform(-rough, rough) * 0.4, a1 + (a0 - a1) * i / 2) for i in range(3)]
    points = []
    for r, a in outer + inner:
        way = clamp((a - (a0 + a1) / 2) / ((a1 - a0) / 2), -1, 1)
        points.append(polar(r, a - way * gap / 2 / r).to_2d())
    # Some outer corners are chipped off.
    chipped = []
    for i, p in enumerate(points):
        if i in (0, arcs) and rnd.random() < chips:
            size = rnd.uniform(0.1, 0.2)
            before, after = points[i - 1] - p, points[(i + 1) % len(points)] - p
            chipped += [p + before.normalized() * size, p + after.normalized() * size * rnd.uniform(0.6, 1.4)]
        else:
            chipped.append(p)
    return chipped


def claw(azimuth, height, rnd, swirl=0.5, thick=1.0, close=1.0):
    """One root of the altar: it grips the ground, swells outwards and hooks in over the middle."""
    k = height / 2.6
    shape = [
        (2.60, -0.60, -0.14, 0.50),
        (2.50, 0.02, -0.05, 0.42),
        (2.36, 0.58 * k + 0.06, 0.06, 0.30),
        (2.47, 1.12 * k, 0.05, 0.285),
        (2.20, 1.70 * k, 0.22, 0.215),
        (1.84, 2.22 * k, 0.32, 0.195),
        (1.34, 2.50 * k, 0.58, 0.12),
        (close + 0.03, 2.40 * k, 0.84, 0.068),
        (close + 0.02, 2.10 * k, 1.0, 0.01),
    ]
    a = math.radians(azimuth)
    points = []
    for r, z, turn, radius in shape:
        spot = polar(r + rnd.uniform(-0.05, 0.05), a + turn * swirl, z)
        points.append(Vector((*spot, radius * thick)))
    return points


def climber(path, thick, start, end, phase, turns=0.9):
    """A thinner root that winds around another one and then curls away from it."""
    points = []
    last = len(path) - 1
    for i in range(6):
        t = start + (end - start) * i / 5
        k = min(int(t * last), last - 1)
        here = path[k].lerp(path[k + 1], t * last - k)
        tangent = (path[k + 1] - path[k]).to_3d().normalized()
        out = Vector((here.x, here.y, 0)).normalized()
        out = (out - tangent * out.dot(tangent)).normalized()
        out.rotate(Matrix.Rotation(phase + turns * math.tau * i / 5, 3, tangent))
        points.append(Vector((*(here.to_3d() + out * here.w * 0.86), thick * (1 - 0.09 * i))))
    foot = points[-1].to_3d()
    away = (out + tangent * 0.6).normalized()
    size = thick * 2.6
    points.append(Vector((*(foot + away * size + tangent * size * 0.3), thick * 0.5)))
    points.append(Vector((*(foot + away * size * 1.5 + tangent * size * 0.9 + UP * size * 0.6), 0.01)))
    return points


def sap(root, path, start, end, width):
    """A glowing line on the side of a root that faces the flame."""
    mesh = root.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
    last = len(path) - 1
    points = []
    count = 14
    for i in range(count + 1):
        t = start + (end - start) * i / count
        k = min(int(t * last), last - 1)
        here = path[k].lerp(path[k + 1], t * last - k).to_3d()
        tangent = (path[k + 1] - path[k]).to_3d().normalized()
        inward = Vector((-here.x, -here.y, 0)).normalized()
        inward = (inward - tangent * inward.dot(tangent)).normalized()
        inward.rotate(Matrix.Rotation(0.35 * math.sin(i * 0.9), 3, tangent))
        hit = tree.ray_cast(here + inward, -inward)[0] or here
        points.append(Vector((*(hit + inward * 0.012), width * math.sin(math.pi * (0.08 + 0.92 * i / count)) ** 0.6)))
    points = [points[0], *((a + b * 2 + d) / 4 for a, b, d in zip(points, points[1:], points[2:])), points[-1]]
    line = sweep(points, "Sap", steps=1, sides=4, strands=0)
    soften(line)
    for polygon in line.data.polygons:
        polygon.material_index = GLOW
    deep, mint = tint("#1e8f78"), tint("witchlight")
    paint_detail(line, lambda co, n, d, t: c.mix(deep, mint, 1.3 * math.sin(math.pi * t)))
    return line


def altar():
    rnd = c.rng(11)
    parts, stones = [], []

    def shine(co, normal, rgb):
        near = clamp(1.25 - co.to_2d().length / 1.9)
        return c.mix(rgb, tint("#3a8f7e"), 0.35 * near * clamp(normal.z))

    # Dark bedding, seen through the gaps between the stones.
    bed = bmesh.new()
    bmesh.ops.create_circle(bed, cap_ends=True, segments=18, radius=2.25, matrix=Matrix.Translation((0, 0, 0.1)))
    bed = part("Bed", bed)
    paint_detail(bed, lambda co, *_: c.mix(tint("#15161f"), tint("leaf_dark"), co.length / 2.4))
    parts.append(bed)

    # The heart stone with three strokes that turn the way the roots do.
    outline = [polar(0.98 + rnd.uniform(-0.03, 0.03), math.tau * i / 14).to_2d() for i in range(14)]
    heart, level = paving("Heart", outline, 0.48)

    def on_heart(u, v, lift):
        return Vector((u, v, level(u, v) + lift))

    swirl = []
    for i in range(3):
        turn = math.tau * i / 3 + 0.4
        swirl.append([polar(0.1 + 0.065 * s, turn + 0.32 * s).to_2d() for s in range(7)])
    ring = ([polar(0.74, math.tau * i / 22).to_2d() for i in range(22)], True)
    carve(heart, [*swirl, ring], on_heart, width=0.09)
    carve(heart, [crack(rnd, polar(1.15, 5.2).to_2d(), polar(0.3, 5.0).to_2d(), 5, 0.05)], on_heart, 0.045, 0.12, CRACK)
    paint_carved(heart, stone_color(1, 0.1, 0.5, shine))
    stones.append(heart)

    # The inner ring: eight stones, each with one sign. Two have cracked.
    names = ["flame", "moon", "claw", "eye", "sprout", "spiral", "tide", "horns"]
    edges = [math.tau * i / 8 + rnd.uniform(-0.07, 0.07) + 0.18 for i in range(8)]
    for i, a0 in enumerate(edges):
        a1 = edges[(i + 1) % 8] + (math.tau if i == 7 else 0)
        outline = ring_outline(rnd, 1.05, 1.78, a0, a1, rough=0.035, chips=0.4)
        lean = (rnd.uniform(-0.07, 0.07), rnd.uniform(-0.07, 0.07))
        stone, level = paving("Ring", outline, 0.36 + rnd.uniform(-0.04, 0.04), lean)
        middle = (a0 + a1) / 2
        out, along = polar(1, middle), polar(1, middle + math.pi / 2)

        def place(u, v, lift, out=out, along=along, level=level):
            spot = out * (1.42 - v) + along * u
            return Vector((spot.x, spot.y, level(spot.x, spot.y) + lift))

        carve(stone, sign(names[i], 0.54), place, width=0.09)
        if i in (0, 3, 6):
            side = rnd.choice((-1, 1))
            carve(stone, [crack(rnd, (side * 0.32, -0.5), (side * 0.36, 0.5), 4, 0.05)], place, 0.05, 0.2, CRACK)
        paint_carved(stone, stone_color(20 + i, rnd.uniform(-0.15, 0.18), 0.45, shine))
        stones.append(stone)

    # The outer ring is older and broken: stones sag, and two gave way to the roots.
    count = 13
    for i in range(count):
        if i in (4, 10):
            continue
        a0, a1 = math.tau * i / count + 0.05, math.tau * (i + 1) / count + 0.05
        sag = rnd.uniform(0.0, 0.1)
        outline = ring_outline(rnd, 1.84, 2.42 + rnd.uniform(-0.14, 0.08), a0, a1, arcs=1, rough=0.06, chips=0.7)
        out = polar(1, (a0 + a1) / 2)
        stone, _ = paving("Rim", outline, 0.23 - sag * 0.6, (-out.x * sag * 1.8, -out.y * sag * 1.8))
        paint_detail(stone, stone_color(40 + i, rnd.uniform(-0.25, 0.08), 0.4, shine))
        stones.append(stone)

    # Roots: left and right like two hands, high behind the flame and low in front of it.
    claws = [
        # azimuth, height, thickness, climbing roots as (start, end, phase, thickness)
        (190, 2.6, 1.0, [(0.03, 0.5, 2.4, 0.13)]),
        (-10, 2.4, 0.96, [(0.03, 0.5, 3.9, 0.125)]),
        (138, 2.35, 0.85, []),
        (40, 2.0, 0.78, []),
        (-64, 1.0, 0.6, []),
        (242, 1.25, 0.66, []),
    ]
    for i, (azimuth, height, thick, climbers) in enumerate(claws):
        points = claw(azimuth, height, rnd, thick=thick)
        steps = 3 if height > 1.5 else 2
        strands = 4 if thick > 0.8 else 3
        root = sweep(points, "Claw", steps=steps, sides=3 * strands, strands=strands, groove=0.3, twist=2.6)
        soften(root)
        paint_detail(root, bark_color(i, inward=0.6, moss=0.8))
        drop_below(root, -0.06)
        parts.append(root)
        path = c.smooth_path(points, 4)
        if thick > 0.7:
            parts.append(sap(root, path, 0.2, 0.88, 0.045 * thick))
        for start, end, phase, width in climbers:
            vine = sweep(climber(path, width, start, end, phase), "Climber", steps=2, sides=6, strands=0)
            soften(vine)
            paint_detail(vine, bark_color(i + 20, inward=0.5, moss=0.5))
            parts.append(vine)
        a = math.radians(azimuth)
        # Toes that hold on to the ground and to the stones.
        for turn, reach in ((-0.3, 3.05), (0.24, 3.15), (0.12, 1.62))[: 3 if climbers else 2]:
            bend = rnd.uniform(-0.05, 0.05)
            if reach < 2:
                toe = [(2.5, 0.0, 0.5, 0.2), (2.24, 0.3, 0.4, 0.17), (2.02, 1.1, 0.27, 0.125), (1.82, 0.8, 0.35, 0.085), (reach, 1.4, 0.3, 0.012)]
            else:
                toe = [(2.42, 0.1, 0.42, 0.26), (2.58, 0.5, 0.2, 0.22), (2.72, 1.2, 0.07, 0.15), (2.92, 1.25, 0.05, 0.095), (reach, 1.9, -0.05, 0.012)]
            low = min(1.0, 0.25 + thick) if reach > 2 else 1.0
            toe = [(*polar(r, a + turn * k + bend * j, z * low), w * thick) for j, (r, k, z, w) in enumerate(toe)]
            toe = sweep(toe, "Toe", steps=2, sides=6, strands=3, groove=0.2, twist=1.2)
            soften(toe)
            drop_below(toe, -0.02)
            paint_detail(toe, bark_color(i + 10, inward=0.3, moss=0.9))
            parts.append(toe)

    whole = c.join(stones, "Stones")
    drop_below(whole, 0.0)
    # Moss creeps in from the outside, around the roots.
    for degrees, r, size, seed in ((168, 2.16, 0.5, 3), (18, 2.2, 0.46, 4), (263, 2.22, 0.5, 5), (213, 2.2, 0.48, 6), (72, 2.16, 0.44, 7), (326, 2.16, 0.44, 8)):
        spot = polar(r, math.radians(degrees))
        parts.append(moss_cushion(whole, (spot.x, spot.y), size, seed, thick=0.04, segments=10, rings=2, drip=0.12))
    return finish(c.join([whole, *parts], "altar"), strength=0.7, distance=0.9)


# --- Stones ----------------------------------------------------------------


def rune_stone(name, bm, frame, glyph, seed, height, moss, bevel=0.06, inset=0.09, width=0.13, cracks=(), extra=(), size=1.0):
    """A menhir with one carved sign. `frame` is (middle, right, up) of the sign on its face."""
    stone = chisel(name, bm, bevel, inset)
    mesh = stone.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
    middle, right, up = (Vector(v) for v in frame)
    outward = right.cross(up).normalized()

    # The sign lies in one plane that follows the face of the stone.
    def touch(u, v):
        start = middle + right * u + up * v
        return tree.ray_cast(start + outward * 2, -outward)[0] or start

    reach = 0.25
    slope_u = (touch(reach, 0) - touch(-reach, 0)) / (2 * reach)
    slope_v = (touch(0, reach) - touch(0, -reach)) / (2 * reach)
    heart, outward = touch(0, 0), slope_u.cross(slope_v).normalized()

    def place(u, v, lift):
        return heart + slope_u * u + slope_v * v + outward * lift

    carve(stone, glyph, place, width=width, depth=0.06)
    if cracks:
        carve(stone, cracks, place, width=0.06, depth=0.09, ground=CRACK)
    drop_below(stone, 0.0)
    paint_carved(stone, stone_color(seed, 0.05, height))
    stone = c.join([stone, *extra], name)
    cushions = [moss_cushion(stone, *cushion) for cushion in moss]
    return finish(resize(c.join([stone, *cushions], name), size), strength=0.65, distance=0.8)


def lean(bm, degrees, azimuth):
    axis = polar(1, math.radians(azimuth + 90))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(degrees), 3, axis))
    bm.normal_update()


def chip(bm, spot, size, turn):
    """Breaks a piece out of a stone: whatever lies in a box at `spot`, turned by degrees around X, Y and Z."""
    stone = part("Stone", bm)
    box = bmesh.new()
    turned = Euler([math.radians(t) for t in turn]).to_matrix().to_4x4()
    bmesh.ops.create_cube(box, size=1.0, matrix=Matrix.Translation(spot) @ turned @ Matrix.Diagonal((*size, 1)))
    boolean(stone, part("Chip", box))
    result = bmesh.new()
    result.from_mesh(stone.data)
    bpy.data.objects.remove(stone)
    bmesh.ops.dissolve_limit(result, angle_limit=0.02, verts=result.verts, edges=result.edges)
    result.normal_update()
    return result


def standing_stone_a():
    # Broad shoulders on a narrow foot, with a broken, slanting top.
    bm = cut_block(
        (1.5, 0.74, 5.2),
        [
            (12, 52, 1.72), (172, 38, 1.86), (268, 60, 1.98), (85, 66, 2.1),
            (-90, 7, 0.5), (90, 7, 0.5), (0, -9, 0.52), (180, -8, 0.54), (0, 14, 0.8), (180, 9, 0.8),
            (-48, -3, 0.55), (228, 2, 0.6), (138, 0, 0.6),
        ],
    )
    bm = chip(bm, (0.74, 0, 1.62), (0.5, 2.0, 0.44), (0, 24, 0))
    lean(bm, 8, 70)
    foot = boulder((0.62, 0.52, 0.8), [(-75, 48, 0.28), (75, 40, 0.27), (185, 30, 0.27)], (0.52, -0.36, 0), 20, 13, 0.1, 0.035, 0.05, 0.4)
    return rune_stone(
        "standing_stone_a", bm, ((0.02, -0.3, 1.13), (1, 0, 0), (0, 0.15, 1)), sign("eye", 0.74, 1.25), 3, 2.0,
        [((-0.1, 0.34), 0.4, 5, 0.075, 11, 3, 0.22)],
        cracks=[[(0.3, 0.78), (0.18, 0.56), (0.32, 0.44), (0.24, 0.28)]], extra=[foot],
    )


def standing_stone_b():
    # A tall splinter, turned around itself and broken off at a sharp angle.
    bm = cut_block(
        (0.98, 0.74, 6.0),
        [
            (200, 40, 1.84), (-75, 62, 2.4), (10, 30, 1.55),
            (-90, 9, 0.47), (90, 8, 0.46), (0, 7, 0.54), (180, 5, 0.52),
            (-46, 3, 0.47), (226, 5, 0.5), (134, 4, 0.46), (44, 4, 0.5),
        ],
    )
    bm = chip(bm, (-0.62, 0.0, 1.62), (0.46, 1.4, 0.3), (0, 24, -8))
    for v in bm.verts:
        v.co = Matrix.Rotation(math.radians(14) * clamp(v.co.z / 2, 0, 1.4), 3, "Z") @ v.co
    lean(bm, 11, 15)
    foot = boulder((0.62, 0.56, 0.9), [(60, 55, 0.32), (-80, 40, 0.31), (190, 35, 0.3)], (-0.44, -0.2, 0), -10, 14, 0.08, 0.035, 0.05, 0.45)
    return rune_stone(
        "standing_stone_b", bm, ((0.22, -0.3, 1.02), (1, 0.12, 0), (0.17, 0.12, 1)), sign("flame", 0.74, 1.2), 8, 2.3,
        [((0.5, 0.1), 0.26, 9, 0.06, 10, 2, 0.22), ((-0.46, -0.14), 0.2, 4, 0.05, 8, 2, 0.12)],
        bevel=0.05, inset=0.075, width=0.115, cracks=[[(0.12, 0.66), (0.02, 0.8), (0.12, 0.96), (0.04, 1.1)]], extra=[foot], size=0.93,
    )


def boulder(size, planes, spot=(0, 0, 0), turn=0.0, seed=0, tone=0.0, bevel=0.05, inset=0.08, height=1.0):
    bm = cut_block(size, planes)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(turn), 3, "Z"))
    bmesh.ops.translate(bm, verts=bm.verts, vec=spot)
    stone = chisel("Boulder", bm, bevel, inset)
    drop_below(stone, 0.0)
    paint_detail(stone, stone_color(seed, tone, height))
    return stone


def rock_a():
    big = boulder(
        (1.5, 1.2, 2.0),
        [(100, 66, 0.86), (-70, 38, 0.74), (190, 30, 0.72), (20, 24, 0.7), (-110, 8, 0.56), (-35, 10, 0.64), (60, 14, 0.62), (140, 12, 0.6)],
        seed=1, height=0.95,
    )
    small = boulder(
        (0.7, 0.6, 1.0), [(60, 55, 0.36), (-80, 40, 0.34), (190, 35, 0.32), (0, 15, 0.3)], (0.62, -0.42, 0.02), 25, 2, 0.1, 0.035, 0.06, 0.45
    )
    moss = moss_cushion(big, (-0.12, 0.14), 0.56, 3, 0.075, 11, 3, 0.2)
    return finish(resize(c.join([big, small, moss], "rock_a"), 0.89), strength=0.65, distance=0.6)


def rock_b():
    big = boulder(
        (1.1, 1.0, 3.2),
        [(70, 50, 1.22), (-100, 62, 1.3), (190, 34, 0.9), (-20, 22, 0.66), (-90, 12, 0.5), (240, 10, 0.52), (130, 10, 0.52), (40, 10, 0.54), (0, 4, 0.5)],
        seed=5, height=1.35,
    )
    slab = boulder(
        (0.6, 0.9, 1.6), [(180, 40, 0.48), (0, 30, 0.42), (-90, 25, 0.5), (90, 30, 0.5)], (-0.52, -0.12, 0), 15, 6, 0.08, 0.04, 0.06, 0.7
    )
    moss = moss_cushion(big, (0.02, 0.1), 0.44, 8, 0.075, 10, 3, 0.26)
    return finish(c.join([big, slab, moss], "rock_b"), strength=0.65, distance=0.6)


def rock_c():
    stones = [
        boulder((0.8, 0.72, 1.2), [(80, 60, 0.5), (-90, 42, 0.46), (180, 30, 0.42), (10, 28, 0.4), (-45, 10, 0.4)], (-0.28, 0.12, 0), 10, 9, 0.0, 0.04, 0.065, 0.55),
        boulder((0.6, 0.55, 0.9), [(-100, 55, 0.36), (60, 40, 0.34), (200, 30, 0.31), (-20, 20, 0.3)], (0.4, 0.14, 0), 40, 10, 0.12, 0.035, 0.055, 0.4),
        boulder((0.42, 0.4, 0.6), [(-60, 55, 0.24), (110, 40, 0.23), (200, 25, 0.2)], (0.12, -0.38, 0), 75, 11, 0.05, 0.03, 0.045, 0.3),
    ]
    moss = moss_cushion(stones[0], (-0.27, 0.16), 0.36, 12, 0.06, 9, 2, 0.16)
    return finish(c.join([*stones, moss], "rock_c"), strength=0.65, distance=0.5)


# --- Stump -----------------------------------------------------------------


def stump_a():
    rnd = c.rng(4)
    segments = 24
    roots = [(24, 0.95), (100, 0.8), (168, 1.0), (236, 0.9), (306, 1.0)]
    # Broken off: peaks and notches as (degrees, height), with one tall splinter at the back.
    teeth = [(0, 0.66), (22, 0.52), (45, 0.74), (60, 0.62), (100, 1.02), (120, 0.8), (142, 0.94), (165, 0.6), (195, 0.7),
             (218, 0.48), (240, 0.58), (270, 0.46), (292, 0.56), (322, 0.47), (360, 0.66)]

    def around(s):
        return math.tau * s / segments

    def top(s):
        d = 360 * s / segments
        (d0, h0), (d1, h1) = next((a, b) for a, b in zip(teeth, teeth[1:]) if a[0] <= d <= b[0])
        return h0 + (h1 - h0) * (d - d0) / (d1 - d0)

    def flare(a):
        return max(math.exp(-(((a - math.radians(d) + math.pi) % math.tau - math.pi) / 0.32) ** 2) for d, _ in roots)

    bm = bmesh.new()
    rows, detail = [], []

    def row(radius, height, mark):
        rows.append([bm.verts.new(polar(radius(s), around(s), height(s))) for s in range(segments)])
        detail.extend(mark(s) for s in range(segments))

    def bark(s, lift):
        return 0.43 + (0.02 if s % 3 else -0.03) + 0.03 * math.sin(3 * around(s) + 1) + lift * (0.05 + 0.24 * flare(around(s)))

    for share, lift in ((None, 1.15), (0.12, 0.7), (0.34, 0.27), (0.68, 0.04), (1.0, 0.0)):
        row(
            lambda s: bark(s, lift),
            lambda s: -0.08 if share is None else share * top(s),
            lambda s: 1.0 if s % 3 else 0.0,
        )
    row(lambda s: bark(s, 0) - 0.08, lambda s: top(s) - 0.02, lambda s: 2.0)
    floor = 0.4
    bands = 5
    for band in range(bands):
        share = 1 - band / bands
        row(
            lambda s: 0.34 * share * (1 + 0.05 * math.sin(2 * around(s))),
            lambda s: floor + 0.03 * math.sin(around(s) + 2) * share,
            lambda s: 3.0 + band % 2,
        )
    middle = bm.verts.new((0, 0, floor))
    detail.append(3.0)
    for a, b in zip(rows, rows[1:]):
        for s in range(segments):
            bm.faces.new((a[s], a[(s + 1) % segments], b[(s + 1) % segments], b[s]))
    for s in range(segments):
        bm.faces.new((rows[-1][s], rows[-1][(s + 1) % segments], middle))
    bm.normal_update()
    trunk = part("Trunk", bm)
    set_detail(trunk, detail)
    bark_paint = bark_color(2, moss=0.9)
    wood, ring = tint("#c2a27c"), tint("#6b4a50")

    def pick(co, normal, mark, along):
        if mark >= 3:
            return c.mix(wood, ring, mark - 3) * (1.0 + 0.2 * grain(co, 6, 1))
        if mark == 2:
            return wood * (1.1 + 0.3 * grain(co, 7))
        rgb = bark_paint(co, normal, mark, along)
        return c.mix(rgb, tint("bark_light"), (0.3 + 0.5 * mark) * clamp(co.z * 1.8 - 0.3))

    paint_detail(trunk, pick)
    parts = [trunk]
    for degrees, reach in roots:
        a = math.radians(degrees)
        bend = rnd.uniform(-0.3, 0.3)
        toe = [
            (*polar(0.32, a, 0.27), 0.12),
            (*polar(0.58, a + bend * 0.2, 0.12), 0.12),
            (*polar(0.6 + 0.2 * reach, a + bend * 0.7, 0.05), 0.075),
            (*polar(0.52 + 0.45 * reach, a + bend * 1.2, -0.06), 0.015),
        ]
        toe = sweep(toe, "Toe", steps=2, sides=6, strands=3, groove=0.2, twist=0.8)
        soften(toe)
        paint_detail(toe, bark_color(3, moss=0.9))
        parts.append(toe)
    for degrees, z, size in ((262, 0.3, 0.17), (281, 0.18, 0.13), (247, 0.16, 0.1)):
        parts.append(shelf_fungus(polar(0.44, math.radians(degrees), z), math.radians(degrees), size))
    return finish(c.join(parts, "stump_a"), angle=60, strength=0.6, distance=0.5)


def shelf_fungus(spot, angle, size):
    """A half-round fungus on bark, with a glowing rim."""
    bm = bmesh.new()
    count = 7

    def rim(reach, z):
        turns = [math.pi * (i / (count - 1) - 0.5) for i in range(count)]
        return [bm.verts.new(spot + polar(math.cos(t) * reach, angle) + polar(math.sin(t) * reach, angle + math.pi / 2) + UP * z) for t in turns]

    back = bm.verts.new(spot - polar(0.03, angle) + UP * size * 0.35)
    under = bm.verts.new(spot - polar(0.03, angle) - UP * size * 0.35)
    upper, lip, edge = rim(size * 0.92, size * 0.12), rim(size * 0.92, size * 0.12), rim(size * 1.06, 0.0)
    for i in range(count - 1):
        bm.faces.new((back, upper[i], upper[i + 1]))
        bm.faces.new((lip[i], edge[i], edge[i + 1], lip[i + 1])).material_index = GLOW
        bm.faces.new((under, edge[i + 1], edge[i])).material_index = GLOW
    bm.normal_update()
    obj = part("Shelf", bm)
    paint_detail(obj, lambda co, *_: c.mix(tint("#b274a4"), tint("cap"), (co - spot).length / size), MATTE)
    paint_detail(obj, lambda *_: tint("witchlight"), GLOW)
    return obj


# --- Mushrooms -------------------------------------------------------------

POINTED = [(0.16, 0.86), (0.4, 0.5), (0.72, 0.16), (1.0, 0.0)]
ROUND = [(0.36, 0.92), (0.7, 0.68), (0.93, 0.34), (1.0, 0.02)]


def mushroom(spot, height, cap, profile, tall, bend, rnd, sides=12, spots=4, tilt=0.35):
    """One mushroom: a curved stem, a violet cap with a glowing lip and gills, and glowing spots."""
    base = Vector((*spot, -0.04))
    way = polar(1, math.radians(bend[0]))
    side = polar(1, math.radians(bend[0] + 90))
    head = base + way * bend[1] + UP * height
    stem_width = 0.17 * cap + 0.018
    stem = [
        (*base, stem_width * 1.5),
        (*(base + way * bend[1] * -0.12 + side * 0.02 + UP * height * 0.35), stem_width * 0.95),
        (*(base + way * bend[1] * 0.4 + UP * height * 0.75), stem_width * 0.8),
        (*(head + UP * 0.03), stem_width * 0.9),
    ]
    stem = sweep(stem, "Stem", steps=2, sides=6, strands=0)
    pale, deep, mint = tint("bone"), tint("bark_light"), tint("witchlight")

    def stem_paint(co, normal, detail, along):
        rgb = c.mix(deep, pale, 0.1 + along * 1.0)
        return c.mix(rgb, mint, clamp(along * 2.2 - 1.3) * 0.55)

    paint_detail(stem, stem_paint)

    axis = (UP + way * tilt).normalized()
    frame = Matrix.Translation(head) @ UP.rotation_difference(axis).to_matrix().to_4x4()
    phase = rnd.uniform(0, math.tau)

    def on_cap(r, h, angle, lift=0.0):
        wave = 1 + 0.05 * r * math.sin(3 * angle + phase)
        droop = 0.08 * r * r * math.sin(3 * angle + phase * 2)
        return frame @ Vector((math.cos(angle) * r * cap * wave, math.sin(angle) * r * cap * wave, (h * tall + droop) * cap + lift))

    def ring(bm, r, h, shift=0.0):
        return [bm.verts.new(on_cap(r, h, math.tau * (s + shift) / sides)) for s in range(sides)]

    def band(bm, a, b, material):
        for s in range(sides):
            bm.faces.new((a[s], b[s], b[(s + 1) % sides], a[(s + 1) % sides])).material_index = material

    bm = bmesh.new()
    peak = bm.verts.new(frame @ Vector((0, 0, tall * cap)))
    along = [0.0]
    rows = []
    for r, h in profile:
        rows.append(ring(bm, r, h))
        along += [r] * sides
    for s in range(sides):
        bm.faces.new((peak, rows[0][s], rows[0][(s + 1) % sides]))
    for a, b in zip(rows, rows[1:]):
        band(bm, a, b, MATTE)
    # The glow gets its own vertices: a lip that is visible from above, then the gills.
    edge = [ring(bm, 1.0, 0.0 if profile is POINTED else 0.02), ring(bm, 1.045, -0.05), ring(bm, 0.24, 0.02)]
    along += [1.0] * sides + [1.0] * sides + [0.2] * sides
    band(bm, edge[0], edge[1], GLOW)
    band(bm, edge[1], edge[2], GLOW)
    bm.normal_update()
    top = part("Cap", bm)
    set_detail(top, [0.0] * len(along), along)
    dark, violet, light = tint("cap_dark"), tint("cap"), tint("#b274a4")

    def cap_paint(co, normal, detail, r):
        rgb = c.mix(violet, dark, clamp(r * 1.25 - 0.2) + 0.2 * grain(co, 5))
        rgb = c.mix(rgb, light, clamp(0.75 - r * 1.3))
        return c.mix(rgb, mint, 0.3 * clamp(r * 5 - 4))

    paint_detail(top, cap_paint, MATTE)
    paint_detail(top, lambda co, n, d, r: c.mix(mint, tint("#1e8f78"), clamp(1 - r) * 0.8), GLOW)
    parts = [stem, top]

    for i in range(spots):
        angle = phase + math.tau * i / spots + rnd.uniform(-0.25, 0.25)
        r = rnd.uniform(0.42, 0.72) if i else 0.3
        h = next(h0 + (h1 - h0) * (r - r0) / (r1 - r0) for (r0, h0), (r1, h1) in zip([(0, 1), *profile], profile) if r <= r1)
        slope = next((h1 - h0) / (r1 - r0) for (r0, h0), (r1, h1) in zip([(0, 1), *profile], profile) if r <= r1)
        size = rnd.uniform(0.11, 0.17) * (1.15 - 0.4 * r)
        bm = bmesh.new()
        lift = 0.02 * cap + 0.006
        middle = bm.verts.new(on_cap(r, h, angle, lift * 1.8))
        rim = []
        for s in range(6):
            q = math.tau * s / 6
            dr, da = math.cos(q) * size / math.sqrt(1 + (slope * tall) ** 2), math.sin(q) * size / r
            rim.append(bm.verts.new(on_cap(r + dr, h + dr * slope, angle + da, lift * 0.6)))
        for s in range(6):
            bm.faces.new((middle, rim[s], rim[(s + 1) % 6])).material_index = GLOW
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.normal_update()
        if sum((f.normal for f in bm.faces), Vector()).dot(axis) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        dot = part("Spot", bm)
        paint_detail(dot, lambda *_: mint)
        parts.append(dot)
    return parts


def mushrooms(name, specs, seed):
    rnd = c.rng(seed)
    parts = []
    for spec in specs:
        parts += mushroom(*spec[:-1], rnd=rnd, **spec[-1])
    return finish(c.join(parts, name), angle=70, strength=0.55, distance=0.4)


def mushrooms_a():
    return mushrooms("mushrooms_a", [
        ((0.0, 0.08), 0.62, 0.27, POINTED, 1.15, (80, 0.08), dict(spots=4, tilt=0.12)),
        ((-0.24, -0.02), 0.42, 0.2, POINTED, 1.1, (190, 0.12), dict(spots=3, sides=10, tilt=0.35)),
        ((0.22, -0.06), 0.34, 0.2, POINTED, 1.0, (-20, 0.12), dict(spots=3, sides=10, tilt=0.4)),
        ((-0.05, -0.24), 0.2, 0.13, POINTED, 1.1, (250, 0.06), dict(spots=2, sides=8, tilt=0.35)),
    ], 2)


def mushrooms_b():
    return mushrooms("mushrooms_b", [
        ((-0.1, 0.06), 0.4, 0.31, ROUND, 0.62, (150, 0.08), dict(spots=5, tilt=0.2)),
        ((0.27, 0.06), 0.27, 0.21, ROUND, 0.68, (10, 0.08), dict(spots=4, sides=10, tilt=0.35)),
        ((0.06, -0.25), 0.17, 0.15, ROUND, 0.72, (280, 0.05), dict(spots=3, sides=8, tilt=0.35)),
        ((-0.33, -0.2), 0.12, 0.1, ROUND, 0.8, (220, 0.04), dict(spots=2, sides=7, tilt=0.35)),
    ], 6)


# --- Plants ----------------------------------------------------------------


def fern_a():
    rnd = c.rng(9)
    bm = bmesh.new()
    colors = []
    dark, leaf, light = tint("leaf_dark"), tint("leaf"), tint("leaf_light")
    fronds, pairs = 8, 10

    def vert(co, rgb):
        colors.append(rgb)
        return bm.verts.new(co)

    for f in range(fronds):
        a = math.tau * f / fronds + rnd.uniform(-0.18, 0.18)
        # Long, low fronds take turns with shorter, higher ones.
        reach = rnd.uniform(0.54, 0.6) if f % 2 else rnd.uniform(0.4, 0.48)
        rise = rnd.uniform(0.26, 0.32) if f % 2 else rnd.uniform(0.4, 0.46)
        bend = rnd.uniform(-0.35, 0.35)
        spine = c.smooth_path([
            polar(0.02, a, -0.03),
            polar(reach * 0.3, a + bend * 0.1, rise * 0.75),
            polar(reach * 0.68, a + bend * 0.45, rise),
            polar(reach, a + bend, rise * 0.35),
        ], 4)
        total = len(spine) - 1

        def at(t):
            x = clamp(t) * total
            i = min(int(x), total - 1)
            return spine[i].lerp(spine[i + 1], x - i)

        for p in range(pairs):
            t0, t1 = 0.16 + 0.8 * p / pairs, 0.16 + 0.8 * (p + 0.8) / pairs
            low, high = at(t0), at(t1)
            way = (high - low).normalized()
            across = way.cross(UP).normalized()
            width = 0.15 * math.sin(math.pi * (0.22 + 0.66 * p / (pairs - 1)))
            tone = 0.15 + 0.85 * (p + 1) / pairs
            for sign_ in (-1, 1):
                tip = low + across * sign_ * width + way * width * 0.75 - UP * width * 0.3
                root = c.mix(dark, leaf, tone)
                quad = [
                    vert(low, root),
                    vert(low.lerp(tip, 0.55) - way * 0.012, c.mix(root, light, 0.25)),
                    vert(tip, c.mix(leaf, light, 0.35 + 0.6 * tone)),
                    vert(high, root),
                ]
                bm.faces.new(quad if sign_ > 0 else list(reversed(quad)))
        across = polar(0.018, a + math.pi / 2)
        bm.faces.new([vert(co, dark) for co in (spine[0] - across, spine[0] + across, at(0.2))])
        bm.faces.new([vert(co, light) for co in (at(0.88) + across, at(0.88) - across, at(1.0) + polar(0.02, a + bend))])
    bm.normal_update()
    for face in bm.faces:
        if face.normal.z < 0:
            face.normal_flip()
    obj = part("fern_a", bm)
    c.paint(obj, lambda *_: leaf)
    for item, rgb in zip(obj.data.color_attributes[c.COLOR_LAYER].data, colors):
        item.color = (*rgb, 1)
    c.bake_shade(obj, strength=0.45, distance=0.35)
    soft_normals(obj, lambda co, normal: normal * 0.6 + UP * 0.8)
    return obj


def grass_a():
    rnd = c.rng(5)
    bm = bmesh.new()
    levels = []
    blades = 8
    for b in range(blades):
        a = math.tau * b / blades + rnd.uniform(-0.3, 0.3)
        out = polar(1, a)
        across = polar(1, a + math.pi / 2 + rnd.uniform(-0.5, 0.5))
        height = rnd.uniform(0.35, 0.5)
        reach = rnd.uniform(0.12, 0.26)
        start = out * rnd.uniform(0.02, 0.07)
        pairs = []
        for t, width in ((0.0, 0.026), (0.4, 0.03), (0.76, 0.018)):
            spot = start + out * reach * t**1.9 + UP * (height * (t - 0.12 * t * t) / 0.88 - 0.03 * (1 - t))
            pairs.append([bm.verts.new(spot - across * width), bm.verts.new(spot + across * width)])
            levels += [t, t]
        tip = bm.verts.new(start + out * reach + UP * height)
        levels.append(1.0)
        # The front is the upper side, because the game looks down into the tuft.
        for low, high in zip(pairs, pairs[1:]):
            bm.faces.new((low[1], low[0], high[0], high[1]))
        bm.faces.new((pairs[-1][1], pairs[-1][0], tip))
    bm.normal_update()
    obj = part("grass_a", bm)
    set_detail(obj, levels)
    dark, leaf, light = tint("leaf_dark"), tint("leaf"), tint("leaf_light")
    paint_detail(obj, lambda co, n, t, _: c.mix(c.mix(dark, leaf, t * 2.6), light, t * 1.5 - 0.35))
    soft_normals(obj, lambda co, normal: UP + Vector((co.x, co.y, 0)) * 0.9)
    return obj


def bramble_a():
    rnd = c.rng(8)
    vines = [
        # A thick coil through the middle, then arches across it and loose ends that curl up.
        [(-0.66, -0.08, -0.06, 0.05), (-0.5, -0.2, 0.3, 0.05), (-0.22, 0.1, 0.5, 0.048), (-0.12, 0.3, 0.16, 0.046), (-0.02, -0.12, 0.05, 0.045),
         (0.12, -0.26, 0.36, 0.043), (0.32, 0.1, 0.52, 0.04), (0.4, 0.3, 0.18, 0.035), (0.52, 0.02, 0.05, 0.03), (0.66, -0.16, 0.24, 0.02), (0.58, -0.14, 0.4, 0.006)],
        [(-0.3, 0.6, -0.06, 0.042), (-0.36, 0.3, 0.34, 0.042), (-0.1, -0.12, 0.42, 0.038), (0.12, -0.5, 0.16, 0.03), (0.02, -0.66, 0.06, 0.02), (-0.14, -0.58, 0.14, 0.006)],
        [(0.5, 0.52, -0.06, 0.042), (0.28, 0.44, 0.36, 0.04), (-0.14, 0.26, 0.56, 0.035), (-0.5, 0.16, 0.34, 0.027), (-0.62, 0.3, 0.14, 0.018), (-0.5, 0.42, 0.14, 0.006)],
        [(-0.42, -0.5, -0.06, 0.036), (-0.2, -0.42, 0.26, 0.036), (0.22, -0.2, 0.3, 0.03), (0.5, -0.46, 0.12, 0.02), (0.4, -0.6, 0.12, 0.006)],
    ]
    parts = []
    dark, bark, light, ember = tint("bark_dark"), tint("bark"), tint("bark_light"), tint("cap")

    def pick(co, normal, detail, along):
        rgb = c.mix(bark, light, 0.35 + 0.5 * normal.z + 0.3 * grain(co, 4))
        rgb = c.mix(rgb, ember, 0.55 * clamp(along * 1.6 - 0.7))
        return c.mix(dark, rgb, 0.45 + co.z * 2)

    for v, vine in enumerate(vines):
        steps = 3 if v else 4
        stem = sweep([(p[0] * 0.92, p[1] * 0.92, p[2] * 0.86, p[3] * 1.15) for p in vine], "Vine", steps=steps, sides=5, strands=0)
        soften(stem)
        paint_detail(stem, pick)
        parts.append(stem)
        path = c.smooth_path([Vector((p[0] * 0.92, p[1] * 0.92, p[2] * 0.86, p[3] * 1.15)) for p in vine], steps)
        bm = bmesh.new()
        along = []
        for i in range(2, len(path) - 3, 2):
            here, ahead = path[i].to_3d(), path[i + 1].to_3d()
            if here.z < 0.03:
                continue
            tangent = (ahead - here).normalized()
            out = tangent.orthogonal().normalized()
            out.rotate(Matrix.Rotation(i * 1.2 + v, 3, tangent))
            if out.z < -0.3:
                out = -out
            size = path[i].w
            length = 0.06 + size * 1.7
            foot = here + out * size * 0.55
            tip = bm.verts.new(foot + out * length - tangent * length * 0.35)
            along.append(1.0)
            ring = []
            for s in range(3):
                q = math.tau * s / 3
                ring.append(bm.verts.new(foot + (tangent * math.cos(q) * 1.3 + tangent.cross(out) * math.sin(q)) * size * 0.75))
                along.append(0.0)
            for s in range(3):
                bm.faces.new((ring[s], ring[(s + 1) % 3], tip))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        thorns = part("Thorns", bm)
        set_detail(thorns, along)
        paint_detail(thorns, lambda co, n, t, _: c.mix(bark, tint("bone"), 0.1 + 0.75 * t))
        parts.append(thorns)
    return finish(c.join(parts, "bramble_a"), angle=60, strength=0.55, distance=0.3)


# --- Output ----------------------------------------------------------------

PROPS = [
    altar, standing_stone_a, standing_stone_b, rock_a, rock_b, rock_c, stump_a,
    mushrooms_a, mushrooms_b, fern_a, grass_a, bramble_a,
]
LIMITS = {
    "altar": 9000, "standing_stone_a": 900, "standing_stone_b": 900, "rock_a": 450, "rock_b": 450, "rock_c": 450,
    "stump_a": 1000, "mushrooms_a": 900, "mushrooms_b": 900, "fern_a": 350, "grass_a": 45, "bramble_a": 1000,
}
# Props rendered together, with their spacing and zoom.
VIEWS = {
    "altar": (["altar"], 6.0, 0.68),
    "stones": (["standing_stone_a", "standing_stone_b"], 2.6, 1.1),
    "rocks": (["rock_a", "rock_b", "rock_c"], 2.1, 1.15),
    "wood": (["stump_a", "bramble_a"], 2.0, 1.0),
    "mushrooms": (["mushrooms_a", "mushrooms_b"], 1.3, 1.0),
    "plants": (["fern_a", "grass_a"], 1.2, 1.0),
}


def stand_in_flame():
    """A rough Witchlight for the previews only, because the game draws the real one."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=1)
    for v in bm.verts:
        slim = 0.42 * (1 - 0.75 * clamp(v.co.z) ** 0.8)
        v.co = Vector((v.co.x * slim, v.co.y * slim, 1.55 + v.co.z * (1.2 if v.co.z > 0 else 0.5)))
    flame = c.new_object("Flame", bm, "Glow")
    c.paint(flame, lambda co, _: c.mix(tint("witchlight_core"), tint("witchlight"), (co.z - 1.2) * 1.2))
    flame.visible_shadow = False
    data = bpy.data.lights.new("FlameLight", "POINT")
    data.energy, data.color, data.shadow_soft_size = 420, (0.35, 1.0, 0.7), 0.4
    light = bpy.data.objects.new("FlameLight", data)
    light.location = (0, 0, 1.7)
    bpy.context.scene.collection.objects.link(light)
    return [flame, light]


def render(models, folder):
    for view, (names, spacing, zoom) in VIEWS.items():
        shown = [models[n] for n in names if n in models]
        if not shown:
            continue
        for name, obj in models.items():
            obj.hide_render = obj not in shown
        for tilt in (50, 18):
            c.preview(shown, os.path.join(folder, f"{view}_{tilt}.png"), spacing=spacing, tilt=tilt, zoom=zoom)
        if view == "altar":
            extra = stand_in_flame()
            c.preview(shown, os.path.join(folder, "altar_lit.png"), spacing=spacing, tilt=50, zoom=zoom)
            for obj in extra:
                bpy.data.objects.remove(obj)


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    only = args[2].split(",") if len(args) > 2 else None
    c.reset()
    models = {}
    for build in PROPS:
        if only and build.__name__ not in only:
            continue
        obj = build()
        models[obj.name] = obj
        count = c.triangles(obj)
        print(f"BUILT {obj.name}: {count} of {LIMITS[obj.name]} triangles, from {min(v.co.z for v in obj.data.vertices):.2f} up")
        if count > LIMITS[obj.name]:
            print(f"WARNING {obj.name} has too many triangles")
    if not only:
        c.export(list(models.values()), os.path.join(args[0], "props.glb"))
    if len(args) > 1:
        render(models, args[1])


if __name__ == "__main__":
    main()
