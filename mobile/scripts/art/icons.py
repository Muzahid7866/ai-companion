"""Renders one 3D object per feature to assets/icons3d.

blender -b -P scripts/art/icons.py -- <output folder> [name ...]
Objects are about two units tall and face -Y. Z is up.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from math import sin, cos, pi

INDIGO, VIOLET, CYAN, BLUE = '#4B4FE0', '#9A4BFF', '#35D6F0', '#3E8BFF'
WHITE, CORAL, GOLD, MINT, NAVY, PAPER = '#F7F8FF', '#FF5C72', '#FFB420', '#1FC8A0', '#1B2250', '#FFFFFF'

def mod(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, b in k.items(): setattr(m, a, b)
    return o
def box(size, mat, loc=(0, 0, 0), rot=(0, 0, 0), r=.1):
    x, y, z = [v / 2 for v in size]
    me = bpy.data.meshes.new('box')
    me.from_pydata([(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], [],
        [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    return mod(add(me, mat, loc, rot), 'BEVEL', width=min(r, min(x, y, z) * .98), segments=6, limit_method='NONE')
def lathe(profile, mat, loc=(0, 0, 0), rot=(0, 0, 0), n=72):
    """Turns (radius, height) points around Z. rot=(90,0,0) points the top at the viewer."""
    v, f = [], []
    for r, z in profile:
        v += [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), z) for i in range(n)]
    for j in range(len(profile) - 1):
        for i in range(n):
            k = (i + 1) % n; f.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    f.append(tuple(range(n))[::-1]); f.append(tuple((len(profile) - 1) * n + i for i in range(n)))
    me = bpy.data.meshes.new('lathe'); me.from_pydata(v, [], f)
    return add(me, mat, loc, rot)
def disc(radius, depth, mat, loc=(0, 0, 0), rot=(90, 0, 0), r=.06):
    r = min(r, depth / 2, radius * .98); h = depth / 2
    arc = [(radius - r + r * sin(a), h - r + r * cos(a)) for a in [pi / 2 * i / 7 for i in range(8)]]
    return lathe([(x, -z) for x, z in arc] + arc[::-1], mat, loc, rot)
def ball(radius, mat, loc=(0, 0, 0), scale=(1, 1, 1)):
    o = lathe([(max(radius * sin(pi * i / 32), 1e-4), -radius * cos(pi * i / 32)) for i in range(33)], mat, loc)
    o.scale = scale; return o
def curve(points, mat, depth=.1, closed=False, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    """A round tube through (x, y, z) points."""
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = depth; c.bevel_resolution = 8
    c.use_fill_caps = True; c.resolution_u = 16
    sp = c.splines.new('NURBS' if smooth else 'POLY'); sp.points.add(len(points) - 1)
    for p, q in zip(sp.points, points): p.co = (*q, 1)
    sp.use_cyclic_u = closed
    if smooth: sp.use_endpoint_u = not closed; sp.order_u = 4
    if hasattr(sp, 'use_smooth'): sp.use_smooth = True
    o = add(c, mat, loc, rot)
    if not closed:
        for q in (points[0], points[-1]):
            b = ball(depth, mat, q); b.parent = o
    return o
def ring(radius, mat, depth, a0=0, a1=360, loc=(0, 0, 0), rot=(0, 0, 0)):
    full = a1 - a0 == 360; n = 72
    pts = [(radius * cos(math.radians(a0 + (a1 - a0) * i / n)), 0, radius * sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n if full else n + 1)]
    return curve(pts, mat, depth, full, loc, rot)
def slab(points, mat, depth=.2, r=.07, loc=(0, 0, 0), rot=(0, 0, 0), corner=.1):
    """A flat (x, z) outline given thickness, with rounded corners and edges."""
    out, n = [], len(points)
    for i in range(n):
        p, a, b = [Vector(points[j % n]) for j in (i, i - 1, i + 1)]
        ca, cb = corner, corner
        if corner:
            s = p + (a - p).normalized() * min(ca, (a - p).length * .45); e = p + (b - p).normalized() * min(cb, (b - p).length * .45)
            out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e for t in [k / 6 for k in range(7)]]
        else: out.append(p)
    c = bpy.data.curves.new('slab', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    c.extrude = max(depth / 2 - r, 0); c.bevel_depth = r; c.bevel_resolution = 6; c.offset = -r
    sp = c.splines.new('POLY'); sp.points.add(len(out) - 1)
    for p, q in zip(sp.points, out): p.co = (q[0], q[1], 0, 1)
    sp.use_cyclic_u = True
    o = add(c, mat); R = Matrix.Rotation(pi / 2, 4, 'X')
    o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X') @ R
    return o
def check(mat, loc, k=1., depth=.07):
    return curve([(-.22 * k, 0, .0), (-.06 * k, 0, -.17 * k), (.25 * k, 0, .19 * k)], mat, depth, loc=loc)
def shiny(c, g=None, **k): return material(c, grad=g, **k)
def gold(): return material('#FFC53D', rough=.22, metal=.45, coat=.8)
def steel(): return material('#C9D2EA', rough=.16, metal=1, coat=.3)
def star_points(R, r, n=5, turn=90):
    return [((R if i % 2 == 0 else r) * cos(math.radians(turn + 180 / n * i)), (R if i % 2 == 0 else r) * sin(math.radians(turn + 180 / n * i))) for i in range(n * 2)]

def agenda():
    box((1.9, .42, 1.8), shiny(WHITE), (0, 0, -.1), r=.2)
    box((1.92, .46, .56), shiny(CORAL, '#FF8A5C'), (0, 0, .58), r=.2)
    for x in (-.5, .5): curve([(x, -.05, .7), (x, -.05, 1.05)], steel(), .085)
    for i in range(4):
        for j in range(3):
            hit = (i, j) == (2, 1)
            box((.27, .1, .25), shiny(INDIGO if hit else '#C4CBEC'), (-.6 + .4 * i, -.22, .1 - .36 * j), r=.05)
def library():
    for i, (c, w) in enumerate(((INDIGO, 1.8), (CORAL, 1.6), (MINT, 1.75))):
        z = -.85 + .4 * i; x = (-.08, .06, -.02)[i]
        box((w, 1.1, .36), shiny(c), (x, 0, z), r=.07)
        box((w - .1, 1.06, .24), material(PAPER, rough=.6, coat=0), (x + .09, -.06, z), r=.02)
    ring(.47, steel(), .1, loc=(.18, -.72, .5), rot=(0, 0, 0))
    disc(.46, .06, material('#BFE9FF', rough=.02, glass=.75, coat=1), (.18, -.72, .5))
    curve([(.53, -.72, .14), (.95, -.72, -.32)], shiny(NAVY), .14)
def journal():
    box((1.5, .44, 1.95), shiny(VIOLET, INDIGO), (-.1, .0, 0), (0, 0, 12), r=.12)
    box((1.42, .3, 1.84), material(PAPER, rough=.6, coat=0), (-.02, .0, 0), (0, 0, 12), r=.03)
    box((.16, .5, 1.97), shiny(NAVY), (-.72, -.13, 0), (0, 0, 12), r=.07)
    slab([(-.25, .2), (.25, .2), (.25, -.2), (-.25, -.2)], gold(), .12, .04, (.0, -.25, .42), (0, 0, 12))
    for p0, p1, c, d in (((.35, -.62, -.72), (.98, -.55, .62), shiny(CYAN), .12), ((.98, -.55, .62), (1.06, -.54, .8), shiny(CORAL), .125)):
        curve([p0, p1], c, d)
    o = lathe([(.005, 0), (.118, .3)], gold(), (.23, -.632, -.98)); o.rotation_euler = (Vector((.63, .07, 1.34))).to_track_quat('Z', 'Y').to_euler()
def focus():
    disc(.95, .5, shiny(INDIGO, VIOLET), (0, 0, -.12), r=.2)
    disc(.74, .12, shiny(WHITE), (0, -.24, -.12), r=.05)
    for i in range(12):
        a = i * pi / 6; k = .6
        ball(.045 if i % 3 else .065, shiny(NAVY if i % 3 == 0 else '#A9B2DC'), (k * sin(a), -.31, -.12 + k * cos(a)))
    curve([(0, -.35, -.12), (0, -.35, .3)], shiny(NAVY), .05); curve([(0, -.36, -.12), (.28, -.36, .04)], shiny(CORAL), .05)
    ball(.09, gold(), (0, -.36, -.12))
    curve([(0, 0, .8), (0, 0, 1.02)], steel(), .1); disc(.24, .2, gold(), (0, 0, 1.1), (0, 0, 0), r=.07)
    curve([(.68, 0, .62), (.82, 0, .76)], steel(), .1)
def breathe():
    # A lotus: a back, middle and front ring of petals.
    def petal(w, h, mat, yaw, lean, y):
        n, m = 14, 9; v, f = [], []
        for i in range(n + 1):
            t = i / n; ww = w * sin(pi * min(t * .93 + .07, 1)) ** .75
            for j in range(m + 1):
                u = j / m * 2 - 1; cup = .32 * w * (u * u) * (1 - .3 * t)
                v.append((u * ww, -cup + .14 * sin(pi * t), h * t))
        for i in range(n):
            for j in range(m): a = i * (m + 1) + j; f.append((a, a + 1, a + m + 2, a + m + 1))
        me = bpy.data.meshes.new('p'); me.from_pydata(v, [], f); o = add(me, mat)
        o.matrix_world = Matrix.Translation((0, y, -.62)) @ Matrix.Rotation(math.radians(yaw), 4, 'Y') @ Matrix.Rotation(math.radians(lean), 4, 'X')
        mod(o, 'SOLIDIFY', thickness=.09, offset=0); mod(o, 'SUBSURF', levels=2, render_levels=2)
    for yaw in (-34, 34, 0): petal(.42, 1.6, shiny(VIOLET, '#C98BFF', rough=.35), yaw, 0, .22)
    for yaw in (-64, 64, -20, 20): petal(.4, 1.34, shiny(INDIGO, '#8FA0FF', rough=.35), yaw, 10, .0)
    for yaw in (-84, 84, -46, 46, 0): petal(.36, 1.04, shiny(BLUE, CYAN, rough=.35), yaw, 22, -.22)
    ball(.2, gold(), (0, -.42, -.42))
def kits():
    box((1.5, .26, 2.0), shiny(INDIGO, BLUE), (0, .08, 0), r=.14)
    box((1.24, .1, 1.62), material(PAPER, rough=.5, coat=.1), (0, -.09, -.08), r=.05)
    box((.66, .26, .3), steel(), (0, -.1, .92), r=.09); ball(.1, shiny(NAVY), (0, -.2, 1.0))
    for i, c in enumerate((MINT, MINT, '#C4CBEC')):
        z = .46 - .5 * i
        box((.3, .1, .3), shiny(c), (-.38, -.17, z), r=.05)
        if i < 2: check(shiny(WHITE), (-.38, -.24, z), .42, .035)
        curve([(-.06, -.15, z), (.42 - .1 * i, -.15, z)], shiny('#AEB7E4'), .055)
def bubble(mat, w, h, loc, tail=-1, d=.42):
    box((w, d, h), mat, loc, r=min(h, w) * .42 if d > .8 else .2)
    slab([(0, .3), (.45 * -tail, .3), (.06 * tail, -.28)], mat, d * .7, .03, (loc[0] + tail * w * .26, loc[1], loc[2] - h / 2 - .02), corner=.14)
def prompts():
    bubble(shiny(VIOLET, INDIGO), 1.5, 1.05, (.32, .3, .42), 1)
    bubble(shiny(BLUE, CYAN), 1.55, 1.05, (-.25, -.3, -.28), -1)
    for i in range(3): ball(.12, shiny(WHITE), (-.65 + .4 * i, -.54, -.28))
def decisions():
    g = gold()
    disc(.6, .2, shiny(INDIGO), (0, 0, -1.0), (0, 0, 0), r=.09); disc(.34, .2, shiny(VIOLET), (0, 0, -.86), (0, 0, 0), r=.09)
    curve([(0, 0, -.9), (0, 0, .78)], g, .085); ball(.15, g, (0, 0, .88))
    curve([(-.86, 0, .5), (0, 0, .68), (.86, 0, .86)], g, .07)
    for x, z, c in ((-.86, .5, CYAN), (.86, .86, CORAL)):
        for dx in (-.34, .34): curve([(x, 0, z), (x + dx, 0, z - .78)], steel(), .022)
        lathe([(.02, -.24), (.2, -.21), (.34, -.11), (.42, .02), (.4, .035), (.3, -.06), (.02, -.14)], shiny(c), (x, 0, z - .8))
        ball(.19, shiny(WHITE), (x, 0, z - .8 + .05))
def favorites():
    slab(star_points(1.25, .68), material('#FFC53D', rough=.18, metal=.3, coat=1), .6, .16, (0, 0, -.08), (0, 0, 14), .36)
def person(mat, skin, loc, k=1.):
    x, y, z = loc
    ball(.36 * k, skin, (x, y, z + .55 * k))
    prof = [(.005, .2)] + [(.62 * k * sin(a), .2 * k + .0 + (-.2 + .0) * 0 - .62 * k * (1 - cos(a)) * .82) for a in [pi / 2 * i / 12 for i in range(1, 13)]] + [(.62 * k, -.72 * k), (.55 * k, -.8 * k), (.005, -.8 * k)]
    prof[0] = (.005, .2 * k)
    o = lathe(prof[::-1], mat, (x, y, z)); o.scale = (1, .72, 1)
def meetings():
    skin = '#FFD2B0'
    person(shiny(CORAL), shiny('#C98A62', rough=.4), (-.68, .45, .12), .8)
    person(shiny(MINT), shiny('#8D5A3C', rough=.4), (.68, .45, .12), .8)
    person(shiny(INDIGO, VIOLET), shiny(skin, rough=.4), (0, -.3, -.12), 1.)
def profile():
    person(shiny(INDIGO, CYAN), shiny('#FFD2B0', rough=.4), (0, 0, -.1), 1.35)
def goals():
    for r, c, y in ((1.0, CORAL, 0), (.76, WHITE, -.07), (.52, CORAL, -.14), (.27, WHITE, -.21)): disc(r, .3, shiny(c), (0, y, 0), r=.06)
    ball(.1, gold(), (0, -.38, 0))
    a, b = Vector((0, -.42, 0)), Vector((.72, -1.25, .72)); curve([a, b], steel(), .05)
    d = (b - a).normalized()
    for t in (0, 120, 240):
        p = d.cross(Vector((0, 0, 1))).normalized(); p.rotate(Matrix.Rotation(math.radians(t), 3, d))
        me = bpy.data.meshes.new('fin'); q = [b - d * .3, b - d * .12 + p * .26, b + d * .16 + p * .26, b + d * .04]
        me.from_pydata([tuple(x) for x in q], [], [(0, 1, 2, 3)]); mod(add(me, shiny(INDIGO)), 'SOLIDIFY', thickness=.05, offset=0)
def memory():
    slab([(-.68, 1.05), (.68, 1.05), (.68, -1.05), (0, -.5), (-.68, -1.05)], shiny(VIOLET, CYAN), .5, .09, (0, 0, 0), (0, 0, 16), .32)
    slab(star_points(.38, .2), gold(), .16, .04, (-.06, -.3, .36), (0, 0, 16), .1)
def habits():
    for a0, c, g in ((20, CYAN, BLUE), (200, VIOLET, INDIGO)):
        m = shiny(c, g); ring(.8, m, .15, a0, a0 + 128)
        e = math.radians(a0 + 128); p = Vector((.8 * cos(e), 0, .8 * sin(e))); t = Vector((-sin(e), 0, cos(e)))
        o = lathe([(.33, 0), (.35, .03), (.33, .07), (.05, .5), (.005, .53)], m, p - t * .04); o.rotation_euler = t.to_track_quat('Z', 'Y').to_euler()
    disc(.44, .24, shiny(MINT), (0, 0, 0), r=.1); check(shiny(WHITE), (-.02, -.17, .0), .85, .07)
def mood():
    ball(1, shiny(GOLD, '#FFD75A', rough=.22, coat=1))
    for x in (-.34, .34): ball(.14, shiny(NAVY, coat=1), (x, -.88, .24), (.85, .6, 1.3))
    pts = []
    for i in range(25):
        a = math.radians(205 + 130 * i / 24); x, z = .56 * cos(a), .02 + .56 * sin(a); pts.append((x, -math.sqrt(1.0 - x * x - z * z) - .005, z))
    curve(pts, shiny(NAVY), .062)
    for x in (-.62, .62): ball(.15, shiny(CORAL, rough=.5, coat=.1), (x, -.735, -.06), (1, .35, .7))
def voice():
    lathe([(.005, .0)] + [(.42 * sin(a), .42 - .42 * cos(a)) for a in [pi / 2 * i / 10 for i in range(1, 11)]] + [(.42, .62)], shiny(INDIGO, VIOLET), (0, 0, -.32))
    st = material('#AEB9DA', rough=.3, metal=1, coat=.2)
    lathe([(.42, 0)] + [(.42 * cos(a), .34 + .42 * sin(a)) for a in [pi / 2 * i / 10 for i in range(11)]], st, (0, 0, .36))
    for i in range(5): ring(.425 if i < 3 else (.39, .28)[i - 3], shiny(NAVY), .018, loc=(0, 0, .46 + .13 * i), rot=(90, 0, 0))
    ring(.43, gold(), .045, loc=(0, 0, .31), rot=(90, 0, 0))
    ring(.66, steel(), .06, 180, 360, loc=(0, 0, .0)); curve([(0, 0, -.66), (0, 0, -.95)], steel(), .07)
    disc(.44, .14, shiny(INDIGO), (0, 0, -1.02), (0, 0, 0), r=.06)
def coach():
    box((2.0, .62, 1.3), shiny('#B4632F', '#D9853F', rough=.36), (0, 0, -.15), r=.2)
    box((2.04, .68, .5), shiny('#8B451D', rough=.36), (0, 0, .22), r=.16)
    curve([(-.38, 0, .45), (-.38, 0, .8), (.38, 0, .8), (.38, 0, .45)], shiny(NAVY), .085)
    box((.34, .16, .34), gold(), (0, -.36, -.06), r=.06)
def home():
    box((1.45, 1.0, 1.15), shiny(WHITE), (0, 0, -.42), r=.1)
    slab([(-1.1, .12), (0, 1.05), (1.1, .12), (.88, -.06), (0, .68), (-.88, -.06)], shiny(INDIGO, VIOLET), 1.25, .07, corner=.07)
    slab([(-.74, .05), (0, .7), (.74, .05)], shiny(WHITE), .98, .02, corner=.02)
    box((.4, .12, .68), shiny(CORAL), (0, -.5, -.64), r=.06); ball(.045, gold(), (.11, -.58, -.64))
    disc(.17, .1, shiny(CYAN, glow=.3), (0, -.5, .22))
def chat():
    bubble(shiny(INDIGO, CYAN), 2.0, 1.4, (0, 0, .15), -1, .55)
    for i in range(3): ball(.16, shiny(WHITE), (-.52 + .52 * i, -.3, .15))
def lock():
    ring(.5, steel(), .13, 0, 180, loc=(0, 0, .4)); [curve([(x, 0, .42), (x, 0, 0)], steel(), .13) for x in (-.5, .5)]
    box((1.6, .7, 1.25), shiny(INDIGO, VIOLET), (0, 0, -.42), r=.24)
    disc(.2, .1, gold(), (0, -.36, -.32)); box((.14, .1, .4), gold(), (0, -.36, -.55), r=.05)
def bell():
    k = [(.8, -.64), (.9, -.63), (.95, -.55), (.9, -.46), (.74, -.24), (.65, .1), (.58, .4), (.43, .66), (.2, .8), (.005, .83)]
    k = [k[0]] + k + [k[-1]]; prof = [(.005, -.62)]
    for a, b, c, d in zip(k, k[1:], k[2:], k[3:]):      # Catmull-Rom, so the side is one smooth sweep
        for t in [i / 8 for i in range(8)]:
            prof.append(tuple(max(.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3), -9 if n else .005) for n in (0, 1)))
    lathe(prof, gold())
    ball(.2, shiny(CORAL), (0, 0, -.74)); ring(.13, gold(), .055, loc=(0, 0, .93))
def sun():
    ball(.56, shiny(GOLD, '#FFD75A', coat=1))
    for i in range(8):
        a = i * pi / 4; curve([(.8 * cos(a), 0, .8 * sin(a)), (1.04 * cos(a), 0, 1.04 * sin(a))], shiny('#FF9A3C'), .1)
def shield():
    slab([(0, 1.1), (.45, .9), (.9, .82), (.9, .1), (.72, -.5), (0, -1.1), (-.72, -.5), (-.9, .1), (-.9, .82), (-.45, .9)], shiny(INDIGO, CYAN), .5, .15, (0, 0, 0), (0, 0, 12), .22)
    check(shiny(WHITE), (-.05, -.33, .0), 1.5, .1)

def key():
    g = gold(); ring(.42, g, .15, loc=(-.55, 0, .55)); curve([(-.25, 0, .25), (.85, 0, -.85)], g, .12)
    for k in (.45, .8): curve([(k, 0, -k), (k + .26, 0, -k + .26)], g, .1)
def phone():
    box((1.1, .2, 2.1), shiny(NAVY), (0, 0, 0), (0, 0, 14), r=.16)
    box((.98, .06, 1.96), shiny(INDIGO, CYAN, glow=.0), (-.022, -.09, 0), (0, 0, 14), r=.1)
    curve([(-.2, -.1, .84), (.14, -.02, .84)], shiny(NAVY), .05)
    disc(.27, .1, shiny(MINT), (-.03, -.16, .1), (90, 0, 14)); check(shiny(WHITE), (-.05, -.25, .1), .55, .04)
def eye():
    ball(.95, shiny(WHITE, coat=1))
    disc(.52, .24, shiny(INDIGO, CYAN), (-.24, -.76, .2), (73, 0, -18), r=.1); ball(.27, shiny(NAVY, coat=1), (-.28, -.84, .23)); ball(.08, shiny(WHITE, glow=.6), (-.42, -1.06, .38))
def globe():
    ball(.9, shiny(BLUE, CYAN))
    w = shiny(WHITE); ring(.9, w, .035, rot=(90, 0, 0)); ring(.9, w, .035, rot=(0, 0, 90)); ring(.9, w, .035, rot=(0, 0, 30)); ring(.9, w, .035, rot=(0, 0, -30))
    for z in (-.48, .48): ring(math.sqrt(.81 - z * z), w, .035, loc=(0, 0, z), rot=(90, 0, 0))
def chart():
    for x, h, c, g in ((-.68, .8, CYAN, BLUE), (0, 1.35, BLUE, INDIGO), (.68, 1.9, VIOLET, INDIGO)): box((.5, .5, h), shiny(c), (x, 0, -.95 + h / 2), r=.12)
def face(lo, hi, mouth, eyes=1.3, blush=False):
    ball(1, shiny(lo, hi, rough=.22, coat=1))
    for x in (-.34, .34): ball(.14, shiny(NAVY, coat=1), (x, -.9, .2), (.9, .6, eyes))
    pts = []
    for i in range(25):
        u = i / 12 - 1; x = .44 * u; z = -.34 + mouth * (u * u - .5); pts.append((x, -math.sqrt(1 - x * x - z * z) - .005, z))
    curve(pts, shiny(NAVY), .062)
    if blush:
        for x in (-.64, .64): ball(.15, shiny(CORAL, rough=.5, coat=.1), (x, -.72, -.08), (1, .35, .7))
def mood1():
    face('#5C74E8', '#8FA4FF', -.3); ball(.13, shiny(CYAN, coat=1), (.5, -.87, -.1), (.8, .6, 1.3))
def mood2(): face('#3FA9E8', '#86D3FF', -.16)
def mood3(): face('#AEB4D6', '#DADFF5', 0)
def mood4(): face('#FFB420', '#FFD75A', .18)
def mood5(): face('#FF9A2E', '#FFD24A', .34, 1.0, True)

ALL = [key, phone, eye, globe, chart, mood1, mood2, mood3, mood4, mood5, agenda, library, journal, focus, breathe, kits, prompts, decisions, favorites, meetings, goals, memory, habits, mood,
       voice, coach, profile, home, chat, lock, bell, sun, shield]
args = sys.argv[sys.argv.index('--') + 1:]
for make in ALL:
    if args[1:] and make.__name__ not in args[1:]: continue
    s = reset(288, 40); make()
    bpy.context.view_layer.update()
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(o); s.camera = o
    cam.type = 'ORTHO'
    d = Vector((-.34, -1, .3)).normalized(); rot = (-d).to_track_quat('-Z', 'Y'); inv = rot.inverted()
    dg = bpy.context.evaluated_depsgraph_get(); pts = []
    for ob in s.objects:
        if ob.type not in ('MESH', 'CURVE'): continue
        e = ob.evaluated_get(dg); me = e.to_mesh()
        pts += [inv @ (e.matrix_world @ v.co) for v in me.vertices]; e.to_mesh_clear()
    x = [p.x for p in pts]; y = [p.y for p in pts]
    cam.ortho_scale = max(max(x) - min(x), max(y) - min(y)) * 1.06
    o.location = rot @ Vector(((max(x) + min(x)) / 2, (max(y) + min(y)) / 2, 12)); o.rotation_euler = rot.to_euler()
    f = s.render.image_settings; f.file_format = 'WEBP'; f.color_mode = 'RGBA'; f.quality = 90
    s.render.filepath = os.path.join(args[0], make.__name__ + '.webp'); bpy.ops.render.render(write_still=True)
