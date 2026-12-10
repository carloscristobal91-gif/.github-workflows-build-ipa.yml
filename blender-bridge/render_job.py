"""AI Video Studio · render_job.py — constructor procedural de escenas 3D con `bpy` (Blender 4.2).

Uso:  blender -b --python render_job.py -- job.json
Cada escena se renderiza a <outDir>/scene_<index>.mp4 (H.264) con frame_end = ceil(durationSeconds * fps),
de modo que los fotogramas coinciden 1:1 con la duración del audio decodificado en la app.
Si existe templates/<backdropType>.blend se usa como decorado en lugar del procedural.
"""
import json
import math
import os
import random
import sys
import zlib
from pathlib import Path

import bpy
from mathutils import Euler, Vector

HERE = Path(__file__).resolve().parent


def log(**kw):
    print("@@PROGRESS " + json.dumps(kw), flush=True)


# ----------------------------------------------------------------- utilidades
def setin(node, name, value):
    """Asigna una entrada de nodo si existe (los nombres cambian entre versiones de Blender)."""
    sock = node.inputs.get(name)
    if sock is not None:
        try:
            sock.default_value = value
        except Exception:
            pass


def material(name, color, rough=0.5, metal=0.0, emit=None, emit_strength=0.0, alpha=1.0, trans=0.0, sss=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    setin(b, "Base Color", (*color[:3], 1))
    setin(b, "Roughness", rough)
    setin(b, "Metallic", metal)
    setin(b, "Alpha", alpha)
    setin(b, "Transmission Weight", trans)
    setin(b, "Subsurface Weight", sss)
    if emit:
        setin(b, "Emission Color", (*emit[:3], 1))
        setin(b, "Emission Strength", emit_strength)
    return m


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def smooth(obj):
    try:
        for p in obj.data.polygons:
            p.use_smooth = True
    except Exception:
        pass
    return obj


def prim(kind, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), mat=None, parent=None, **kw):
    if kind == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    elif kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, segments=40, ring_count=24, location=loc, rotation=rot)
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(radius=0.5, depth=1, vertices=kw.get("v", 40), location=loc, rotation=rot)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(radius1=0.5, radius2=kw.get("r2", 0), depth=1, vertices=kw.get("v", 40), location=loc, rotation=rot)
    elif kind == "torus":
        bpy.ops.mesh.primitive_torus_add(major_radius=0.5, minor_radius=kw.get("minor", 0.08), location=loc, rotation=rot)
    elif kind == "plane":
        bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    if mat:
        assign(o, mat)
    if kind in ("sphere", "cyl", "cone", "torus"):
        smooth(o)
    if parent:
        o.parent = parent
    return o


