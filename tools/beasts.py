#!/usr/bin/env python3
"""Builds the island's animals as skinned meshes: roe deer, lynx, mountain hare, red squirrel,
hazel grouse, song thrush, hooded crow, herring gull, and in the sea the shark, perch and
herring.

Each animal is a skeleton plus a set of soft primitives (tapered capsules and ellipsoids,
each tied to one bone) blended into one surface with a smooth minimum and meshed with
marching cubes. Thin parts (ears, eyes, wing and tail feathers, fins) are added as explicit
geometry. Every vertex gets a coat colour from the animal's markings and up to four bone
weights from its distance to the primitives, so legs, necks, tails, wings and spines bend
smoothly. All shapes, markings and textures are generated here; no outside assets.

  python3 tools/beasts.py OUT_DIR [--preview DIR] [--only deer,hare]

Writes OUT_DIR/beasts.bin, beasts.json and fur.webp / fur-n.webp / feather.webp.
"""
import sys, os, json, math
import numpy as np
from PIL import Image
from skimage.measure import marching_cubes
from scipy import sparse
import fast_simplification

OUT = sys.argv[1]
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None

# ---------------------------------------------------------------- helpers
def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def noise3(P, freq, seed=0):
    r = np.random.default_rng(seed)
    perm = r.random(4096).astype(np.float32)
    q = P * freq
    i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f)
    h = lambda a, b, c: perm[((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & 4095]
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * h(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz)
    return out

def save_webp(arr, path, alpha=False, quality=88):
    arr = np.clip(arr, 0, 1)
    im = Image.fromarray((arr[..., :4 if alpha else 3] * 255 + .5).astype(np.uint8), 'RGBA' if alpha else 'RGB')
    im.save(path, 'WEBP', quality=quality, method=6)

def mirror(p):
    return (-p[0], p[1], p[2])

class Shape:
    """Skeleton, soft primitives and extra geometry of one animal."""
    def __init__(self, name):
        self.name = name; self.bones = []; self.prims = []; self.extra = []
    def bone(self, name, head, parent=None):
        self.bones.append(dict(name=name, head=list(map(float, head)), parent=-1 if parent is None else self.index(parent)))
        return name
    def index(self, name):
        return [b['name'] for b in self.bones].index(name)
    def cone(self, a, b, ra, rb, bone, k=None, flat=1.):
        self.prims.append(('cone', np.array(a, float), np.array(b, float), ra, rb, self.index(bone), k, flat))
    def ell(self, c, r, bone, k=None, rot=0.):
        self.prims.append(('ell', np.array(c, float), np.array(r, float), rot, None, self.index(bone), k))
    def sides(self, fn):
        fn(1); fn(-1)

def prim_dist(p, P):
    if p[0] == 'cone':
        _, a, b, ra, rb, _, _, flat = p
        if flat != 1:
            P = P.copy(); P[:, 0] = a[0] + (P[:, 0] - a[0]) * flat
        ba = b - a; L2 = ba @ ba
        t = np.clip(((P - a) @ ba) / L2, 0, 1)
        q = P - a - t[:, None] * ba
        return np.linalg.norm(q, axis=1) - (ra + (rb - ra) * t)
    _, c, r, rot, _, _, _ = p
    Q = P - c
    if rot:
        cs, sn = math.cos(rot), math.sin(rot)
        Q = np.stack([Q[:, 0], cs * Q[:, 1] + sn * Q[:, 2], -sn * Q[:, 1] + cs * Q[:, 2]], 1)
    k0 = np.linalg.norm(Q / r, axis=1)
    return (k0 - 1) * r.min()

def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)

def field(shape, P, k):
    d = None
    for p in shape.prims:
        di = prim_dist(p, P)
        d = di if d is None else smin(d, di, p[6] or k)
    return d

def taubin(V, F, iters=6, lam=.5, mu=-.53):
    n = len(V)
    i = np.concatenate([F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]])
    j = np.concatenate([F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]])
    A = sparse.coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
    A.data[:] = 1
    deg = np.asarray(A.sum(1)).ravel()
    for _ in range(iters):
        for s in (lam, mu):
            avg = (A @ V) / np.maximum(deg, 1)[:, None]
            V = V + s * (avg - V)
    return V

def normals(V, F):
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for c in range(3):
        np.add.at(N, F[:, c], fn)
    L = np.linalg.norm(N, axis=1, keepdims=True)
    N = np.where(L > 1e-9, N / np.maximum(L, 1e-12), [0., 1., 0.])
    return N

def surface(shape, h, k=.025, smooth=4):
    lo = np.min([np.minimum(p[1], p[2]) - max(p[3], p[4] or 0) - .05 if p[0] == 'cone' else p[1] - p[2] - .05 for p in shape.prims], 0)
    hi = np.max([np.maximum(p[1], p[2]) + max(p[3], p[4] or 0) + .05 if p[0] == 'cone' else p[1] + p[2] + .05 for p in shape.prims], 0)
    axes = [np.arange(lo[i], hi[i] + h, h) for i in range(3)]
    G = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
    D = field(shape, G, k).reshape(len(axes[0]), len(axes[1]), len(axes[2]))
    V, F, _, _ = marching_cubes(D, 0, spacing=(h, h, h))
    V = V + lo
    F = F.astype(np.int64)
    V = taubin(V, F, smooth)
    return V, F

def weights_from(shape, V, sharp=3., reach=.004):
    nb = len(shape.bones)
    W = np.zeros((len(V), nb))
    for p in shape.prims:
        d = np.maximum(prim_dist(p, V), 0)
        W[:, p[5]] += 1 / (reach + d) ** sharp
    return W / W.sum(1, keepdims=True)

def rigid(n, bone, nb):
    W = np.zeros((n, nb)); W[:, bone] = 1; return W

