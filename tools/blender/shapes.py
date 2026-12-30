"""Helpers for shaping, carving and finishing models. They build on common.py."""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

import common as c

UP = Vector((0, 0, 1))
# Material slots of every part() here. CRACK is Matte again and marks the ground of dark cracks.
MATTE, GLOW, CRACK = 0, 1, 2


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


def ramp(value, low, high):
    """0 below `low`, 1 above `high`, smooth in between."""
    t = min(1.0, max(0.0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def decimate(obj, target):
    """Reduces the mesh to at most `target` triangles."""
    count = c.triangles(obj)
    if count > target:
        obj.modifiers.new("Decimate", "DECIMATE").ratio = target / count
        c.apply_modifiers(obj)
    return obj


def trim_below(obj, z):
    """Removes everything under the height z. The hole is hidden in the ground."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    geometry = [*bm.verts, *bm.edges, *bm.faces]
    bmesh.ops.bisect_plane(bm, geom=geometry, plane_co=(0, 0, z), plane_no=UP, clear_inner=True)
    bm.to_mesh(obj.data)
    bm.free()
