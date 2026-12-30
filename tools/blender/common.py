"""Shared toolkit for Witchlight's models, run inside Blender.

Every model follows the same rules, so the game can draw them all with one look:
- Blender units are game units. Z is up here, the exporter turns it into Y.
- The origin sits on the ground, in the middle of the model.
- One mesh per model, coloured by vertex colours only, without textures.
- Two materials: "Matte" for everything, "Glow" for parts that give off light.
"""

import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

COLOR_LAYER = "Color"

# The palette. Everything is lit in the game, so these are surface colours.
PALETTE = {
    "bark_dark": "#1d1a26",
    "bark": "#3a3142",
    "bark_light": "#5d4f61",
    "needles_dark": "#10241f",
    "needles": "#1f4038",
    "needles_light": "#38685a",
    "moss": "#4c7046",
    "stone_dark": "#2b2f3d",
    "stone": "#4d5468",
    "stone_light": "#7a8399",
    "leaf_dark": "#17352c",
    "leaf": "#2f5f4a",
    "leaf_light": "#5b9272",
    "bone": "#b7ab93",
    "cap_dark": "#4a2350",
    "cap": "#80407f",
    "witchlight": "#59f2b4",
    "witchlight_core": "#fff1c9",
}


def color(name):
    """A palette name or #rrggbb as linear RGB."""
    value = PALETTE.get(name, name).lstrip("#")
    srgb = [int(value[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return Vector([c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb])


def mix(a, b, t):
    return a.lerp(b, min(1.0, max(0.0, t)))


def reset():
    """Starts from an empty scene that contains the two materials."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name in ("Matte", "Glow"):
        mat = bpy.data.materials.new(name)
        if not mat.node_tree:
            mat.use_nodes = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Roughness"].default_value = 0.9
        attribute = nodes.new("ShaderNodeVertexColor")
        attribute.layer_name = COLOR_LAYER
        links.new(attribute.outputs["Color"], bsdf.inputs["Base Color"])
        if name == "Glow":
            links.new(attribute.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = 3.0


def _activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def new_object(name, bm, material="Matte"):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(bpy.data.materials[material])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def smooth_path(points, steps=6):
    """A Catmull-Rom curve through the points."""
    pts = [Vector(p) for p in points]
    pts = [pts[0] * 2 - pts[1], *pts, pts[-1] * 2 - pts[-2]]
    result = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1 : i + 3]
        for s in range(steps):
            t = s / steps
            result.append(
                0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t**2 + (3 * p1 - p0 - 3 * p2 + p3) * t**3)
            )
    result.append(pts[-2])
    return result


def tube(points, radii, sides=8, name="Tube", twist=0.0, ridges=0.0, material="Matte"):
    """A closed tube along the points. `radii` is one radius per point.

    `twist` turns the cross section along the way, in radians in total, and
    `ridges` presses it into lobes (0 to 0.4), which reads as old bark.
    """
    pts = [Vector(p) for p in points]
    bm = bmesh.new()
    rings = []
    normal = None
    for i, point in enumerate(pts):
        tangent = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if normal is None:
            normal = tangent.orthogonal().normalized()
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        side = tangent.cross(normal)
        ring = []
        for s in range(sides):
            angle = math.tau * s / sides + twist * i / max(1, len(pts) - 1)
            lobe = 1.0 + ridges * math.cos(3 * math.tau * s / sides)
            ring.append(bm.verts.new(point + (normal * math.cos(angle) + side * math.sin(angle)) * radii[i] * lobe))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for s in range(sides):
            bm.faces.new((a[s], a[(s + 1) % sides], b[(s + 1) % sides], b[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bm.normal_update()
    return new_object(name, bm, material)


def join(objects, name):
    """Joins objects into the first one and names the result."""
    _activate(objects[0])
    for obj in objects:
        obj.select_set(True)
    if len(objects) > 1:
        bpy.ops.object.join()
    result = bpy.context.view_layer.objects.active
    result.name = result.data.name = name
    return result


def apply_modifiers(obj):
    _activate(obj)
    for modifier in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def melt(obj, voxel=0.05, smooth=4, triangles=3000):
    """Melts overlapping parts into one organic surface with about `triangles` triangles.

    Do this before colouring: it drops vertex colours and materials other than the first.
    """
    remesh = obj.modifiers.new("Remesh", "REMESH")
    remesh.mode, remesh.voxel_size = "VOXEL", voxel
    soften = obj.modifiers.new("Smooth", "SMOOTH")
    soften.factor, soften.iterations = 0.5, smooth
    apply_modifiers(obj)
    count = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if count > triangles:
        obj.modifiers.new("Decimate", "DECIMATE").ratio = triangles / count
        apply_modifiers(obj)
    return obj


def displace(obj, strength=0.05, scale=2.0, seed=0):
    """Pushes the surface in and out with noise, for a hand-shaped look."""
    offset = Vector((seed * 13.7, seed * 7.3, seed * 3.1))
    obj.data.update()
    moves = [v.normal * noise.noise(v.co * scale + offset) * strength for v in obj.data.vertices]
    for vertex, move in zip(obj.data.vertices, moves):
        vertex.co += move
    obj.data.update()


def shade(obj, angle=50):
    """Smooth shading that keeps edges sharper than `angle` degrees."""
    _activate(obj)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    apply_modifiers(obj)


def paint(obj, pick):
    """Colours every vertex with `pick(position, normal) -> linear RGB`."""
    mesh = obj.data
    layer = mesh.color_attributes.get(COLOR_LAYER) or mesh.color_attributes.new(COLOR_LAYER, "FLOAT_COLOR", "POINT")
    mesh.color_attributes.active_color = layer
    mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
    for vertex, item in zip(mesh.vertices, layer.data):
        item.color = (*pick(vertex.co, vertex.normal), 1.0)


def bake_shade(obj, strength=0.75, distance=1.2, samples=48):
    """Darkens corners and undersides (ambient occlusion) in the vertex colours.

    Call it last, after paint() and after join().
    """
    scene = bpy.context.scene
    mesh = obj.data
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=20)
    ground = new_object("BakeGround", bm)
    others = [o for o in scene.objects if o not in (obj, ground) and not o.hide_render]
    for other in others:
        other.hide_render = True
    baked = mesh.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
    mesh.color_attributes.active_color = baked
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.light_settings.distance = distance
    _activate(obj)
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    baked = mesh.color_attributes["Shade"]
    layer = mesh.color_attributes[COLOR_LAYER]
    tint = color("#8a7fc4")
    for item, light in zip(layer.data, baked.data):
        amount = 1.0 - strength * (1.0 - light.color[0])
        shadow = [amount + (1.0 - amount) * 0.18 * c for c in tint]
        item.color = (*[c * s for c, s in zip(item.color[:3], shadow)], 1.0)
    mesh.color_attributes.remove(baked)
    mesh.color_attributes.active_color = mesh.color_attributes[COLOR_LAYER]
    bpy.data.objects.remove(ground)
    for other in others:
        other.hide_render = False


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def export(objects, path):
    """Writes the objects into one .glb file, each at the origin and under its own name."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    places = [obj.matrix_world.copy() for obj in objects]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.matrix_world = Matrix.Identity(4)
        obj.select_set(True)
        print(f"MODEL {obj.name}: {triangles(obj)} triangles, size {tuple(round(d, 2) for d in obj.dimensions)}")
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_animations=False,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
    )
    for obj, place in zip(objects, places):
        obj.matrix_world = place


def preview(objects, path, spacing=5.0, size=(1280, 720), tilt=50, zoom=1.0):
    """Renders the objects side by side in light close to the game's.

    `tilt` is the camera angle above the ground: 50 is the game's view.
    """
    scene = bpy.context.scene
    extra = []

    def add(name, data):
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        extra.append(obj)
        return obj

    places = [obj.matrix_world.copy() for obj in objects]
    for i, obj in enumerate(objects):
        obj.matrix_world = Matrix.Translation(((i - (len(objects) - 1) / 2) * spacing, 0, 0))
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=60)
    ground = new_object("PreviewGround", bm)
    paint(ground, lambda *_: color("#24382c"))
    extra.append(ground)
    moon = bpy.data.lights.new("Moon", "SUN")
    moon.energy, moon.color, moon.angle = 5.0, (0.5, 0.62, 1.0), 0.05
    add("Moon", moon).rotation_euler = (math.radians(42), 0, math.radians(-145))
    glow = bpy.data.lights.new("Witchlight", "POINT")
    glow.energy, glow.color, glow.shadow_soft_size = 2600 * (spacing / 5) ** 2, (0.35, 1.0, 0.7), 0.3
    add("Witchlight", glow).location = (0, -spacing * 0.9, spacing * 0.45)
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    if not scene.world.node_tree:
        scene.world.use_nodes = True
    background = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs["Color"].default_value = (0.05, 0.07, 0.16, 1)
    background.inputs["Strength"].default_value = 1.6
    data = bpy.data.cameras.new("Camera")
    data.lens = 50
    camera = add("Camera", data)
    height = max(obj.dimensions.z for obj in objects)
    distance = max(spacing * len(objects) * 1.45, height * 2.6) / zoom
    angle = math.radians(tilt)
    target = Vector((0, 0, height * 0.42))
    camera.location = target + Vector((0, -math.cos(angle), math.sin(angle))) * distance
    camera.rotation_euler = (math.pi / 2 - angle, 0, 0)
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for obj in extra:
        bpy.data.objects.remove(obj)
    for obj, place in zip(objects, places):
        obj.matrix_world = place


def rng(seed):
    return random.Random(seed)