def sphere(c, r, rows=8, cols=12):
    pos, tri = [], []
    for i in range(rows + 1):
        th = math.pi * i / rows
        for j in range(cols + 1):
            ph = 2 * math.pi * j / cols
            pos.append([c[0] + r * math.sin(th) * math.cos(ph), c[1] + r * math.cos(th), c[2] + r * math.sin(th) * math.sin(ph)])
    for i in range(rows):
        for j in range(cols):
            a = i * (cols + 1) + j; b = a + cols + 1
            tri += [[a, a + 1, b], [a + 1, b + 1, b]]
    return np.array(pos), np.array(tri)

def sheet(outline, thick=0.):
    """A flat or cupped double-sided sheet from a closed outline (fan from its centroid)."""
    P = np.array(outline, float); c = P.mean(0)
    n = len(P)
    # Front and back get their own vertices so each side keeps its own normal.
    V = np.vstack([c, P, c, P]); F = []
    for i in range(n):
        a, b = 1 + i, 1 + (i + 1) % n
        F.append([0, a, b]); F.append([n + 1, n + 1 + b, n + 1 + a])
    return V, np.array(F)

def tube(path, radii, sides=8):
    path = np.asarray(path, float); pos, tri = [], []
    for i, p in enumerate(path):
        t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; t /= np.linalg.norm(t)
        a = np.cross(t, [1, 0, 0] if abs(t[0]) < .9 else [0, 1, 0]); a /= np.linalg.norm(a); b = np.cross(t, a)
        for k in range(sides):
            ang = 2 * math.pi * k / sides
            pos.append(p + (a * math.cos(ang) + b * math.sin(ang)) * radii[i])
    for i in range(len(path) - 1):
        for k in range(sides):
            a0 = i * sides + k; a1 = i * sides + (k + 1) % sides
            tri += [[a0, a0 + sides, a1], [a1, a0 + sides, a1 + sides]]
    pos.append(path[0]); pos.append(path[-1]); s0, s1 = len(pos) - 2, len(pos) - 1
    L = len(path) - 1
    for k in range(sides):
        tri.append([s0, k, (k + 1) % sides]); tri.append([s1, L * sides + (k + 1) % sides, L * sides + k])
    return np.array(pos), np.array(tri)