def empty(name, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return o


def key(obj, path, frame, value=None):
    if value is not None:
        setattr(obj, path, value)
    obj.keyframe_insert(data_path=path, frame=frame)


def set_interp(obj, kind="BEZIER"):
    try:
        for fc in obj.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = kind
    except Exception:
        pass


# ----------------------------------------------------------------- mood
MOODS = {
    "horror_suspense": dict(sky=(0.015, 0.02, 0.04), amb=0.25, fog=0.035, key=(0.55, 0.7, 1.0), key_e=380, rim=(0.7, 0.1, 0.1), ground=(0.04, 0.05, 0.05), wall=(0.08, 0.09, 0.1)),
    "telenovela_drama": dict(sky=(0.06, 0.02, 0.03), amb=0.5, fog=0.012, key=(1.0, 0.72, 0.42), key_e=620, rim=(0.9, 0.15, 0.3), ground=(0.18, 0.1, 0.07), wall=(0.35, 0.08, 0.1)),
    "mystery_lore": dict(sky=(0.03, 0.04, 0.09), amb=0.4, fog=0.028, key=(0.55, 0.65, 1.0), key_e=420, rim=(0.5, 0.2, 0.8), ground=(0.07, 0.08, 0.12), wall=(0.12, 0.14, 0.24)),
    "epic_action": dict(sky=(0.55, 0.28, 0.12), amb=1.1, fog=0.01, key=(1.0, 0.65, 0.3), key_e=900, rim=(1.0, 0.35, 0.1), ground=(0.2, 0.14, 0.09), wall=(0.28, 0.2, 0.15)),
    "tech_explainer": dict(sky=(0.02, 0.05, 0.1), amb=0.7, fog=0.006, key=(0.6, 0.85, 1.0), key_e=520, rim=(0.1, 0.9, 0.9), ground=(0.05, 0.07, 0.1), wall=(0.07, 0.1, 0.16)),
    "warm_inspiring": dict(sky=(0.95, 0.62, 0.35), amb=1.3, fog=0.005, key=(1.0, 0.85, 0.6), key_e=700, rim=(1.0, 0.6, 0.35), ground=(0.35, 0.28, 0.2), wall=(0.75, 0.6, 0.45)),
    "upbeat_trivia": dict(sky=(0.4, 0.6, 0.95), amb=1.4, fog=0.003, key=(1.0, 0.95, 0.85), key_e=650, rim=(1.0, 0.4, 0.7), ground=(0.3, 0.45, 0.25), wall=(0.5, 0.6, 0.85)),
}


def build_world(M):
    w = bpy.data.worlds.new("World")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tex = nt.nodes.new("ShaderNodeTexSky")
    try:  # cielo atmosférico físico matizado por mood (se mezcla con el color base)
        tex.sky_type = "NISHITA"
        tex.sun_elevation = math.radians(8 if M["amb"] < 1 else 35)
        tex.sun_rotation = math.radians(200)
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs[0].default_value = 0.65
        mix.inputs[6].default_value = (*M["sky"], 1)
        nt.links.new(tex.outputs[0], mix.inputs[7])
        nt.links.new(mix.outputs[2], bg.inputs[0])
    except Exception:
        bg.inputs[0].default_value = (*M["sky"], 1)
    bg.inputs[1].default_value = M["amb"]
    nt.links.new(bg.outputs[0], out.inputs[0])
    if M["fog"] > 0:  # niebla/mist volumétrica
        vs = nt.nodes.new("ShaderNodeVolumeScatter")
        vs.inputs["Density"].default_value = M["fog"]
        vs.inputs["Anisotropy"].default_value = 0.35
        nt.links.new(vs.outputs[0], out.inputs["Volume"])


# ----------------------------------------------------------------- decorado
def area_light(name, loc, target, color, energy, size=3.0, kind="AREA"):
    bpy.ops.object.light_add(type=kind, location=loc)
    L = bpy.context.active_object
    L.name = name
    L.data.color = color
    L.data.energy = energy
    if kind == "AREA":
        L.data.size = size
    else:
        L.data.spot_size = math.radians(50)
        L.data.spot_blend = 0.4
    try:
        L.data.shadow_soft_size = 0.5
    except Exception:
        pass
    c = L.constraints.new("TRACK_TO")
    c.target = target
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    return L


def build_ground(M, tone):
    g = prim("plane", scale=(60, 60, 1), mat=material("Ground", M["ground"], rough=0.55))
    # PBR procedural: ruido para variar rugosidad/relieve
    mt = g.data.materials[0]
    nt = mt.node_tree
    b = nt.nodes["Principled BSDF"]
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 18
    n.inputs["Detail"].default_value = 8
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.15
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*[c * 0.6 for c in M["ground"]], 1)
    ramp.color_ramp.elements[1].color = (*[min(1, c * 1.3) for c in M["ground"]], 1)
    nt.links.new(n.outputs["Fac"], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], b.inputs["Base Color"])
    return g


