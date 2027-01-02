"""Shared Blender helpers for the app's 3D art. Run through logo.py and icons.py."""
import bpy, math
import numpy as np
from mathutils import Vector, Matrix

def reset(size, samples=64):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 8
    s.render.resolution_x = s.render.resolution_y = size
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.render.use_persistent_data = True
    w = bpy.data.worlds.new('w'); s.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = next((n for n in nt.nodes if n.type == 'BACKGROUND'), None) or nt.nodes.new('ShaderNodeBackground')
    out = next((n for n in nt.nodes if n.type == 'OUTPUT_WORLD'), None) or nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(bg.outputs[0], out.inputs[0])
    bg.inputs[0].default_value = (.62, .68, 1, 1)
    bg.inputs[1].default_value = .55
    light('key', (-4, -6, 6), 5, 620, (1, .97, .93))
    light('fill', (6, -5, 1), 5, 190, (.72, .78, 1))
    light('rim', (3, 5, 5), 4, 620, (.72, .62, 1))
    light('strip', (-3.2, -6, 1), 1.1, 110, (1, 1, 1), 5)
    return s

def light(name, pos, size, power, color, size_y=None):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.size = size; l.color = color
    if size_y: l.shape = 'RECTANGLE'; l.size_y = size_y
    o = bpy.data.objects.new(name, l); bpy.context.collection.objects.link(o)
    o.location = pos
    o.rotation_euler = (-Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    return o

def srgb(h):
    h = h.lstrip('#')
    v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v) + (1,)

def material(color, rough=.26, metal=0., coat=.6, glass=0., glow=0., grad=None):
    """grad: second colour, blended from the bottom to the top of the object."""
    m = bpy.data.materials.new('m'); m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .08
    b.inputs['Transmission Weight'].default_value = glass
    if glow:
        b.inputs['Emission Color'].default_value = srgb(color)
        b.inputs['Emission Strength'].default_value = glow
    if grad:
        geo = nt.nodes.new('ShaderNodeNewGeometry')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        ramp = nt.nodes.new('ShaderNodeMapRange')
        ramp.inputs['From Min'].default_value = -1; ramp.inputs['From Max'].default_value = 1
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        cols = [i for i in mix.inputs if i.type == 'RGBA']
        cols[0].default_value = srgb(color); cols[1].default_value = srgb(grad)
        nt.links.new(geo.outputs['Position'], sep.inputs[0])
        nt.links.new(sep.outputs['Z'], ramp.inputs['Value'])
        nt.links.new(ramp.outputs[0], mix.inputs[0])
        nt.links.new([o for o in mix.outputs if o.type == 'RGBA'][0], b.inputs['Base Color'])
    return m

def add(mesh, mat, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    o = bpy.data.objects.new('o', mesh); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = [math.radians(a) for a in rot]
    if mat: o.data.materials.append(mat)
    if smooth and hasattr(mesh, 'polygons'):
        for p in mesh.polygons: p.use_smooth = True
    return o