# ---------------------------------------------------------------- the animals
def roe_deer():
    s = Shape('deer')
    s.bone('root', (0, .88, .32)); s.bone('spine', (0, .88, 0), 'root'); s.bone('chest', (0, .89, -.3), 'spine')
    s.bone('neck', (0, .95, -.46), 'chest'); s.bone('head', (0, 1.22, -.66), 'neck'); s.bone('tail', (0, .93, .58), 'root')
    for sd, n in ((1, 'L'), (-1, 'R')):
        x = .1 * sd
        s.bone('ear.' + n, (.05 * sd, 1.33, -.655), 'head')
        s.bone('arm.' + n, (x, .84, -.4), 'chest'); s.bone('fore.' + n, (x, .53, -.37), 'arm.' + n)
        s.bone('cannon.' + n, (x, .3, -.38), 'fore.' + n); s.bone('hoof.' + n, (x, .065, -.39), 'cannon.' + n)
        s.bone('thigh.' + n, (x, .88, .42), 'root'); s.bone('shank.' + n, (x, .57, .32), 'thigh.' + n)
        s.bone('hock.' + n, (x, .37, .5), 'shank.' + n); s.bone('hind.' + n, (x, .065, .47), 'hock.' + n)
    # body: a deep chest and belly, so the deer stands on its legs rather than on stilts
    s.ell((0, .87, .42), (.125, .165, .18), 'root'); s.ell((0, .8, .06), (.15, .21, .31), 'spine')
    s.ell((0, .77, -.28), (.14, .23, .2), 'chest'); s.ell((0, .9, -.34), (.08, .06, .14), 'chest')
    s.ell((0, .68, -.06), (.12, .12, .24), 'spine')
    for sd in (1, -1):
        s.ell((.07 * sd, .83, .42), (.075, .16, .13), 'thigh.' + ('L' if sd > 0 else 'R'))
        s.ell((.075 * sd, .8, -.37), (.06, .14, .09), 'arm.' + ('L' if sd > 0 else 'R'))
    # neck and head
    s.cone((0, .92, -.4), (0, 1.17, -.63), .115, .058, 'neck'); s.cone((0, .82, -.44), (0, 1.1, -.67), .085, .05, 'neck')
    s.ell((0, 1.265, -.685), (.068, .072, .088), 'head'); s.cone((0, 1.255, -.73), (0, 1.19, -.865), .053, .03, 'head')
    s.ell((0, 1.2, -.765), (.041, .035, .08), 'head'); s.ell((0, 1.295, -.66), (.052, .04, .056), 'head')
    s.cone((0, .93, .56), (0, .9, .62), .03, .018, 'tail')
    # legs
    for sd, n in ((1, 'L'), (-1, 'R')):
        x = .1 * sd
        s.cone((x, .82, -.39), (x * 1.08, .53, -.37), .055, .036, 'arm.' + n)
        s.cone((x * 1.08, .53, -.37), (x, .31, -.385), .033, .021, 'fore.' + n)
        s.cone((x, .31, -.385), (x, .075, -.39), .02, .015, 'cannon.' + n)
        s.cone((x, .075, -.39), (x, .016, -.415), .016, .02, 'hoof.' + n, k=.006)
        s.cone((x, .84, .42), (x * 1.08, .57, .32), .075, .048, 'thigh.' + n)
        s.cone((x * 1.08, .57, .32), (x, .37, .5), .042, .021, 'shank.' + n)
        s.cone((x, .37, .5), (x, .075, .47), .02, .015, 'hock.' + n)
        s.cone((x, .075, .47), (x, .016, .45), .016, .02, 'hind.' + n, k=.006)
    def ears(V):
        out = []
        for sd, n in ((1, 'L'), (-1, 'R')):
            base = np.array((.048 * sd, 1.325, -.65)); tip = base + (.088 * sd, .13, .035)
            ax = (tip - base); w = np.cross(ax, (0, 0, 1)); w /= np.linalg.norm(w)
            ol = [base + ax * t + w * math.sin(math.pi * min(1, t * 1.1)) * .039 * (1 - .3 * t) * c + (0, 0, -.012 * math.sin(math.pi * t)) for c in (1, -1) for t in (np.linspace(0, 1, 9) if c > 0 else np.linspace(1, 0, 9))]
            out.append((ol, 'ear.' + n))
        return out
    s.ears = ears(None)
    s.eyes = [((.052, 1.29, -.742), .015), ((-.052, 1.29, -.742), .015)]
    s.h = .011; s.k = .028

    def coat(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        back = np.array([.46, .29, .15]); belly = np.array([.74, .64, .5]); leg = np.array([.36, .27, .19]); dark = np.array([.1, .08, .07])
        c = np.tile(back, (len(P), 1))
        under = smoothstep(-.1, -.7, N[:, 1]) * smoothstep(.55, .7, y) * smoothstep(1.0, .8, y) * (np.abs(z) < .5)
        c = c * (1 - under[:, None]) + belly * under[:, None]
        legs = smoothstep(.62, .45, y)
        c = c * (1 - legs[:, None]) + leg * legs[:, None]
        c = c * (1 - .35 * smoothstep(.3, .1, y)[:, None])
        throat = smoothstep(-.2, -.6, N[:, 1] + N[:, 2] * .3) * (z < -.45) * (y > .9) * (y < 1.18)
        c = c * (1 - .5 * throat[:, None]) + np.array([.62, .5, .38]) * .5 * throat[:, None]
        rump = smoothstep(.1, .04, np.hypot(x * .9, (y - .86) * .8) - (z - .5) * .6) * (z > .45)
        c = c * (1 - rump[:, None]) + np.array([.93, .9, .84])[None] * rump[:, None]
        nose = smoothstep(-.83, -.86, z) * (y > 1.1); chin = smoothstep(.03, .0, np.abs(z + .8) - .03) * smoothstep(1.2, 1.17, y)
        c = c * (1 - nose[:, None]) + dark * nose[:, None]
        c = c * (1 - chin[:, None] * .8) + np.array([.92, .9, .86]) * chin[:, None] * .8
        hoof = smoothstep(.05, .025, y); c = c * (1 - hoof[:, None]) + np.array([.1, .09, .08]) * hoof[:, None]
        c *= (.9 + .2 * noise3(P, 18, 3))[:, None]
        return c
    s.coat = coat
    s.earcol = np.array([.38, .25, .16])
    return s

def lynx():
    """Eurasian lynx: long legs, big paws, a short black-tipped tail, tufted ears and a ruff."""
    s = Shape('lynx')
    s.bone('root', (0, .6, .28)); s.bone('spine', (0, .6, 0), 'root'); s.bone('chest', (0, .6, -.25), 'spine')
    s.bone('neck', (0, .64, -.38), 'chest'); s.bone('head', (0, .72, -.5), 'neck'); s.bone('tail', (0, .62, .42), 'root')
    for sd, n in ((1, 'L'), (-1, 'R')):
        x = .085 * sd
        s.bone('ear.' + n, (.042 * sd, .79, -.5), 'head')
        s.bone('arm.' + n, (x, .56, -.3), 'chest'); s.bone('fore.' + n, (x, .35, -.29), 'arm.' + n)
        s.bone('cannon.' + n, (x, .14, -.3), 'fore.' + n); s.bone('hoof.' + n, (x, .035, -.31), 'cannon.' + n)
        s.bone('thigh.' + n, (x, .58, .3), 'root'); s.bone('shank.' + n, (x, .38, .22), 'thigh.' + n)
        s.bone('hock.' + n, (x, .2, .36), 'shank.' + n); s.bone('hind.' + n, (x, .035, .34), 'hock.' + n)
    s.ell((0, .61, .3), (.1, .115, .13), 'root'); s.ell((0, .585, .03), (.118, .125, .25), 'spine')
    s.ell((0, .585, -.25), (.115, .135, .15), 'chest'); s.ell((0, .51, -.02), (.085, .075, .2), 'spine')
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.ell((.06 * sd, .56, .3), (.06, .12, .1), 'thigh.' + n)
        s.ell((.065 * sd, .54, -.29), (.05, .1, .07), 'arm.' + n)
    s.cone((0, .62, -.32), (0, .7, -.46), .085, .075, 'neck')
    s.ell((0, .735, -.52), (.08, .074, .078), 'head'); s.ell((0, .705, -.583), (.042, .034, .04), 'head')
    for sd in (1, -1):
        s.ell((.055 * sd, .685, -.52), (.035, .055, .045), 'head')
    s.cone((0, .635, .42), (0, .6, .58), .036, .03, 'tail')
    for sd, n in ((1, 'L'), (-1, 'R')):
        x = .085 * sd
        s.cone((x, .55, -.29), (x * 1.05, .35, -.28), .062, .048, 'arm.' + n)
        s.cone((x * 1.05, .35, -.28), (x, .15, -.3), .046, .038, 'fore.' + n)
        s.cone((x, .15, -.3), (x, .05, -.31), .038, .037, 'cannon.' + n)
        s.ell((x, .03, -.33), (.047, .03, .057), 'hoof.' + n)
        s.cone((x, .58, .3), (x * 1.05, .38, .22), .08, .056, 'thigh.' + n)
        s.cone((x * 1.05, .38, .22), (x, .2, .36), .05, .038, 'shank.' + n)
        s.cone((x, .2, .36), (x, .05, .34), .037, .035, 'hock.' + n)
        s.ell((x, .03, .32), (.045, .029, .055), 'hind.' + n)
    s.ears = []
    for sd, n in ((1, 'L'), (-1, 'R')):
        base = np.array((.04 * sd, .785, -.5)); ax = np.array((.018 * sd, .078, .01)); w = np.cross(ax, (0, 0, 1)); w /= np.linalg.norm(w)
        ol = [base + ax * t + w * (.024 * (1 - t) ** 1.2 + .002) * c + (0, 0, -.006 * math.sin(math.pi * t)) for c in (1, -1) for t in (np.linspace(0, 1, 10) if c > 0 else np.linspace(1, 0, 10))]
        s.ears.append((ol, 'ear.' + n))
    s.eyes = [((.03, .748, -.585), .0085), ((-.03, .748, -.585), .0085)]
    s.h = .008; s.k = .022

    def coat(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        back = np.array([.6, .48, .34]); belly = np.array([.88, .84, .76]); dark = np.array([.2, .15, .11])
        c = np.tile(back, (len(P), 1))
        under = smoothstep(-.1, -.65, N[:, 1]) * smoothstep(.3, .5, y)
        c = c * (1 - under[:, None]) + belly * under[:, None]
        legs = smoothstep(.45, .25, y); c = c * (1 - legs[:, None] * .4) + np.array([.68, .58, .44]) * legs[:, None] * .4
        spots = smoothstep(.6, .66, noise3(P, 26, 7)) * (1 - under) * (z > -.45) * (z < .5)
        c = c * (1 - .7 * spots[:, None]) + dark * .7 * spots[:, None]
        tip = smoothstep(.54, .57, z) * (y > .5); c = c * (1 - tip[:, None]) + np.array([.06, .05, .05]) * tip[:, None]
        muzzle = smoothstep(-.56, -.6, z) * (y > .64); c = c * (1 - .7 * muzzle[:, None]) + belly * .7 * muzzle[:, None]
        nose = smoothstep(-.615, -.625, z) * (y > .7); c = c * (1 - nose[:, None]) + np.array([.3, .2, .18]) * nose[:, None]
        ruff = smoothstep(.05, .085, np.abs(x)) * (z < -.46) * (z > -.6) * (y < .74)
        c = c * (1 - .5 * ruff[:, None]) + np.array([.92, .9, .85]) * .5 * ruff[:, None]
        c *= (.88 + .24 * noise3(P, 60, 9))[:, None]
        return c
    s.coat = coat
    s.earcol = np.array([.42, .34, .26]); s.eartip = np.array([.04, .035, .03])
    return s

def mountain_hare():
    s = Shape('hare')
    s.bone('root', (0, .17, .13)); s.bone('spine', (0, .19, 0), 'root'); s.bone('chest', (0, .19, -.1), 'spine')
    s.bone('head', (0, .23, -.17), 'chest'); s.bone('tail', (0, .19, .22), 'root')
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.bone('ear.' + n, (.025 * sd, .28, -.19), 'head')
        s.bone('arm.' + n, (.04 * sd, .15, -.1), 'chest'); s.bone('paw.' + n, (.04 * sd, .06, -.12), 'arm.' + n)
        s.bone('thigh.' + n, (.06 * sd, .16, .13), 'root'); s.bone('shank.' + n, (.065 * sd, .07, .11), 'thigh.' + n)
        s.bone('foot.' + n, (.06 * sd, .025, .17), 'shank.' + n)
    s.ell((0, .18, .11), (.095, .105, .1), 'root'); s.ell((0, .2, .03), (.075, .08, .09), 'spine')
    s.ell((0, .165, -.06), (.06, .075, .07), 'chest')
    s.cone((0, .19, -.09), (0, .24, -.14), .045, .042, 'head'); s.ell((0, .255, -.17), (.043, .046, .058), 'head')
    s.cone((0, .25, -.2), (0, .236, -.235), .034, .022, 'head')
    s.ell((0, .2, .21), (.03, .03, .025), 'tail')
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.ell((.05 * sd, .15, .14), (.045, .08, .085), 'thigh.' + n)
        s.cone((.06 * sd, .1, .12), (.065 * sd, .035, .1), .03, .016, 'shank.' + n)
        s.cone((.06 * sd, .02, .1), (.058 * sd, .012, .01), .016, .012, 'foot.' + n)
        s.cone((.035 * sd, .13, -.06), (.04 * sd, .02, -.1), .02, .011, 'arm.' + n)
        s.cone((.04 * sd, .02, -.1), (.04 * sd, .01, -.125), .012, .01, 'paw.' + n)
    s.ears = []
    for sd, n in ((1, 'L'), (-1, 'R')):
        base = np.array((.022 * sd, .285, -.16)); ax = np.array((.03 * sd, .16, .13)); w = np.cross(ax, (0, 0, 1)); w /= np.linalg.norm(w)
        ol = [base + ax * t + w * math.sin(math.pi * min(1, .15 + t)) * .022 * c + (0, 0, -.008 * math.sin(math.pi * t)) for c in (1, -1) for t in (np.linspace(0, 1, 10) if c > 0 else np.linspace(1, 0, 10))]
        s.ears.append((ol, 'ear.' + n))
    s.eyes = [((.036, .27, -.19), .009), ((-.036, .27, -.19), .009)]
    s.h = .0055; s.k = .016

    def coat(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        back = np.array([.47, .38, .27]); belly = np.array([.88, .85, .8])
        under = smoothstep(-.1, -.6, N[:, 1]) * smoothstep(.07, .12, y)
        c = np.tile(back, (len(P), 1)) * (1 - under[:, None]) + belly * under[:, None]
        tail = smoothstep(.2, .215, z) * (y > .17); c = c * (1 - tail[:, None]) + np.array([.95, .94, .92]) * tail[:, None]
        nose = smoothstep(-.235, -.245, z); c = c * (1 - nose[:, None] * .6) + np.array([.3, .22, .2]) * nose[:, None] * .6
        c *= (.88 + .24 * noise3(P, 70, 5))[:, None]
        return c
    s.coat = coat; s.earcol = np.array([.55, .46, .36]); s.eartip = np.array([.08, .07, .06])
    return s

def red_squirrel():
    s = Shape('squirrel')
    s.bone('root', (0, .07, .06)); s.bone('chest', (0, .095, -.04), 'root'); s.bone('head', (0, .12, -.1), 'chest')
    s.bone('tail', (0, .07, .09), 'root'); s.bone('tail2', (0, .15, .12), 'tail'); s.bone('tail3', (0, .25, .08), 'tail2')
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.bone('ear.' + n, (.015 * sd, .155, -.12), 'head')
        s.bone('arm.' + n, (.022 * sd, .08, -.05), 'chest'); s.bone('thigh.' + n, (.028 * sd, .07, .06), 'root')
    s.ell((0, .075, .045), (.038, .042, .05), 'root'); s.ell((0, .09, -.03), (.03, .036, .045), 'chest')
    s.cone((0, .095, -.05), (0, .12, -.1), .026, .024, 'chest')
    s.ell((0, .125, -.115), (.026, .027, .033), 'head'); s.cone((0, .123, -.13), (0, .114, -.16), .019, .009, 'head')
    s.cone((0, .065, .085), (0, .13, .125), .014, .026, 'tail', k=.012); s.cone((0, .13, .125), (0, .21, .11), .028, .028, 'tail2', k=.012)
    s.cone((0, .21, .11), (0, .245, .05), .027, .01, 'tail3', k=.012)
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.ell((.025 * sd, .055, .06), (.02, .03, .03), 'thigh.' + n)
        s.cone((.028 * sd, .04, .065), (.028 * sd, .006, .03), .011, .007, 'thigh.' + n)
        s.cone((.02 * sd, .075, -.05), (.022 * sd, .006, -.07), .009, .006, 'arm.' + n)
    s.ears = []
    for sd, n in ((1, 'L'), (-1, 'R')):
        base = np.array((.014 * sd, .146, -.108)); ax = np.array((.008 * sd, .035, .006)); w = np.array((1, 0, 0.))
        ol = [base + ax * t + w * math.sin(math.pi * min(1, .1 + t)) * .008 * c for c in (1, -1) for t in (np.linspace(0, 1, 7) if c > 0 else np.linspace(1, 0, 7))]
        s.ears.append((ol, 'ear.' + n))
    s.eyes = [((.02, .132, -.13), .0055), ((-.02, .132, -.13), .0055)]
    s.h = .0032; s.k = .008

    def coat(P, N):
        y = P[:, 1]; z = P[:, 2]
        back = np.array([.55, .26, .1]); belly = np.array([.92, .84, .7])
        under = smoothstep(-.2, -.7, N[:, 1] + .3 * N[:, 2]) * (z < .07) * smoothstep(.025, .05, y) * smoothstep(.14, .11, y)
        c = np.tile(back, (len(P), 1)) * (1 - under[:, None]) + belly * under[:, None]
        tail = (z > .08) * np.abs(noise3(P, 400, 11) - .5) * 2
        c = c * (1 - .35 * tail[:, None])
        c *= (.85 + .3 * noise3(P, 120, 9))[:, None]
        return c
    s.coat = coat; s.earcol = np.array([.5, .24, .1])
    return s

def bird(kind):
    # length L (beak to tail), wing span per side W, colours
    spec = {'grouse': (.36, .27, [.44, .37, .3], [.7, .64, .55], [.4, .33, .26], [.18, .15, .12], [.15, .12, .1]),
            'thrush': (.21, .17, [.44, .34, .22], [.9, .84, .7], [.4, .3, .2], [.3, .22, .15], [.3, .24, .15]),
            'crow': (.44, .45, [.42, .43, .44], [.46, .46, .47], [.1, .1, .11], [.06, .06, .07], [.06, .06, .06]),
            'gull': (.5, .6, [.96, .96, .95], [.98, .98, .97], [.64, .68, .72], [.1, .1, .11], [.95, .78, .2])}[kind]
    L, W, back, belly, wing, tip, beak = spec
    k = L / .36
    s = Shape(kind)
    s.bone('root', (0, .1 * k, .02 * k)); s.bone('chest', (0, .11 * k, -.06 * k), 'root'); s.bone('head', (0, .17 * k, -.12 * k), 'chest')
    s.bone('tail', (0, .1 * k, .1 * k), 'root')
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.bone('wing.' + n, (.045 * sd * k, .13 * k, -.07 * k), 'chest'); s.bone('fore.' + n, (.12 * sd * k, .13 * k, -.06 * k), 'wing.' + n)
        s.bone('hand.' + n, (.22 * sd * k * W / .27, .13 * k, -.05 * k), 'fore.' + n); s.bone('leg.' + n, (.03 * sd * k, .06 * k, 0), 'root')
    s.ell((0, .1 * k, .0), (.055 * k, .055 * k, .1 * k), 'root'); s.ell((0, .105 * k, -.07 * k), (.05 * k, .058 * k, .06 * k), 'chest')
    s.ell((0, .16 * k, -.13 * k), (.035 * k, .037 * k, .042 * k), 'head'); s.cone((0, .13 * k, -.11 * k), (0, .16 * k, -.125 * k), .033 * k, .03 * k, 'head')
    s.cone((0, .1 * k, .08 * k), (0, .095 * k, .13 * k), .03 * k, .018 * k, 'tail')
    s.cone((0, .157 * k, -.165 * k), (0, .15 * k, -.215 * k), .011 * k, .002 * k, 'head', k=.002 * k)
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.cone((.025 * sd * k, .065 * k, .0), (.028 * sd * k, .005, .005 * k), .006 * k, .004 * k, 'leg.' + n, k=.003 * k)
    s.eyes = [((.026 * k, .168 * k, -.15 * k), .0065 * k), ((-.026 * k, .168 * k, -.15 * k), .0065 * k)]
    s.ears = []
    # wings: a broad inner panel and fingered primaries, lying flat when spread
    s.wings = []
    for sd, n in ((1, 'L'), (-1, 'R')):
        y = .13 * k
        inner = [(.04 * sd * k, y, -.09 * k), (.13 * sd * k, y, -.085 * k), (.13 * sd * k, y, .05 * k), (.04 * sd * k, y, .07 * k)]
        mid = [(.12 * sd * k, y, -.085 * k), (.6 * sd * W + .04 * sd * k, y, -.07 * k), (.6 * sd * W, y, .04 * k), (.12 * sd * k, y, .055 * k)]
        s.wings.append((inner, 'wing.' + n, wing)); s.wings.append((mid, 'fore.' + n, wing))
        x0 = .58 * sd * W; x1 = (W + .02 * k) * sd; dx = x1 - x0
        hand = [(x0, y, -.075 * k), (x0 + dx * .6, y, -.07 * k), (x1, y, -.045 * k)]
        for i, f in enumerate(np.linspace(1, 0, 6)):
            notch = .012 * k if i % 2 else 0
            hand.append((x0 + dx * f * .97, y, (-.03 + .1 * (1 - f) ** 1.3) * k - notch * (1 - f) + .02 * k * f))
        hand.append((x0, y, .045 * k))
        s.wings.append((hand, 'hand.' + n, tip))
    s.tailfan = [([(0, .1 * k, .1 * k), (.045 * k, .1 * k, .21 * k), (0, .1 * k, .23 * k), (-.045 * k, .1 * k, .21 * k)], 'tail', wing)]
    s.h = .004 * k; s.k = .012 * k
    # wild.js keeps a bird's origin at .08 * size + leg length above the ground
    s.lift = {'grouse': .36 * .08 + .06, 'thrush': .21 * .08 + .05, 'crow': .4 * .08 + .07, 'gull': .44 * .08 + .08}[kind]

    def coat(P, N):
        y = P[:, 1]; z = P[:, 2]
        top = smoothstep(.09 * k, .12 * k, y)
        c = np.array(belly)[None] * (1 - top[:, None]) + np.array(back)[None] * top[:, None]
        mantle = smoothstep(.115 * k, .14 * k, y) * smoothstep(-.07 * k, -.03 * k, z)
        c = c * (1 - mantle[:, None]) + np.array(wing)[None] * mantle[:, None]
        bk = smoothstep(-.165 * k, -.175 * k, z) * (y > .13 * k); c = c * (1 - bk[:, None]) + np.array(beak) * bk[:, None]
        if kind in ('thrush', 'grouse'):
            spot = (noise3(P, 260 / k, 4) > .62) * (y < .115 * k) * (z < .03 * k)
            c = c * (1 - .55 * spot[:, None])
        if kind == 'crow':
            hood = np.maximum(smoothstep(-.09 * k, -.12 * k, z), (z > .08 * k) * 1.)
            c = c * (1 - hood[:, None]) + np.array([.07, .07, .08]) * hood[:, None]
        if kind == 'gull':
            legs = y < .06 * k; c = c * (1 - legs[:, None]) + np.array([.85, .7, .55]) * legs[:, None]
        else:
            legs = y < .06 * k; c = c * (1 - legs[:, None]) + np.array(beak) * legs[:, None]
        c *= (.9 + .2 * noise3(P, 200 / k, 7))[:, None]
        return c
    s.coat = coat
    return s

def shark():
    s = Shape('shark')
    # blue shark scale (2.9 m), lying along z, head toward -z, centred at the origin
    names = ['snout', 'head', 'chest', 'mid', 'hips', 'tail', 'fluke']
    zs = [-1.35, -1.0, -.45, .1, .6, 1.05, 1.45]
    for i, (n, z) in enumerate(zip(names, zs)):
        s.bone(n, (0, 0, z), None if i == 0 else names[i - 1])
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.bone('pec.' + n, (.18 * sd, -.1, -.5), 'chest')
    prof = [(-1.45, .02, .015), (-1.3, .09, .07), (-1.05, .17, .14), (-.7, .23, .2), (-.3, .26, .23), (.1, .24, .22), (.5, .18, .17), (.85, .11, .1), (1.15, .06, .055), (1.3, .04, .035)]
    bones = ['snout', 'snout', 'head', 'head', 'chest', 'mid', 'hips', 'tail', 'tail', 'fluke']
    for (z0, w0, h0), (z1, w1, h1), b in zip(prof, prof[1:], bones):
        s.ell((0, 0, (z0 + z1) / 2), ((w0 + w1) / 2 * .62, (h0 + h1) / 2, abs(z1 - z0) * .75 + .02), b)
    s.cone((0, -.02, -1.38), (0, -.05, -1.2), .05, .1, 'snout')
    # fins as thin ellipsoids
    s.cone((0, .2, -.3), (0, .52, .02), .1, .012, 'mid', k=.06, flat=6)
    s.cone((0, .2, -.3), (0, .2, .02), .1, .05, 'mid', k=.06, flat=4)
    s.cone((0, .05, .98), (0, .1, 1.05), .02, .006, 'tail', k=.02, flat=4)
    s.cone((0, -.08, .7), (0, -.15, .78), .025, .006, 'hips', k=.02, flat=4)
    s.cone((0, .0, 1.28), (0, .43, 1.66), .06, .01, 'fluke', k=.04, flat=5)
    s.cone((0, .0, 1.3), (0, -.23, 1.5), .05, .01, 'fluke', k=.04, flat=5)
    for sd, n in ((1, 'L'), (-1, 'R')):
        s.cone((.12 * sd, -.1, -.5), (.55 * sd, -.26, -.25), .06, .015, 'pec.' + n, k=.04)
        s.ell((.07 * sd, -.17, .55), (.06, .012, .05), 'hips', k=.015)
    s.eyes = [((.105, .045, -1.12), .018), ((-.105, .045, -1.12), .018)]
    s.ears = []
    s.h = .018; s.k = .05

    def coat(P, N):
        y, z = P[:, 1], P[:, 2]
        top = smoothstep(-.05, .08, y + .05 * N[:, 1])
        c = np.array([.9, .9, .88])[None] * (1 - top[:, None]) + np.array([.2, .3, .42])[None] * top[:, None]
        gills = (np.abs(np.sin((z + .78) * 70)) > .8) * (z > -.86) * (z < -.64) * (np.abs(P[:, 0]) > .14) * (y < .05) * (y > -.12)
        c = c * (1 - .45 * gills[:, None])
        c *= (.94 + .12 * noise3(P, 6, 1))[:, None]
        return c
    s.coat = coat
    return s

def perch(kind):
    s = Shape(kind)
    L = .46 if kind == 'fish' else .26
    k = L / .46
    for i, (n, z) in enumerate(zip(['head', 'body', 'tail'], [-.12 * k, .03 * k, .15 * k])):
        s.bone(n, (0, 0, z), None if i == 0 else ['head', 'body'][i - 1])
    H = 1. if kind == 'fish' else .6
    prof = [(-.23, .005, .006), (-.2, .03, .045), (-.14, .045, .085), (-.06, .05, .1), (.03, .045, .095), (.1, .032, .065), (.16, .02, .035), (.2, .012, .02)]
    bn = ['head', 'head', 'head', 'body', 'body', 'body', 'tail', 'tail']
    for (z0, w0, h0), (z1, w1, h1), b in zip(prof, prof[1:], bn):
        s.ell((0, 0, (z0 + z1) / 2 * k), ((w0 + w1) / 2 * k * .8, (h0 + h1) / 2 * k * H, (abs(z1 - z0) * .75 + .008) * k), b)
    s.cone((0, 0, .19 * k), (0, .07 * k * H, .27 * k), .014 * k, .004 * k, 'tail', k=.012 * k, flat=4)
    s.cone((0, 0, .19 * k), (0, -.07 * k * H, .27 * k), .014 * k, .004 * k, 'tail', k=.012 * k, flat=4)
    s.cone((0, .08 * k * H, -.08 * k), (0, .13 * k * H, .0), .02 * k, .006 * k, 'body', k=.015 * k, flat=4)
    s.cone((0, .07 * k * H, .02 * k), (0, .1 * k * H, .09 * k), .015 * k, .004 * k, 'body', k=.015 * k, flat=4)
    s.eyes = [((.03 * k, .025 * k, -.17 * k), .008 * k), ((-.03 * k, .025 * k, -.17 * k), .008 * k)]
    s.ears = []
    s.h = .004 * k; s.k = .015 * k

    def coat(P, N):
        y, z = P[:, 1], P[:, 2]
        if kind == 'fish':
            top = smoothstep(-.03 * k, .05 * k, y)
            c = np.array([.85, .8, .6])[None] * (1 - top[:, None]) + np.array([.36, .42, .22])[None] * top[:, None]
            bars = smoothstep(.3, .7, np.sin(z * 55 / k)) * (y > -.01 * k) * (z > -.13 * k) * (z < .15 * k)
            c = c * (1 - .45 * bars[:, None])
        else:
            top = smoothstep(-.005 * k, .03 * k, y)
            c = np.array([.86, .9, .9])[None] * (1 - top[:, None]) + np.array([.22, .36, .42])[None] * top[:, None]
        return c
    s.coat = coat
    return s

# ---------------------------------------------------------------- building
TARGET = {'deer': 14000, 'lynx': 9000, 'hare': 5000, 'squirrel': 3000, 'grouse': 2500, 'thrush': 1800, 'crow': 2500, 'gull': 2500,
          'shark': 7000, 'fish': 1600, 'herring': 900}

def build(s):
    V, F = surface(s, s.h, s.k)
    goal = TARGET.get(s.name, 4000)
    if len(F) > goal:
        V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int64), 1 - goal / len(F))
        V = V.astype(np.float64)
    N = normals(V, F)
    C = s.coat(V, N)
    nb = len(s.bones)
    W = weights_from(s, V)
    parts = [dict(mat='fur', V=V, F=F, N=N, C=C, W=W)]
    extra = []
    for ol, bone in getattr(s, 'ears', []):
        v, f = sheet(ol); extra.append((v, f, bone, getattr(s, 'earcol', C.mean(0)), getattr(s, 'eartip', None)))
    for ol, bone, col in getattr(s, 'wings', []) + getattr(s, 'tailfan', []):
        v, f = sheet(ol); extra.append((v, f, bone, np.array(col), None))
    if extra:
        VV, FF, CC, WW, off = [], [], [], [], 0
        for v, f, bone, col, tip in extra:
            c = np.tile(col, (len(v), 1))
            if tip is not None:
                t = smoothstep(.8, 1, (v[:, 1] - v[:, 1].min()) / max(1e-6, np.ptp(v[:, 1])))
                c = c * (1 - t[:, None]) + tip * t[:, None]
            VV.append(v); FF.append(f + off); CC.append(c); WW.append(rigid(len(v), s.index(bone), nb)); off += len(v)
        V2 = np.vstack(VV); F2 = np.vstack(FF)
        parts.append(dict(mat='sheet', V=V2, F=F2, N=normals(V2, F2), C=np.vstack(CC), W=np.vstack(WW)))
    if s.eyes:
        VV, FF, off = [], [], 0
        WW = []
        for c, r in s.eyes:
            v, f = sphere(c, r); VV.append(v); FF.append(f + off); off += len(v)
            WW.append(rigid(len(v), s.index('head'), nb))
        V3 = np.vstack(VV); F3 = np.vstack(FF)
        N3 = np.vstack([(v - c) / r for v, (c, r) in zip(VV, s.eyes)])
        parts.append(dict(mat='eye', V=V3, F=F3, N=N3, C=np.tile([.03, .025, .02], (len(V3), 1)), W=np.vstack(WW)))
    return parts

def pack(parts, blob):
    out = []
    def put(arr):
        while len(blob) % 4:
            blob.append(0)
        off = len(blob); blob.extend(arr.tobytes()); return off
    for p in parts:
        V, F, N, C, W = p['V'], p['F'], p['N'], p['C'], p['W']
        nb = W.shape[1]
        if W.shape[1] < 4:
            W = np.concatenate([W, np.zeros((len(W), 4 - W.shape[1]))], 1)
        top = np.argsort(-W, 1)[:, :4]
        ww = np.take_along_axis(W, top, 1); ww /= np.maximum(ww.sum(1, keepdims=True), 1e-9)
        q = np.round(ww * 255).astype(np.int32); q[:, 0] += 255 - q.sum(1)
        top = np.where((q > 0) & (top < nb), top, 0)
        n4 = np.concatenate([np.clip(np.round(N * 127), -127, 127), np.zeros((len(N), 1))], 1).astype(np.int8)
        c4 = np.concatenate([np.clip(np.round(np.clip(C, 0, 1) * 255), 0, 255), np.full((len(C), 1), 255)], 1).astype(np.uint8)
        # fur detail coordinates: along the body (z) and around it
        uv = np.stack([V[:, 2] * 9 + V[:, 0] * 3, V[:, 1] * 9 + np.abs(V[:, 0]) * 4], 1).astype(np.float32)
        wide = len(V) > 65535
        out.append(dict(mat=p['mat'], verts=len(V), count=int(F.size), wide=wide,
                        pos=put(V.astype(np.float32)), nrm=put(n4), col=put(c4), uv=put(uv),
                        bone=put(top.astype(np.uint8)), weight=put(q.astype(np.uint8)),
                        idx=put(F.astype(np.uint32 if wide else np.uint16))))
    return out

def fur_texture(size=256, seed=2):
    """Tiling fine-hair detail: short strokes along u, brightness around 1."""
    r = np.random.default_rng(seed)
    img = np.full((size, size), .5, np.float32)
    for _ in range(size * 14):
        x, y = r.integers(0, size, 2); L = r.integers(6, 18); v = r.uniform(-.35, .35)
        xs = (x + np.arange(L)) % size; ys = (y + (np.arange(L) * r.uniform(-.15, .15)).astype(int)) % size
        img[ys, xs] = img[ys, xs] * .4 + (.5 + v) * .6
    img = np.asarray(Image.fromarray((img * 255).astype(np.uint8)).filter(__import__('PIL.ImageFilter').ImageFilter.GaussianBlur(.6)), np.float32) / 255
    a = .82 + .36 * (img - .5) * 2
    gy, gx = np.gradient(img)
    n = np.stack([-gx * 6, -gy * 6, np.ones_like(img)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.repeat(a[..., None], 3, -1).clip(0, 1), n * .5 + .5

def main():
    os.makedirs(OUT, exist_ok=True)
    makers = {'deer': roe_deer, 'lynx': lynx, 'hare': mountain_hare, 'squirrel': red_squirrel,
              'grouse': lambda: bird('grouse'), 'thrush': lambda: bird('thrush'), 'crow': lambda: bird('crow'), 'gull': lambda: bird('gull'),
              'shark': shark, 'fish': lambda: perch('fish'), 'herring': lambda: perch('herring')}
    blob = bytearray(); info = {'animals': {}, 'license': 'Generated by tools/beasts.py for AFTERFALL (original work)'}
    for name, make in makers.items():
        if ONLY and name not in ONLY:
            continue
        s = make(); parts = build(s)
        packed = pack(parts, blob)
        info['animals'][name] = dict(parts=packed, bones=s.bones)
        lift = getattr(s, 'lift', 0)
        if lift:
            for p in parts:
                p['V'] = p['V'] - (0, lift, 0)
            for b in s.bones:
                b['head'][1] -= lift
        P0 = parts[0]; out = (P0['N'] * (P0['V'] - P0['V'].mean(0))).sum(1).mean()
        assert out > 0, name + ' surface faces inward'
        print(name, 'verts', sum(p['verts'] for p in packed), 'tris', sum(p['count'] for p in packed) // 3)
        if PREVIEW:
            os.makedirs(PREVIEW, exist_ok=True)
            np.savez(os.path.join(PREVIEW, name + '.npz'), **{f'{k}{i}': p[k] for i, p in enumerate(parts) for k in ('V', 'F', 'C')}, n=len(parts))
    open(os.path.join(OUT, 'beasts.bin'), 'wb').write(blob)
    json.dump(info, open(os.path.join(OUT, 'beasts.json'), 'w'), separators=(',', ':'))
    a, n = fur_texture()
    save_webp(a, os.path.join(OUT, 'fur.webp')); save_webp(n, os.path.join(OUT, 'fur-n.webp'))
    print('bytes', len(blob))

if __name__ == '__main__':
    main()