def build_backdrop(bt, M):
    rnd = random.Random(zlib.crc32((bt or '').encode()) & 0xFFFF)
    wall = material("Wall", M["wall"], rough=0.8)
    stone = material("Stone", [c * 0.7 for c in M["wall"]], rough=0.9)
    glow = material("Glow", M["rim"], emit=M["rim"], emit_strength=6)
    t = (bt or "").lower()
    if any(k in t for k in ("forest", "mountain", "orchard", "storm", "woods", "bosque")):
        bark, leaf = material("Bark", (0.12, 0.07, 0.04), rough=0.9), material("Leaf", (0.05, 0.16, 0.06), rough=0.8)
        for i in range(34):
            x, y = rnd.uniform(-16, 16), rnd.uniform(5, 26)
            if abs(x) < 2.2 and y < 8:
                continue
            h = rnd.uniform(3.5, 7)
            prim("cyl", (x, y, h / 2), (0.28, 0.28, h), mat=bark)
            for k in range(3):
                prim("cone", (x, y, h * (0.55 + 0.2 * k)), (1.7 - 0.35 * k, 1.7 - 0.35 * k, 2.4), mat=leaf)
        if "mountain" in t or "storm" in t:
            for i in range(5):
                prim("cone", (-14 + i * 7, 40, 8), (14, 14, 16 + rnd.uniform(0, 8)), mat=stone, v=7)
    elif any(k in t for k in ("hall", "hacienda", "balcony", "mansion", "courtyard", "kitchen", "palace", "church")):
        prim("cube", (0, 9, 4), (26, 0.5, 8), mat=wall)
        for i in range(-3, 4):  # columnas + ventanales arqueados luminosos
            prim("cyl", (i * 3.4, 8.4, 3.6), (0.5, 0.5, 7.2), mat=stone)
            if abs(i) < 3:
                prim("cube", (i * 3.4 + 1.7, 8.7, 3.2), (1.5, 0.1, 3.2), mat=glow)
                prim("cyl", (i * 3.4 + 1.7, 8.7, 4.8), (1.5, 1.5, 0.1), rot=(math.pi / 2, 0, 0), mat=glow)
        prim("cube", (-10, 5, 4), (0.5, 8, 8), mat=wall)
        prim("cube", (10, 5, 4), (0.5, 8, 8), mat=wall)
        for x in (-7, 7):  # cortinas
            prim("cube", (x, 7.6, 3.4), (1.6, 0.4, 6.8), mat=material("Velvet", (0.45, 0.03, 0.06), rough=0.95, sss=0.1))
        bpy.ops.object.light_add(type="POINT", location=(0, 5, 6.5))  # lámpara/candelabro
        L = bpy.context.active_object
        L.data.color = (1.0, 0.7, 0.35)
        L.data.energy = 900
        prim("torus", (0, 5, 6.7), (1.4, 1.4, 1.4), mat=material("Brass", (0.8, 0.55, 0.2), rough=0.3, metal=1))
    elif any(k in t for k in ("city", "street", "rooftop", "office", "lab", "tech", "server", "neon", "garage", "road", "highway")):
        for i in range(26):
            x, y = rnd.uniform(-22, 22), rnd.uniform(10, 34)
            h = rnd.uniform(5, 22)
            prim("cube", (x, y, h / 2), (rnd.uniform(2, 4), rnd.uniform(2, 4), h), mat=wall)
            if rnd.random() < 0.7:
                prim("cube", (x, y - 1.99, h * rnd.uniform(0.3, 0.8)), (1.2, 0.05, 0.6), mat=glow)
    else:  # interior genérico: muro trasero + pilares + ventanal
        prim("cube", (0, 9, 4), (24, 0.5, 8), mat=wall)
        prim("cube", (-9, 5, 4), (0.5, 8, 8), mat=wall)
        prim("cube", (9, 5, 4), (0.5, 8, 8), mat=wall)
        prim("cube", (0, 8.7, 3.6), (4, 0.1, 4.2), mat=glow)
        for x in (-5, 5):
            prim("cyl", (x, 8.2, 3.5), (0.4, 0.4, 7), mat=stone)


# ----------------------------------------------------------------- sujetos y props
SKIN = (0.8, 0.55, 0.42)


def make_hero(loc, color, emotion="", facing=0.0, name="Hero"):
    """Personaje estilizado: cuerpo, cabeza, ojos con brillo, cejas y brazos."""
    root = empty(name, loc)
    root.rotation_euler = (0, 0, facing)
    body = prim("cyl", (0, 0, 0.9), (0.55, 0.4, 1.3), mat=material(name + "Cloth", color, rough=0.6), parent=root)
    prim("sphere", (0, 0, 1.78), (0.62, 0.62, 0.68), mat=material(name + "Skin", SKIN, rough=0.45, sss=0.2), parent=root)
    white, dark = material("EyeW", (1, 1, 1), rough=0.1), material("EyeD", (0.02, 0.02, 0.03), rough=0.05)
    for sx in (-1, 1):
        prim("sphere", (0.12 * sx, -0.27, 1.84), (0.16, 0.1, 0.19), mat=white, parent=root)
        prim("sphere", (0.12 * sx, -0.33, 1.84), (0.08, 0.05, 0.11), mat=dark, parent=root)
        tilt = 0.35 if emotion in ("angry", "jealous_glare", "smug_villain") else -0.25 if emotion in ("crying_dramatic", "heartbroken") else 0.0
        prim("cube", (0.12 * sx, -0.3, 2.02), (0.2, 0.04, 0.04), rot=(0, tilt * sx, 0), mat=dark, parent=root)
        arm = prim("cyl", (0.42 * sx, 0, 1.15), (0.14, 0.14, 0.8), rot=(0, 0.3 * sx, 0), mat=material("Sleeve", color, rough=0.6), parent=root)
        arm.name = f"{name}Arm{sx}"
    return root


