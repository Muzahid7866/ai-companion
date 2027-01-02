"""Turns the flat companion-v2 mark into a solid 3D mark and renders it.

blender -b -P scripts/art/logo.py -- test|frames|icon
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import openvdb as vdb

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets'))
SRC = os.path.join(ROOT, 'companion-v2.png')
job = sys.argv[sys.argv.index('--') + 1]
s = reset(320, 48)

img = bpy.data.images.load(SRC)
W, H = img.size
px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)[..., :3]   # row 0 is the bottom
lum = px.max(axis=2)
UNIT = 330.                                 # pixels per Blender unit
CX, CY = 612., H - 650.

def solid(box, radius, flat, step=3):
    """A puffy solid: round at the outline, `flat` squashes its depth."""
    x0, x1, y0, y1 = box
    mask = np.zeros_like(lum); mask[y0:y1, x0:x1] = lum[y0:y1, x0:x1]
    m = np.clip((mask - .25) / .3, 0, 1)
    edge = (m > .5)
    e = edge[1:-1, 1:-1] & ~(edge[:-2, 1:-1] & edge[2:, 1:-1] & edge[1:-1, :-2] & edge[1:-1, 2:])
    py, pxx = np.nonzero(e); pts = np.stack([pxx + 1, py + 1], 1).astype(np.float32)
    gx = np.arange(x0 - 15, x1 + 15, step); gy = np.arange(y0 - 15, y1 + 15, step)
    d = np.empty((len(gx), len(gy)), np.float32)
    for i, x in enumerate(gx):
        dx = (x - pts[:, 0]) ** 2
        for j0 in range(0, len(gy), 64):
            yy = gy[j0:j0 + 64, None]
            d[i, j0:j0 + 64] = np.sqrt((dx[None] + (yy - pts[None, :, 1]) ** 2).min(1))
    inside = edge[np.ix_(np.clip(gy, 0, H - 1), np.clip(gx, 0, W - 1))].T
    d = np.where(inside, d, -d)
    for _ in range(5):                      # softens the ridge and pixel steps
        p = np.pad(d, 1, 'edge')
        d = (p[1:-1, 1:-1] * 4 + p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 8
    top = radius
    q = radius - top * (1 - np.exp(-np.maximum(d, 0) * 1.25 / top)) * 1.0
    q = np.where(d < 0, radius - d, q)
    zn = int(radius * flat / step) + 6
    z = np.arange(-zn, zn + 1) * step / flat
    f = np.sqrt(q[..., None] ** 2 + z[None, None] ** 2) - radius
    g = vdb.FloatGrid(30.); g.copyFromArray(f.astype(np.float32))
    pt, tri, quad = g.convertToPolygons(isovalue=0., adaptivity=0.)
    v = np.empty_like(pt)
    v[:, 0] = (pt[:, 0] * step + gx[0] - CX) / UNIT
    v[:, 2] = (pt[:, 1] * step + gy[0] - CY) / UNIT
    v[:, 1] = (pt[:, 2] - zn) * step / UNIT
    me = bpy.data.meshes.new('logo')
    me.from_pydata(v.tolist(), [], tri.tolist() + quad.tolist()); me.validate()
    return me

mark = solid((270, 950, H - 1062, H - 240), 86, 1.0)
star = solid((680, 835, H - 680, H - 535), 26, 1.0, 1)

# The original artwork is the colour, projected from the front. Edge pixels are pulled in from
# the inside first, so the navy background never bleeds onto the rim.
fill = px.copy(); known = lum > .55
for _ in range(12):
    known &= np.roll(known, 1, 0) & np.roll(known, -1, 0) & np.roll(known, 1, 1) & np.roll(known, -1, 1)
fill[~known] = 0
for _ in range(60):
    k = known.astype(np.float32)
    acc = np.zeros_like(fill); cnt = np.zeros_like(k)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        acc += np.roll(fill * k[..., None], (dy, dx), (0, 1)); cnt += np.roll(k, (dy, dx), (0, 1))
    new = ~known & (cnt > 0)
    fill[new] = acc[new] / cnt[new][:, None]; known |= new
for _ in range(6):                          # no streaks down the sides
    fill = (fill * 2 + np.roll(fill, 2, 0) + np.roll(fill, -2, 0) + np.roll(fill, 2, 1) + np.roll(fill, -2, 1)) / 6
tex = bpy.data.images.new('tex', W, H)
tex.pixels[:] = np.concatenate([fill, np.ones((H, W, 1), np.float32)], 2).ravel()
tex.pack()

m = material('#ffffff', rough=.24, coat=.9)
nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
t = nt.nodes.new('ShaderNodeTexImage'); t.image = tex; t.extension = 'EXTEND'
nt.links.new(t.outputs[0], b.inputs['Base Color'])
nt.links.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .1
uv = mark.uv_layers.new(name='uv')
co = np.empty(len(mark.vertices) * 3, np.float32); mark.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
li = np.empty(len(mark.loops), np.int32); mark.loops.foreach_get('vertex_index', li)
uv.data.foreach_set('uv', np.stack([(co[li, 0] * UNIT + CX) / W, (co[li, 2] * UNIT + CY) / H], 1).astype(np.float32).ravel())

pivot = bpy.data.objects.new('pivot', None); bpy.context.collection.objects.link(pivot)
a = add(mark, m); a.parent = pivot
c = add(star, material('#FFF6DC', rough=.12, coat=1, glow=.55)); c.parent = pivot

cam = bpy.data.cameras.new('c'); co_ = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co_)
s.camera = co_; cam.lens = 112
co_.location = (0, -8.2, .75); co_.rotation_euler = (Vector((0, 0, 0)) - co_.location).to_track_quat('-Z', 'Y').to_euler()

def shoot(path, angle, fmt='WEBP'):
    pivot.rotation_euler = (0, 0, math.radians(angle))
    s.render.image_settings.file_format = fmt
    s.render.image_settings.color_mode = 'RGBA' if s.render.film_transparent else 'RGB'
    if fmt == 'WEBP': s.render.image_settings.quality = 88
    s.render.filepath = path; bpy.ops.render.render(write_still=True)

# 3 degree steps while swaying, 12 degree steps for the rest of the turn. Keep in step with Logo3D.tsx.
ANGLES = list(range(-24, 25, 3)) + list(range(36, 336, 12))
if job == 'test':
    for x in (0, -24, 90): shoot(os.path.join(sys.argv[-1], f'logo{x}.png'), x, 'PNG')
elif job == 'frames':
    out = os.path.join(ROOT, 'logo3d')
    for i, x in enumerate(ANGLES): shoot(os.path.join(out, f'{i:02d}.webp'), x)
elif job == 'icon':
    s.cycles.samples = 160
    s.render.resolution_x = s.render.resolution_y = 1024
    s.render.film_transparent = False
    cam.lens = 62
    w = s.world.node_tree
    # Lighting stays the same, but the camera sees the brand navy.
    lp = w.nodes.new('ShaderNodeLightPath'); bg2 = w.nodes.new('ShaderNodeBackground'); mx = w.nodes.new('ShaderNodeMixShader')
    bg2.inputs[0].default_value = srgb('#0D1329')
    bg = next(n for n in w.nodes if n.type == 'BACKGROUND' and n is not bg2 and n.name != bg2.name)
    out = next(n for n in w.nodes if n.type == 'OUTPUT_WORLD')
    w.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); w.links.new(bg.outputs[0], mx.inputs[1]); w.links.new(bg2.outputs[0], mx.inputs[2])
    w.links.new(mx.outputs[0], out.inputs[0])
    shoot(os.path.join(ROOT, 'companion-3d.png'), -14, 'PNG')