def animate_idle(obj, frames, amp=0.04, sway=0.06, phase=0.0):
    z0, r0 = obj.location.z, obj.rotation_euler.z
    step = max(8, frames // 6)
    for i, f in enumerate(range(1, frames + step, step)):
        s = math.sin(i * 1.3 + phase)
        key(obj, "location", f, (obj.location.x, obj.location.y, z0 + amp * s))
        key(obj, "rotation_euler", f, (obj.rotation_euler.x, obj.rotation_euler.y, r0 + sway * math.cos(i * 1.1 + phase)))
    set_interp(obj)


def prop_envelope(loc):
    r = empty("Envelope", loc)
    prim("cube", (0, 0, 0), (0.9, 0.04, 0.6), mat=material("Paper", (0.95, 0.9, 0.8), rough=0.9), parent=r)
    prim("cone", (0, -0.03, 0.12), (0.9, 0.9, 0.04), rot=(math.pi / 2, math.pi, 0), mat=material("Paper2", (0.9, 0.85, 0.74), rough=0.9), parent=r)
    prim("cyl", (0, -0.05, 0.05), (0.2, 0.2, 0.04), rot=(math.pi / 2, 0, 0), mat=material("Wax", (0.55, 0.02, 0.04), rough=0.25, sss=0.4), parent=r)
    r.rotation_euler = (0.2, 0, 0.15)
    return r


def prop_flashlight(loc):
    r = empty("Flashlight", loc)
    prim("cyl", (0, 0, 0), (0.12, 0.12, 0.7), rot=(0, math.pi / 2, 0), mat=material("Metal", (0.1, 0.1, 0.12), rough=0.3, metal=1), parent=r)
    prim("cone", (0.42, 0, 0), (0.24, 0.24, 0.2), rot=(0, math.pi / 2, 0), mat=material("Lens", (1, 0.95, 0.8), emit=(1, 0.95, 0.75), emit_strength=25), parent=r)
    bpy.ops.object.light_add(type="SPOT", location=(loc[0] + 0.5, loc[1], loc[2]), rotation=(0, math.pi / 2, 0))
    L = bpy.context.active_object
    L.data.energy, L.data.spot_size, L.data.color = 1800, math.radians(40), (1, 0.95, 0.8)
    return r


def prop_cup(loc):
    r = empty("Cup", loc)
    prim("cyl", (0, 0, 0.15), (0.34, 0.34, 0.3), mat=material("Ceramic", (0.92, 0.9, 0.86), rough=0.2), parent=r)
    prim("cyl", (0, 0, 0.29), (0.3, 0.3, 0.02), mat=material("Coffee", (0.08, 0.04, 0.02), rough=0.1), parent=r)
    prim("torus", (0.18, 0, 0.16), (0.2, 0.2, 0.2), rot=(math.pi / 2, 0, 0), mat=material("Ceramic2", (0.92, 0.9, 0.86), rough=0.2), parent=r)
    return r


def prop_cabin(loc):
    r = empty("Cabin", loc)
    wood = material("Wood", (0.25, 0.14, 0.07), rough=0.85)
    prim("cube", (0, 0, 1.3), (4, 3.2, 2.6), mat=wood, parent=r)
    prim("cone", (0, 0, 3.3), (3.4, 3.4, 1.5), rot=(0, 0, math.pi / 4), mat=material("Roof", (0.12, 0.07, 0.05), rough=0.9), parent=r, v=4)
    prim("cube", (0, -1.62, 0.9), (0.9, 0.05, 1.7), mat=material("Door", (0.1, 0.05, 0.03)), parent=r)
    prim("cube", (1.2, -1.62, 1.5), (0.7, 0.05, 0.7), mat=material("Win", (1, 0.75, 0.35), emit=(1, 0.7, 0.3), emit_strength=8), parent=r)
    return r


def prop_monolith(loc):
    r = empty("Monolith", loc)
    prim("cube", (0, 0, 1.6), (1.2, 0.5, 3.2), mat=material("Mono", (0.02, 0.03, 0.05), rough=0.12, metal=0.9), parent=r)
    for z in (0.6, 1.4, 2.2, 2.9):
        prim("cube", (0, -0.26, z), (0.9, 0.02, 0.05), mat=material("Neon", (0.1, 0.9, 1), emit=(0.1, 0.9, 1), emit_strength=18), parent=r)
    return r


def prop_car_crash(loc):
    r = empty("Crash", loc)
    for i, (c, rot) in enumerate((((0.7, 0.05, 0.05), 0.25), ((0.1, 0.2, 0.6), -0.35))):
        car = empty(f"Car{i}", ((i * 2 - 1) * 1.4, 0, 0))
        prim("cube", (0, 0, 0.45), (1.8, 3.8, 0.7), mat=material(f"Car{i}", c, rough=0.25, metal=0.6), parent=car)
        prim("cube", (0, 0.1, 1.0), (1.5, 1.9, 0.6), mat=material("Glass", (0.1, 0.15, 0.2), rough=0.05, trans=0.6), parent=car)
        car.rotation_euler = (0, 0, rot)
        car.parent = r
    for k in range(6):  # humo
        prim("sphere", (loc[0], loc[1], loc[2] + 1 + k * 0.7), (0.9 + k * 0.25,) * 3, mat=material("Smoke", (0.12, 0.12, 0.12), rough=1, alpha=0.5))
    return r


def prop_fruits(loc, emotion):
    r = empty("Fruits", loc)
    # fresa
    s = empty("Strawberry", (-0.9, 0, 0))
    s.parent = r
    prim("sphere", (0, 0, 1.0), (1.1, 1.0, 1.4), mat=material("Berry", (0.85, 0.05, 0.1), rough=0.25, sss=0.25), parent=s)
    prim("cone", (0, 0, 1.85), (0.9, 0.9, 0.25), mat=material("Crown", (0.1, 0.5, 0.12), rough=0.6), parent=s, r2=0.2)
    # plátano
    b = empty("Banana", (0.9, 0, 0))
    b.parent = r
    prim("sphere", (0, 0, 1.0), (0.75, 0.75, 1.9), rot=(0, 0.25, 0), mat=material("Banana", (1.0, 0.82, 0.12), rough=0.35, sss=0.2), parent=b)
    for o in (s, b):
        side = -1 if o is s else 1
        white, dark = material("EW", (1, 1, 1), rough=0.1), material("ED", (0.02, 0.02, 0.03), rough=0.05)
        for sx in (-1, 1):
            prim("sphere", (0.2 * sx, -0.45, 1.25), (0.28, 0.15, 0.34), mat=white, parent=o)
            prim("sphere", (0.2 * sx, -0.55, 1.25), (0.14, 0.08, 0.2), mat=dark, parent=o)
        o.rotation_euler = (0, 0, -0.5 * side)
    return r, (s, b)


def prop_generic(loc, M):
    r = empty("Orb", loc)
    prim("sphere", (0, 0, 0.5), (0.8, 0.8, 0.8), mat=material("Orb", M["rim"], rough=0.15, emit=M["rim"], emit_strength=3), parent=r)
    return r


# ----------------------------------------------------------------- cámara
def build_camera(shot, motion, target, frames, fps, rig):
    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    cam_data.sensor_fit = "VERTICAL"
    cam_data.dof.use_dof = True
    cam_data.dof.focus_object = target
    cam_data.dof.aperture_fstop = 1.8 if shot in ("dramatic_closeup", "prop_detail_insert") else 3.2
    tc = cam.constraints.new("TRACK_TO")
    tc.target = target
    tc.track_axis = "TRACK_NEGATIVE_Z"
    tc.up_axis = "UP_Y"
    P = {
        "wide_establishing": dict(dist=10.5, h=1.1, ang=0, lens=28),
        "dramatic_closeup": dict(dist=3.4, h=0.35, ang=0, lens=50),
        "confrontation_two_shot": dict(dist=6.4, h=0.4, ang=math.radians(24), lens=42),
        "prop_detail_insert": dict(dist=2.2, h=-0.2, ang=math.radians(-18), lens=60),
    }.get(shot, dict(dist=7, h=0.5, ang=0, lens=35))
    cam_data.lens = P["lens"]
    tx, ty, tz = target.location

    def place(dist, ang, h):
        return (tx + math.sin(ang) * dist, ty - math.cos(ang) * dist, tz + h)

    last = frames
    if motion in ("push_in", "dramatic_closeup"):
        key(cam, "location", 1, place(P["dist"] * 1.12, P["ang"], P["h"]))
        key(cam, "location", last, place(P["dist"] * 0.92, P["ang"], P["h"]))
    elif motion in ("orbit_subtle", "pan"):
        key(cam, "location", 1, place(P["dist"], P["ang"] - math.radians(11), P["h"]))
        key(cam, "location", last, place(P["dist"], P["ang"] + math.radians(11), P["h"]))
    elif motion == "impact_shake":
        rnd = random.Random(7)
        base = place(P["dist"] * 0.95, P["ang"], P["h"])
        for f in range(1, last + 1, 2):
            amp = 0.28 * math.exp(-(f - 1) / (fps * 0.9))  # sacudida inicial que decae
            key(cam, "location", f, (base[0] + rnd.uniform(-amp, amp), base[1] + rnd.uniform(-amp, amp), base[2] + rnd.uniform(-amp, amp)))
    else:
        key(cam, "location", 1, place(P["dist"], P["ang"], P["h"]))
        key(cam, "location", last, place(P["dist"] * 0.97, P["ang"], P["h"]))
    set_interp(cam, "BEZIER" if motion != "impact_shake" else "LINEAR")
    return cam


# ----------------------------------------------------------------- render
def setup_render(job):
    sc = bpy.context.scene
    w, h = job.get("resolution", [1080, 1920])
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = int(w), int(h), 100
    sc.render.fps = int(job.get("fps", 30))
    engine = job.get("renderEngine", "BLENDER_EEVEE_NEXT")
    samples = int(job.get("samples", 48))
    if engine == "CYCLES":
        sc.render.engine = "CYCLES"
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
        sc.cycles.device = "CPU"
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            for typ in ("OPTIX", "CUDA"):  # NVIDIA: OptiX con respaldo a CUDA
                try:
                    prefs.compute_device_type = typ
                    prefs.get_devices()
                    on = 0
                    for d in prefs.devices:
                        d.use = d.type == typ
                        on += int(d.use)
                    if on:
                        sc.cycles.device = "GPU"
                        print(f"[bridge] Cycles GPU: {typ} ({on} dispositivo/s)", flush=True)
                        try:
                            sc.cycles.denoiser = "OPTIX" if typ == "OPTIX" else "OPENIMAGEDENOISE"
                        except Exception:
                            pass
                        break
                except Exception as e:  # noqa: BLE001
                    print(f"[bridge] {typ} no disponible: {e}", flush=True)
            if sc.cycles.device != "GPU":
                print("[bridge] Sin GPU NVIDIA: Cycles en CPU (lento)", flush=True)
        except Exception as e:  # noqa: BLE001
            print("[bridge] No se pudo configurar Cycles GPU:", e, flush=True)
    else:
        for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
            try:
                sc.render.engine = eng
                break
            except Exception:
                continue
        try:
            sc.eevee.taa_render_samples = max(16, min(samples, 64))
            sc.eevee.use_raytracing = True
        except Exception:
            pass
    r = sc.render
    r.image_settings.file_format = "FFMPEG"
    r.ffmpeg.format = "MPEG4"
    r.ffmpeg.codec = "H264"
    r.ffmpeg.constant_rate_factor = "MEDIUM"
    r.ffmpeg.ffmpeg_preset = "GOOD"
    r.ffmpeg.audio_codec = "NONE"
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass


def progress_handler(scene_index, frames):
    def post(scn, *a):
        log(scene=scene_index, frame=scn.frame_current - scn.frame_start + 1, frames=frames)
    return post


def pick_prop(s, bt):
    kp = (s.get("keyProp") or "").lower()
    t = f"{kp} {(bt or '').lower()} {(s.get('title') or '').lower()}"
    for name, keys in (("sealed_envelope", ("envelope", "sobre", "carta")), ("flashlight", ("flashlight", "linterna")), ("coffee_cup", ("coffee", "cafe", "café", "cup", "taza")),
                       ("fruit_characters", ("fruit", "fruta", "citrus", "fresa", "banana", "frutinovela")), ("tech_monolith", ("tech", "monolith", "server", "phone", "lab", "ia")),
                       ("car_crash", ("car", "crash", "choque", "accident", "road", "highway")), ("wooden_cabin", ("cabin", "cabaña", "house", "forest", "bosque"))):
        if any(k in t for k in keys):
            return name
    return "orb"


def build_scene(job, s, M):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_render(job)
    fps = int(job.get("fps", 30))
    frames = max(1, math.ceil(float(s.get("durationSeconds", 4)) * fps))
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, frames
    build_world(M)
    bt = s.get("backdropType", "")
    tmpl = HERE / "templates" / f"{bt}.blend"
    if bt and tmpl.exists():
        with bpy.data.libraries.load(str(tmpl), link=False) as (src, dst):
            dst.objects = src.objects
        for o in dst.objects:
            if o is not None:
                bpy.context.collection.objects.link(o)
        print(f"[bridge] plantilla {tmpl.name}", flush=True)
    else:
        build_ground(M, bt)
        build_backdrop(bt, M)
    shot = s.get("cameraShot") or "wide_establishing"
    motion = s.get("cameraMotion") or s.get("cameraMove") or "push_in"
    emotion = s.get("emotion", "")
    name = pick_prop(s, bt)
    focus = empty("Focus", (0, 0, 1.3))
    anim = []
    two = shot == "confrontation_two_shot"
    if name == "fruit_characters":
        r, (a, b) = prop_fruits((0, 0, 0), emotion)
        anim += [a, b]
    elif name == "wooden_cabin":
        prop_cabin((0, 4, 0))
        hero = make_hero((0, -1, 0), (0.15, 0.2, 0.35), emotion, math.pi)
        anim.append(hero)
    else:
        hero = make_hero((-0.9 if two else 0, 0, 0), (0.12, 0.18, 0.4), emotion)
        anim.append(hero)
        if two:
            h2 = make_hero((0.9, 0, 0), (0.4, 0.08, 0.1), "smug_villain", math.pi * 0.0, "Rival")
            h2.rotation_euler.z = math.radians(15)
            anim.append(h2)
        pos = (0.7, -0.6, 1.1)
        p = {"sealed_envelope": lambda: prop_envelope(pos), "flashlight": lambda: prop_flashlight(pos), "coffee_cup": lambda: prop_cup((0.7, -0.6, 0.9)),
             "tech_monolith": lambda: prop_monolith((2.2, 1.5, 0)), "car_crash": lambda: prop_car_crash((0, 3, 0)), "orb": lambda: prop_generic(pos, M)}[name]()
        anim.append(p)
        if shot == "prop_detail_insert":
            focus.location = p.location
    # iluminación de tres puntos con sombras suaves
    area_light("Key", (4, -5, 5), focus, M["key"], M["key_e"], 3.0)
    area_light("Fill", (-5, -4, 2.5), focus, tuple(c * 0.8 + 0.1 for c in M["key"]), M["key_e"] * 0.25, 4.0)
    area_light("Rim", (-1, 5, 4.5), focus, M["rim"], M["key_e"] * 0.7, 2.0, kind="SPOT")
    for i, o in enumerate(anim):
        animate_idle(o, frames, phase=i * 1.7)
    build_camera(shot, motion, focus, frames, fps, None)
    return frames


def main():
    argv = sys.argv
    jf = argv[argv.index("--") + 1]
    job = json.loads(Path(jf).read_text())
    out = Path(job.get("outDir") or Path(jf).parent)
    out.mkdir(parents=True, exist_ok=True)
    M0 = MOODS.get(job.get("mood", "upbeat_trivia"), MOODS["upbeat_trivia"])
    for pos, s in enumerate(job["scenes"]):
        idx = int(s.get("index", pos))
        M = MOODS.get(s.get("mood") or job.get("mood"), M0)
        frames = build_scene(job, s, M)
        sc = bpy.context.scene
        sc.render.filepath = str(out / f"scene_{idx}.mp4")
        bpy.app.handlers.render_post.clear()
        bpy.app.handlers.render_post.append(progress_handler(idx, frames))
        log(scene=idx, frame=0, frames=frames)
        bpy.ops.render.render(animation=True)
        log(scene=idx, done=True)
    print("[bridge] trabajo completado", flush=True)


if __name__ == "__main__":
    main()
