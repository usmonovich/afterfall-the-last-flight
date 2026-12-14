#!/usr/bin/env python3
"""Builds the two player characters from the MakeHuman base mesh (CC0).

Shapes the base mesh with MakeHuman's macro targets (gender, age, muscle, weight,
height, ideal proportions, breast), reduces the default skeleton to the 23 bones the
game animates, sews simple outdoor clothes, boots and hair from the body surface,
paints skin, eye and cloth textures, and writes dist/models/hero-f.* and hero-m.*.

  python3 tools/human.py MH_DIR OUT_DIR [--preview DIR]

MH_DIR holds base.obj, default.mhskel, default_weights.mhw and targets/ (file names
with '/' replaced by '_'), all from github.com/makehumancommunity/makehuman (CC0).
"""
import sys, os, json, math, struct
import numpy as np
from PIL import Image, ImageFilter

MH, OUT = sys.argv[1], sys.argv[2]
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
rng = np.random.default_rng(7)

# ---------------------------------------------------------------- base mesh
def load_obj(path):
    V, VT, F, FT, G = [], [], [], [], []
    group = ''
    for line in open(path):
        if line.startswith('v '):
            V.append([float(a) for a in line.split()[1:4]])
        elif line.startswith('vt '):
            VT.append([float(a) for a in line.split()[1:3]])
        elif line.startswith('g '):
            group = line.split()[1]
        elif line.startswith('f '):
            parts = [p.split('/') for p in line.split()[1:]]
            v = [int(p[0]) - 1 for p in parts]
            t = [int(p[1]) - 1 for p in parts]
            if len(v) == 3:
                v.append(v[2]); t.append(t[2])
            F.append(v); FT.append(t); G.append(group)
    return np.array(V), np.array(VT), np.array(F), np.array(FT), np.array(G)

V0, VT, F, FT, G = load_obj(os.path.join(MH, 'base.obj'))
SKEL = json.load(open(os.path.join(MH, 'default.mhskel')))
WTS = json.load(open(os.path.join(MH, 'default_weights.mhw')))['weights']

def target(name):
    path = os.path.join(MH, 'targets', name.replace('/', '_'))
    if not os.path.exists(path):
        raise SystemExit('missing target ' + name)
    idx, d = [], []
    for line in open(path):
        if not line.strip() or line[0] == '#':
            continue
        a = line.split()
        idx.append(int(a[0])); d.append([float(a[1]), float(a[2]), float(a[3])])
    return np.array(idx, int), np.array(d, float).reshape(-1, 3)

def three(v):
    """Weights of the min/average/max targets for a slider value in [0,1]."""
    if v < .5:
        return {'min': 1 - v * 2, 'average': v * 2}
    return {'average': 1 - (v - .5) * 2, 'max': (v - .5) * 2}

def shape(p):
    V = V0.copy()
    genders = {'female': 1 - p['gender'], 'male': p['gender']}
    def add(name, w):
        if w > 1e-4:
            i, d = target(name)
            V[i] += d * w
    for g, gw in genders.items():
        if gw <= 0:
            continue
        for m, mw in three(p['muscle']).items():
            for w, ww in three(p['weight']).items():
                k = gw * mw * ww
                stem = f'{g}-young-{m}muscle-{w}weight'
                add(f'macrodetails/universal-{stem}.target', k)
                if p['height'] > .5:
                    add(f'macrodetails/height/{stem}-maxheight.target', k * (p['height'] - .5) * 2)
                add(f'macrodetails/proportions/{stem}-idealproportions.target', k * p['proportions'])
                if g == 'female':
                    if p['cup'] > .5:
                        add(f'breast/{stem}-maxcup-averagefirmness.target', k * (p['cup'] - .5) * 2)
                    if p['firm'] > .5:
                        add(f'breast/{stem}-averagecup-maxfirmness.target', k * (p['firm'] - .5) * 2)
        for race, rw in p['race'].items():
            add(f'macrodetails/{race}-{g}-young.target', gw * rw)
    for name, w in p.get('extra', []):
        add(name, w)
    return V

# ---------------------------------------------------------------- skeleton
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'head',
        'clavicle.L', 'upperarm01.L', 'lowerarm01.L', 'wrist.L',
        'clavicle.R', 'upperarm01.R', 'lowerarm01.R', 'wrist.R',
        'upperleg01.L', 'lowerleg01.L', 'foot.L', 'upperleg01.R', 'lowerleg01.R', 'foot.R']
RENAME = {'neck01': 'neck', 'upperarm01': 'upperarm', 'lowerarm01': 'lowerarm', 'wrist': 'hand',
          'upperleg01': 'upperleg', 'lowerleg01': 'lowerleg'}
def rename(b):
    base, _, side = b.partition('.')
    return RENAME.get(base, base) + ('.' + side if side else '')
BONES = SKEL['bones']
def kept(b):
    while b not in KEEP:
        b = BONES[b]['parent']
    return b
NAMES = [rename(b) for b in KEEP]

def joint(V, name):
    return V[SKEL['joints'][name]].mean(0)

# ---------------------------------------------------------------- helpers
def face_normals(V, F):
    a, b, c, d = (V[F[:, i]] for i in range(4))
    return np.cross(c - a, d - b)

def vertex_normals(V, F, n=None):
    fn = face_normals(V, F)
    N = np.zeros_like(V)
    for i in range(4):
        np.add.at(N, F[:, i], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    return N

def raster_uv(F, FT, values, size, mask_faces=None):
    """Writes a per-vertex value into texture space: each quad's uv triangles are filled
    with barycentric interpolation of the value. Returns (image, coverage)."""
    C = values.shape[1]
    img = np.zeros((size, size, C), np.float32)
    cov = np.zeros((size, size), bool)
    faces = range(len(F)) if mask_faces is None else np.nonzero(mask_faces)[0]
    for fi in faces:
        for tri in ((0, 1, 2), (0, 2, 3)):
            vi = F[fi, list(tri)]; ti = FT[fi, list(tri)]
            if vi[1] == vi[2]:
                continue
            uv = VT[ti] * [size - 1, size - 1]
            uv[:, 1] = size - 1 - uv[:, 1]
            x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
            x0, y0 = max(x0 - 1, 0), max(y0 - 1, 0); x1, y1 = min(x1 + 1, size - 1), min(y1 + 1, size - 1)
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            (ax, ay), (bx, by), (cx, cy) = uv
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(den) < 1e-9:
                continue
            w0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
            w1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
            w2 = 1 - w0 - w1
            m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
            if not m.any():
                continue
            val = w0[m, None] * values[vi[0]] + w1[m, None] * values[vi[1]] + w2[m, None] * values[vi[2]]
            img[ys[m], xs[m]] = val
            cov[ys[m], xs[m]] = True
    return img, cov

def bleed(img, cov, steps=12):
    """Extends painted texels into the empty space around each island so mip maps and
    bilinear filtering never pull in black."""
    img = img.copy(); cov = cov.copy()
    for _ in range(steps):
        acc = np.zeros_like(img); n = np.zeros(cov.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            s = np.roll(np.roll(cov, dy, 0), dx, 1)
            acc += np.roll(np.roll(img, dy, 0), dx, 1) * s[..., None]
            n += s
        grow = (~cov) & (n > 0)
        img[grow] = acc[grow] / n[grow, None]
        cov |= grow
    return img

def noise2(size, scale, octaves=4, seed=0):
    r = np.random.default_rng(seed)
    out = np.zeros((size, size), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        n = max(2, int(size / scale * 2 ** o))
        g = r.random((n, n)).astype(np.float32)
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((size, size), Image.BICUBIC)
        out += np.asarray(im, np.float32) / 255 * amp; tot += amp; amp *= .5
    return out / tot

def noise3(P, freq, seed=0):
    """Smooth value noise at 3d points (numpy), for painting by body position."""
    r = np.random.default_rng(seed)
    perm = r.random(4096).astype(np.float32)
    q = P * freq
    i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f)
    def h(a, b, c):
        return perm[((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & 4095]
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * h(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz)
    return out

def save_webp(arr, path, alpha=False, quality=88):
    arr = np.clip(arr, 0, 1)
    mode = 'RGBA' if alpha else 'RGB'
    im = Image.fromarray((arr[..., :4 if alpha else 3] * 255 + .5).astype(np.uint8), mode)
    im.save(path, 'WEBP', quality=quality, method=6)

def drape(P, N, Q, off, iters):
    """A garment's surface: the body pushed out by the cloth thickness, then relaxed so the
    cloth spans hollows and does not cling to small body detail, and pushed back out
    wherever relaxing pulled it inside the body."""
    out = P + N * off
    if not iters or not len(Q):
        return out
    idx = np.unique(Q)
    nb = [[] for _ in range(len(P))]
    for q in Q:
        for k in range(4):
            a, b = q[k], q[(k + 1) % 4]
            if a != b:
                nb[a].append(b); nb[b].append(a)
    rows = np.repeat(idx, [len(nb[i]) for i in idx])
    cols = np.concatenate([nb[i] for i in idx])
    deg = np.array([len(nb[i]) for i in idx], float)
    border = np.zeros(len(P), bool)
    edges = {}
    for q in Q:
        for k in range(4):
            a, b = q[k], q[(k + 1) % 4]
            if a != b:
                e = (min(a, b), max(a, b)); edges[e] = edges.get(e, 0) + 1
    for (a, b), c in edges.items():
        if c == 1:
            border[a] = border[b] = True
    # border vertices relax only along the border, so hems run straight
    bn = [[] for _ in range(len(P))]
    for (a_, b_), c in edges.items():
        if c == 1:
            bn[a_].append(b_); bn[b_].append(a_)
    bidx = np.nonzero(border)[0]
    brows = np.repeat(bidx, [len(bn[i]) for i in bidx]); bcols = np.concatenate([bn[i] for i in bidx]) if len(bidx) else np.zeros(0, int)
    bdeg = np.array([len(bn[i]) for i in bidx], float)
    free = ~border[idx]
    for it in range(iters * 2):
        k = .5 if it % 2 == 0 else -.53          # Taubin: smooth without shrinking
        acc = np.zeros((len(P), 3)); np.add.at(acc, rows, out[cols])
        avg = acc[idx] / deg[:, None]
        out[idx[free]] += k * (avg[free] - out[idx[free]])
        if len(bidx):
            acc = np.zeros((len(P), 3)); np.add.at(acc, brows, out[bcols])
            out[bidx] += k * .6 * (acc[bidx] / np.maximum(bdeg, 1)[:, None] - out[bidx])
    return out

def hem(Pc, Q, cuts):
    """Straightens a garment's open edges: border vertices near a cut height move onto it."""
    edges = {}
    for q in Q:
        for k in range(4):
            a, b = q[k], q[(k + 1) % 4]
            if a != b:
                e = (min(a, b), max(a, b)); edges[e] = edges.get(e, 0) + 1
    border = np.unique([v for e, c in edges.items() if c == 1 for v in e])
    if not len(border):
        return
    for yc, where in cuts:
        near = np.abs(Pc[border, 1] - yc) < .035
        if where is not None:
            near &= where[border]
        Pc[border[near], 1] = yc

# ---------------------------------------------------------------- one character
def to_game(V):
    return V * [-.1, .1, -.1]          # decimetres facing +z -> metres facing -z

def build(p):
    Vm = shape(p)
    P = to_game(Vm)
    body = G == 'body'
    lift = -P[np.unique(F[body])][:, 1].min()
    P[:, 1] += lift
    J = lambda name: to_game(joint(Vm, name)) + [0, lift, 0]
    head = {b: J(BONES[b]['head']) for b in BONES}
    tail = {b: J(BONES[b]['tail']) for b in BONES}

    # bones and weights
    index = {b: i for i, b in enumerate(KEEP)}
    parents = [-1 if b == 'root' else index[kept(BONES[b]['parent'])] for b in KEEP]
    W = np.zeros((len(P), len(KEEP)), np.float32)
    for b, pairs in WTS.items():
        if b not in BONES:
            continue
        k = index[kept(b)]
        for vi, w in pairs:
            W[vi, k] += w
    lonely = W.sum(1) < 1e-6
    W[lonely, index['head']] = 1          # unweighted helpers sit in the head
    dom = W.argmax(1)
    dname = np.array([NAMES[i].split('.')[0] for i in dom])

    N = vertex_normals(P, F)
    y = P[:, 1]
    waist = head['upperleg01.L'][1] + p.get('waist', .1)
    ankle = head['foot.L'][1]
    wristy = head['wrist.L']
    neck_base = head['neck01'][1] + .015
    eyeL, eyeR = head['eye.L'], head['eye.R']
    mouth = np.mean([head[b] for b in BONES if b.startswith('oris')], 0)
    hc = (eyeL + eyeR) / 2

    upper = np.isin(dname, ['spine01', 'spine02', 'spine03', 'spine04', 'spine05', 'clavicle', 'upperarm', 'lowerarm'])
    sleeve_end = np.linalg.norm(P - head['wrist.L'], axis=1), np.linalg.norm(P - head['wrist.R'], axis=1)
    near_wrist = (np.minimum(*sleeve_end) < .045) & (dname == 'lowerarm')
    collar = np.linalg.norm(P - head['neck01'], axis=1) < .16
    top_v = (((upper & ~near_wrist) | (dname == 'neck')) & ~(collar & (y > neck_base)) & (y < neck_base + .02) | np.isin(dname, ['root', 'upperleg'])) & (y > waist - .03)
    legs = ~np.isin(dname, ['upperarm', 'lowerarm', 'hand', 'clavicle', 'neck', 'head'])
    pants_v = legs & (y < waist + .03) & (y > ankle + .045)
    boot_v = np.isin(dname, ['foot', 'lowerleg']) & (y < ankle + .12)
    cloth = {}
    for name, vm, off in (('top', top_v, p['fit']['top']), ('pants', pants_v, p['fit']['pants']), ('boots', boot_v, .013)):
        fm = body & vm[F].all(1)
        cloth[name] = (fm, off)
    covered = cloth['top'][0] | cloth['pants'][0] | cloth['boots'][0]

    # hair: the scalp above a hairline that runs from the brow round above the ears to the nape
    rel = P - hc
    az = np.arctan2(rel[:, 0], -rel[:, 2])          # 0 = straight ahead
    front = np.cos(az).clip(0, 1); side = np.abs(np.sin(az)); back = (-np.cos(az)).clip(0, 1)
    brow = eyeL[1] + p['hairline']
    line = brow * front ** 2 + (eyeL[1] + .028) * side ** 2 + (mouth[1] - .005 + p['nape']) * back ** 2
    line = line / (front ** 2 + side ** 2 + back ** 2)
    def hairline(Q):
        r = Q - hc
        a = np.arctan2(r[:, 0], -r[:, 2])
        f = np.cos(a).clip(0, 1) ** 2; sd = np.sin(a) ** 2; bk = (-np.cos(a)).clip(0, 1) ** 2
        return (brow * f + (eyeL[1] + .028) * sd + (mouth[1] - .005 + p['nape']) * bk) / (f + sd + bk)
    in_head = lambda Q: np.linalg.norm(Q - (hc + [0, .03, .045]), axis=1) < .145
    scalp_mask = lambda Q: smoothstep(-.002, .006, Q[:, 1] - hairline(Q)) * in_head(Q)
    scalp_soft = lambda Q: smoothstep(.0, .014, Q[:, 1] - hairline(Q)) * in_head(Q)
    scalp_v = (dname == 'head') & (y > line)
    scalp = body & scalp_v[F].all(1)

    parts = []   # (material, positions, normals, uv, weights, faces-as-quads)
    def part(mat, Pp, Np, UVp, Wp, Q):
        parts.append((mat, Pp, Np, UVp, Wp, Q))

    # body: keep vertices per (vertex, uv) pair
    keep_f = body & ~covered
    part('skin', P, N, None, W, (F[keep_f], FT[keep_f]))
    for name, (fm, off) in cloth.items():
        Pc = drape(P, N, F[fm], off, p['drape'].get(name, 0))
        hem(Pc, F[fm], {'top': [(neck_base + .004, collar), (waist - .03, None)], 'pants': [(waist + .03, None), (ankle + .045, None)], 'boots': [(ankle + .12, None)]}[name])
        part(name, Pc, vertex_normals(Pc, F[fm]) if fm.any() else N, None, W, (F[fm], FT[fm]))
    top_lift = smoothstep(eyeL[1] + .03, eyeL[1] + .11, y)
    part('hair', P + N * (p['hair_cap'] + p['hair_volume'] * top_lift)[:, None], N, None, W, (F[scalp], FT[scalp]))
    lash = np.isin(G, [g for g in set(G) if 'eyelash' in g])
    part('lash', P, N, None, W, (F[lash], FT[lash]))
    return dict(P=P, N=N, W=W, parts=parts, head=head, tail=tail, parents=parents,
                cloth=cloth, scalp=scalp, scalp_mask=scalp_mask, scalp_soft=scalp_soft, F=F, FT=FT, G=G, mouth=mouth, eyes=(eyeL, eyeR), hc=hc, lift=lift,
                waist=waist, ankle=ankle)

# ---------------------------------------------------------------- geometry assembly
class Mesh:
    """Growing vertex/index arrays for one material."""
    def __init__(self):
        self.pos, self.nrm, self.uv, self.w, self.tri = [], [], [], [], []
        self.n = 0
    def add(self, pos, nrm, uv, w, tri):
        self.pos.append(pos); self.nrm.append(nrm); self.uv.append(uv); self.w.append(w)
        self.tri.append(np.asarray(tri) + self.n); self.n += len(pos)
    def arrays(self):
        return (np.concatenate(self.pos).astype(np.float32), np.concatenate(self.nrm).astype(np.float32),
                np.concatenate(self.uv).astype(np.float32), np.concatenate(self.w).astype(np.float32),
                np.concatenate(self.tri).astype(np.int64))

def quads_to_tris(Q):
    T = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
    return T[(T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]

def from_body(mesh, Pp, Np, W, Q, QT, flip=False):
    """Adds quads that index the shared body vertices, splitting at uv seams."""
    if not len(Q):
        return
    key = Q.astype(np.int64) * 100000 + QT
    uniq, inv = np.unique(key.ravel(), return_inverse=True)
    vi, ti = uniq // 100000, uniq % 100000
    local = inv.reshape(Q.shape)
    T = quads_to_tris(local)
    if flip:
        T = T[:, ::-1]
    mesh.add(Pp[vi], Np[vi], VT[ti], W[vi], T)

def rims(mesh, Pp, Np, W, Q, QT, depth):
    """Thickness at the open edges of a garment: a strip turning in from the cloth to the skin."""
    edges = {}
    for f in range(len(Q)):
        for k in range(4):
            a, b = Q[f, k], Q[f, (k + 1) % 4]
            if a == b:
                continue
            e = (min(a, b), max(a, b))
            edges.setdefault(e, []).append((a, b, QT[f, k], QT[f, (k + 1) % 4]))
    border = [v[0] for v in edges.values() if len(v) == 1]
    if not border:
        return
    a = np.array([e[0] for e in border]); b = np.array([e[1] for e in border])
    ta = np.array([e[2] for e in border]); tb = np.array([e[3] for e in border])
    n = len(a)
    pos = np.concatenate([Pp[a], Pp[b], Pp[b] - Np[b] * depth, Pp[a] - Np[a] * depth])
    nrm = np.zeros_like(pos)
    edge = Pp[b] - Pp[a]
    out = np.cross(edge, Np[a]); out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    nrm[:] = np.tile(out, (4, 1))
    uv = np.concatenate([VT[ta], VT[tb], VT[tb], VT[ta]])
    w = np.concatenate([W[a], W[b], W[b], W[a]])
    i = np.arange(n)
    tri = np.concatenate([np.stack([i, i + n, i + 2 * n], 1), np.stack([i, i + 2 * n, i + 3 * n], 1)])
    mesh.add(pos, nrm, uv, w, tri)

def sphere(center, fwd, radius, rows=14, cols=20):
    fwd = fwd / np.linalg.norm(fwd)
    side = np.cross(fwd, [0, 1, 0]); side /= np.linalg.norm(side)
    up = np.cross(side, fwd)
    pos, nrm, uv = [], [], []
    for r in range(rows + 1):
        th = math.pi * r / rows                 # 0 at the pupil
        for c in range(cols + 1):
            ph = 2 * math.pi * c / cols
            d = fwd * math.cos(th) + (side * math.cos(ph) + up * math.sin(ph)) * math.sin(th)
            pos.append(center + d * radius); nrm.append(d); uv.append([c / cols, 1 - r / rows])
    tri = []
    for r in range(rows):
        for c in range(cols):
            a = r * (cols + 1) + c; b = a + cols + 1
            tri += [[a, b, a + 1], [a + 1, b, b + 1]]
    return np.array(pos), np.array(nrm), np.array(uv), np.array(tri)

def tube(path, radius, sides=12, twist=0.):
    """A tapered tube along a polyline (for a ponytail). u runs round, v along."""
    path = np.asarray(path, float)
    pos, nrm, uv = [], [], []
    for i, p in enumerate(path):
        t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; t /= np.linalg.norm(t)
        a = np.cross(t, [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(t, a)
        for k in range(sides + 1):
            ang = 2 * math.pi * k / sides + twist * i
            d = a * math.cos(ang) + b * math.sin(ang)
            pos.append(p + d * radius[i]); nrm.append(d); uv.append([k / sides, 1 - i / (len(path) - 1)])
    tri = []
    for i in range(len(path) - 1):
        for k in range(sides):
            a0 = i * (sides + 1) + k; b0 = a0 + sides + 1
            tri += [[a0, b0, a0 + 1], [a0 + 1, b0, b0 + 1]]
    return np.array(pos), np.array(nrm), np.array(uv), np.array(tri)

def smooth_curve(points, n):
    points = np.asarray(points, float)
    out = []
    for i in range(len(points) - 1):
        p0, p1, p2, p3 = points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, len(points) - 1)]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(points[-1])
    return np.array(out)

# ---------------------------------------------------------------- textures
def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def paint_body(h, p, size):
    """Skin albedo (rgb), scalp hair (rgba) and a pore normal map, painted in the body's uv
    space from each texel's position on the body."""
    body = G == 'body'
    img, cov = raster_uv(F, FT, np.concatenate([h['P'], h['N']], 1), size, body)
    Pm = img[..., :3].reshape(-1, 3); Nm = img[..., 3:].reshape(-1, 3)
    head = h['head']; eL, eR = h['eyes']; m = h['mouth']
    x, y, z = Pm[:, 0], Pm[:, 1], Pm[:, 2]
    front = smoothstep(-.1, -.55, Nm[:, 2])
    tone = np.array(p['skin'], np.float32)
    col = np.tile(tone, (len(Pm), 1))
    # broad variation and warmth where blood shows through
    col *= (.93 + .1 * noise3(Pm, 9, 1))[:, None]
    def blob(c, r):
        return np.exp(-np.sum((Pm - c) ** 2, 1) / (r * r))
    red = np.array([.12, -.05, -.04])
    warm = (blob(eL + [-.04, -.035, -.012], .028) + blob(eR + [.04, -.035, -.012], .028)) * p['blush']
    warm += blob((eL + eR) / 2 + [0, -.045, -.03], .014) * .5          # nose tip
    for b in ('lowerarm01.L', 'lowerarm01.R', 'lowerleg01.L', 'lowerleg01.R'):
        warm += blob(head[b], .045) * .35
    for b in ('wrist.L', 'wrist.R'):
        warm += blob(head[b] + [0, -.08, 0], .05) * .25
    for b in ('foot.L', 'foot.R'):
        warm += blob(head[b], .07) * .2
    col += red * warm[:, None]
    # lips
    lw, lh = p['lips']
    d = ((x - m[0]) / lw) ** 2 + ((y - (m[1] + .002)) / lh) ** 2
    lip = (1 - smoothstep(.75, 1.05, d)) * smoothstep(-.2, -.6, Nm[:, 2])
    col = col * (1 - lip[:, None]) + np.array(p['lip_color']) * (.9 + .1 * noise3(Pm, 400, 3))[:, None] * lip[:, None]
    # eyebrows: an arc over each eye, dense near the nose, thinning at the tail
    brows = np.zeros(len(Pm), np.float32)
    for e, s in ((eL, -1), (eR, 1)):
        u = (x - e[0]) * s                                 # + toward the temple
        arc = e[1] + p['brow_y'] + .0055 * (1 - ((u - .004) / .026) ** 2)
        span = smoothstep(-.019, -.014, u) * (1 - smoothstep(.016, .026, u))
        thick = p['brow_w'] * (1 - .55 * smoothstep(-.012, .024, u))
        band = 1 - smoothstep(thick * .55, thick, np.abs(y - arc))
        brows = np.maximum(brows, band * span)
    hairs = noise3(Pm * [1, 3, 1], 900, 5)
    brows *= front * (.55 + .6 * hairs)
    col = col * (1 - np.clip(brows, 0, 1)[:, None] * .82) + np.array(p['hair_color']) * .7 * np.clip(brows, 0, 1)[:, None] * .82
    # lids: soft shade on the upper lid, deeper at the lash line
    for e, s in ((eL, -1), (eR, 1)):
        u = (x - e[0]) * s
        lid = (1 - smoothstep(.012, .02, np.abs(u - .002))) * smoothstep(.0, .004, y - e[1]) * (1 - smoothstep(.009, .016, y - e[1]))
        col *= (1 - lid * p['lids'] * front)[:, None]
    # stubble
    if p.get('stubble'):
        jaw = smoothstep(m[1] + .03, m[1] + .005, y) * smoothstep(m[1] - .075, m[1] - .045, y)
        jaw *= smoothstep(-.0, -.35, Nm[:, 2]) * (1 - smoothstep(.055, .075, np.abs(x)))
        jaw *= 1 - lip * 1.2
        speck = noise3(Pm, 1300, 9)
        col *= (1 - np.clip(jaw, 0, 1) * p['stubble'] * (.5 + .5 * speck))[:, None]
    # scalp under the hair is tinted toward the hair colour so the cap reads as dense
    sc = h['scalp_mask'](Pm)
    col = col * (1 - sc[:, None] * .8) + np.array(p['hair_color'])[None] * sc[:, None] * .8
    pores = noise2(size, 3, 2, 11)
    col = col.reshape(size, size, 3) * (.96 + .08 * pores[..., None])
    skin = bleed(col, cov)

    # scalp hair: strands that run from the crown down and back, fading out at the hairline
    crown = h['hc'] + [0, .085, .045]
    rel = Pm - crown
    az = np.arctan2(rel[:, 0], rel[:, 2])
    fall = np.linalg.norm(rel, axis=1)
    s1 = noise3(np.stack([az * 3.0, fall * 2, az], 1), 60, 21)
    s2 = noise3(np.stack([az * 3.0, fall * 2, az], 1), 160, 22)
    strand = .55 * s1 + .45 * s2
    hc = np.array(p['hair_color']) * (.65 + .7 * strand)[:, None]
    hc *= (.85 + .3 * noise3(Pm, 30, 23))[:, None]
    alpha = np.clip(h['scalp_soft'](Pm) * (.75 + .5 * strand), 0, 1)
    hair = bleed(np.concatenate([hc, alpha[:, None]], 1).reshape(size, size, 4), cov)

    # pore normals from a fine height field
    hgt = noise2(size, 1.5, 2, 12) * .6 + noise2(size, 6, 2, 13) * .4
    gy, gx = np.gradient(hgt)
    nmap = np.stack([-gx * 3, gy * 3, np.ones_like(gx)], -1)
    nmap /= np.linalg.norm(nmap, axis=-1, keepdims=True)
    return skin, hair, nmap * .5 + .5

def strands_texture(size, color, seed):
    """Long hair strands running down the texture, with transparent gaps at the sides of
    each card and a tapered tip."""
    r = np.random.default_rng(seed)
    u = np.linspace(0, 1, size, endpoint=False)
    img = np.zeros((size, size, 4), np.float32)
    lines = np.zeros((size, size), np.float32); al = np.zeros((size, size), np.float32)
    for k in range(260):
        c = r.random(); w = .002 + .004 * r.random(); wave = r.random() * 6
        v = np.linspace(0, 1, size)[:, None]
        cx = c + .006 * np.sin(v * 9 + wave)
        prof = np.exp(-((u[None] - cx) / w) ** 2)
        start = r.random() * .25
        reach = smoothstep(start, start + .05, v) * (1 - smoothstep(.82 + .17 * r.random(), 1.0, v))
        b = .55 + .8 * r.random()
        lines = np.maximum(lines, prof * b * reach)
        al = np.maximum(al, prof * reach)
    img[..., :3] = np.array(color) * (.35 + .9 * lines[..., None])
    img[..., 3] = np.clip(al * 1.6, 0, 1)
    return img

def eye_texture(size, iris, seed):
    r = np.random.default_rng(seed)
    v, u = np.meshgrid(np.linspace(1, 0, size), np.linspace(0, 1, size), indexing='ij')
    th = (1 - v) * math.pi                     # angle from the pupil axis
    img = np.ones((size, size, 3), np.float32) * [.86, .84, .8]
    veins = noise2(size, 8, 3, seed) * smoothstep(.5, 1.4, th)
    img -= np.array([.02, .12, .12]) * veins[..., None] * .7
    ir = smoothstep(.62, .56, th)
    ring = noise2(size, 2, 2, seed + 1)
    fib = .75 + .35 * np.sin(u * 2 * math.pi * 60 + ring * 6)
    irc = np.array(iris) * fib[..., None] * (1.1 - .5 * smoothstep(.1, .55, th))[..., None]
    irc = irc * (1 - .5 * smoothstep(.5, .6, th))[..., None]
    img = img * (1 - ir[..., None]) + irc * ir[..., None]
    pupil = smoothstep(.2, .16, th)
    img *= (1 - pupil * .95)[..., None]
    return img

def make(p, tex_size=2048):
    h = build(p)
    P, N, W = h['P'], h['N'], h['W']
    meshes = {}
    def mesh(name):
        return meshes.setdefault(name, Mesh())
    for mat, Pp, Np, _, Wp, (Q, QT) in h['parts']:
        from_body(mesh(mat), Pp, Np, Wp, Q, QT)
        if mat in ('top', 'pants', 'boots'):
            off = {'top': p['fit']['top'], 'pants': p['fit']['pants'], 'boots': .013}[mat]
            rims(mesh(mat), Pp, Np, Wp, Q, QT, off + .002)
    hi = KEEP.index('head')
    one = lambda n: np.tile(np.eye(len(KEEP))[hi], (n, 1))
    # eyeballs
    for side in ('L', 'R'):
        c = h['head']['eye.' + side]; f = h['tail']['eye.' + side] - c
        grp = 'helper-%s-eye' % side.lower()
        rad = np.linalg.norm(P[np.unique(F[G == grp])] - c, axis=1).mean() * .97
        pos, nrm, uv, tri = sphere(c, f, rad)
        mesh('eye').add(pos, nrm, uv, one(len(pos)), tri)
    # long hair gathered in a ponytail
    if p.get('ponytail'):
        hc = h['hc']; e = h['eyes'][0][1]
        key = [[0, e + .075, hc[2] + .095], [0, e + .045, hc[2] + .14], [0, e - .03, hc[2] + .155],
               [0, e - .13, hc[2] + .14], [0, e - .25, hc[2] + .125], [0, e - .34, hc[2] + .12]]
        path = smooth_curve(key, 6)
        t = np.linspace(0, 1, len(path))
        rad = .018 + .024 * np.sin(np.clip(t * 1.4, 0, 1) * math.pi) ** .8 * (1 - t * .6)
        rad[-1] = .002
        sp = KEEP.index('spine01'); nk = KEEP.index('neck01')
        def wts(n_ring):
            w = np.zeros((len(path) * n_ring, len(KEEP)))
            for i, tt in enumerate(t):
                k = smoothstep(.25, .9, tt)
                w[i * n_ring:(i + 1) * n_ring, hi] = 1 - k
                w[i * n_ring:(i + 1) * n_ring, nk] = k * .5
                w[i * n_ring:(i + 1) * n_ring, sp] = k * .5
            return w
        pos, nrm, uv, tri = tube(path, rad, 14, .05)
        mesh('strands').add(pos, nrm, uv * [3, 1], wts(15), tri)
        # loose cards round the tail for a soft silhouette
        for k in range(16):
            ang = 2 * math.pi * k / 16 + rng.random() * .3
            pts, nr, uvs, tr = [], [], [], []
            for i, pnt in enumerate(path):
                tt = t[i]
                tang = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; tang /= np.linalg.norm(tang)
                a = np.cross(tang, [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(tang, a)
                d = a * math.cos(ang) + b * math.sin(ang)
                side = np.cross(tang, d)
                cen = pnt + d * rad[i] * (1.05 + .25 * math.sin(tt * 5 + k))
                wdt = .012 + .012 * (1 - tt)
                pts += [cen - side * wdt, cen + side * wdt]; nr += [d, d]; uvs += [[k / 16, 1 - tt], [k / 16 + .12, 1 - tt]]
            for i in range(len(path) - 1):
                a0 = 2 * i
                tr += [[a0, a0 + 2, a0 + 1], [a0 + 1, a0 + 2, a0 + 3]]
            mesh('strands').add(np.array(pts), np.array(nr), np.array(uvs), wts(2), np.array(tr))
    skin, hair, nmap = paint_body(h, p, tex_size)
    tex = {'skin': skin, 'hair': hair, 'skin_n': nmap,
           'eye': eye_texture(256, p['iris'], 31),
           'strands': strands_texture(512, p['hair_color'], 41)}
    return h, {k: v.arrays() for k, v in meshes.items()}, tex

# ---------------------------------------------------------------- cloth textures (tiles)
def height_to_normal(hgt, k):
    gy, gx = np.gradient(hgt)
    n = np.stack([-gx * k, gy * k, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5

def tile_noise(size, cells, seed):
    """Tileable value noise: a periodic grid upsampled with wrap-around."""
    r = np.random.default_rng(seed)
    g = r.random((cells, cells)).astype(np.float32)
    g = np.tile(g, (3, 3))
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((size * 3, size * 3), Image.BICUBIC)
    a = np.asarray(im, np.float32) / 255
    return a[size:2 * size, size:2 * size]

def knit(size=512):
    y, x = np.mgrid[0:size, 0:size] / size
    rib = np.abs(np.sin(x * math.pi * 64)) ** .6
    loops = .5 + .5 * np.sin(y * math.pi * 96 + np.sign(np.sin(x * math.pi * 64)) * 1.2)
    hgt = rib * .7 + loops * .3 + tile_noise(size, 32, 1) * .25
    alb = .78 + .16 * hgt + .12 * (tile_noise(size, 8, 2) - .5)
    return np.repeat(alb[..., None], 3, -1), height_to_normal(hgt, 6)

def twill(size=512):
    y, x = np.mgrid[0:size, 0:size] / size
    d = np.sin((x + y) * math.pi * 120) * .5 + .5
    warp = np.sin(x * math.pi * 240) * .5 + .5
    hgt = d * .75 + warp * .25 + tile_noise(size, 48, 3) * .3
    alb = .74 + .2 * hgt + .14 * (tile_noise(size, 6, 4) - .5)
    return np.repeat(alb[..., None], 3, -1), height_to_normal(hgt, 5)

def leather(size=512):
    cells = tile_noise(size, 64, 5) * .6 + tile_noise(size, 16, 6) * .4
    creases = np.abs(tile_noise(size, 12, 7) - .5) < .03
    hgt = cells - creases * .3
    alb = .7 + .35 * (cells - .5) - creases * .15
    return np.repeat(alb[..., None], 3, -1), height_to_normal(hgt, 8)

# ---------------------------------------------------------------- characters and export
PEOPLE = {
 'f': dict(gender=0, muscle=.6, weight=.42, height=.6, proportions=1, cup=.62, firm=.7, waist=.1,
           race={'caucasian': .8, 'asian': .1, 'african': .1},
           fit={'top': .009, 'pants': .007}, drape={'top': 40, 'pants': 40, 'boots': 6},
           hairline=.04, nape=0, hair_cap=.004, hair_volume=.006, ponytail=True,
           skin=(.78, .58, .47), blush=.5, lips=(.0215, .0105), lip_color=(.6, .3, .3), brow_y=.016, brow_w=.0045, lids=.18,
           hair_color=(.24, .14, .07), iris=(.33, .42, .22),
           colors={'top': (.22, .36, .33), 'pants': (.5, .45, .34), 'boots': (.3, .21, .13), 'lash': (.05, .035, .025)},
           extra=[('head/head-oval.target', .4), ('nose/nose-scale-horiz-decr.target', .3), ('nose/nose-point-width-decr.target', .4),
                  ('nose/nose-volume-decr.target', .3), ('mouth/mouth-upperlip-volume-incr.target', .45),
                  ('mouth/mouth-lowerlip-volume-incr.target', .35), ('mouth/mouth-cupidsbow-incr.target', .3),
                  ('cheek/l-cheek-bones-incr.target', .35), ('cheek/r-cheek-bones-incr.target', .35),
                  ('chin/chin-width-decr.target', .3), ('chin/chin-prominent-incr.target', .15),
                  ('eyes/l-eye-scale-incr.target', .2), ('eyes/r-eye-scale-incr.target', .2),
                  ('neck/neck-scale-horiz-decr.target', .25), ('eyebrows/eyebrows-angle-up.target', .2),
                  ('cheek/l-cheek-volume-decr.target', .2), ('cheek/r-cheek-volume-decr.target', .2)]),
 'm': dict(gender=1, muscle=.85, weight=.5, height=.55, proportions=1, cup=.5, firm=.5, waist=.1,
           race={'caucasian': .75, 'asian': .1, 'african': .15},
           fit={'top': .012, 'pants': .01}, drape={'top': 40, 'pants': 40, 'boots': 6},
           hairline=.05, nape=.01, hair_cap=.003, hair_volume=.012, ponytail=False,
           skin=(.72, .53, .42), blush=.25, lips=(.024, .0095), lip_color=(.6, .4, .37), brow_y=.014, brow_w=.006, lids=.08,
           hair_color=(.12, .08, .05), iris=(.3, .36, .42), stubble=.35,
           colors={'top': (.15, .2, .28), 'pants': (.33, .35, .26), 'boots': (.24, .17, .11), 'lash': (.04, .03, .02)},
           extra=[('head/head-square.target', .35), ('chin/chin-width-incr.target', .35), ('chin/chin-prominent-incr.target', .3),
                  ('chin/chin-bones-incr.target', .4), ('cheek/l-cheek-bones-incr.target', .3), ('cheek/r-cheek-bones-incr.target', .3),
                  ('nose/nose-scale-horiz-decr.target', .1), ('neck/neck-scale-horiz-incr.target', .35),
                  ('torso/torso-vshape-incr.target', .6), ('torso/torso-muscle-pectoral-incr.target', .3),
                  ('torso/torso-muscle-dorsi-incr.target', .3), ('armslegs/l-upperarm-muscle-incr.target', .4),
                  ('armslegs/r-upperarm-muscle-incr.target', .4), ('armslegs/l-upperarm-shoulder-muscle-incr.target', .4),
                  ('armslegs/r-upperarm-shoulder-muscle-incr.target', .4), ('eyebrows/eyebrows-trans-down.target', .2)]),

 # Survivors at the «Маяк» camp (episode 20): same base mesh, their own build, face, hair and clothes.
 'vera': dict(gender=0, muscle=.35, weight=.66, height=.42, proportions=.8, cup=.6, firm=.4, waist=.1,
           race={'caucasian': .9, 'asian': .1, 'african': 0},
           fit={'top': .012, 'pants': .008}, drape={'top': 40, 'pants': 40, 'boots': 6},
           hairline=.045, nape=.005, hair_cap=.004, hair_volume=.014, ponytail=False,
           skin=(.83, .65, .55), blush=.35, lips=(.02, .009), lip_color=(.58, .32, .32), brow_y=.015, brow_w=.0045, lids=.22,
           hair_color=(.33, .13, .07), iris=(.32, .3, .22),
           colors={'top': (.46, .17, .15), 'pants': (.22, .23, .28), 'boots': (.2, .15, .11), 'lash': (.05, .035, .025)},
           extra=[('head/head-oval.target', .6), ('nose/nose-volume-decr.target', .1), ('chin/chin-width-incr.target', .2),
                  ('mouth/mouth-upperlip-volume-incr.target', .15), ('eyebrows/eyebrows-angle-up.target', .35)]),
 'timur': dict(gender=1, muscle=.7, weight=.78, height=.35, proportions=.8, cup=.5, firm=.5, waist=.1,
           race={'caucasian': .3, 'asian': .7, 'african': 0},
           fit={'top': .014, 'pants': .011}, drape={'top': 40, 'pants': 40, 'boots': 6},
           hairline=.06, nape=.012, hair_cap=.003, hair_volume=.004, ponytail=False,
           skin=(.7, .5, .36), blush=.2, lips=(.023, .01), lip_color=(.55, .36, .32), brow_y=.013, brow_w=.0065, lids=.12,
           hair_color=(.04, .035, .03), iris=(.2, .14, .09), stubble=.75,
           colors={'top': (.34, .3, .17), 'pants': (.17, .17, .19), 'boots': (.16, .12, .09), 'lash': (.03, .025, .02)},
           extra=[('head/head-square.target', .5), ('chin/chin-width-incr.target', .5), ('neck/neck-scale-horiz-incr.target', .5),
                  ('torso/torso-muscle-pectoral-incr.target', .2), ('eyebrows/eyebrows-trans-down.target', .35)]),
 'oleg': dict(gender=1, muscle=.5, weight=.28, height=.9, proportions=1, cup=.5, firm=.5, waist=.1,
           race={'caucasian': 1, 'asian': 0, 'african': 0},
           fit={'top': .012, 'pants': .01}, drape={'top': 40, 'pants': 40, 'boots': 6},
           hairline=.07, nape=.008, hair_cap=.003, hair_volume=.008, ponytail=False,
           skin=(.8, .62, .52), blush=.3, lips=(.023, .008), lip_color=(.56, .38, .36), brow_y=.015, brow_w=.006, lids=.15,
           hair_color=(.52, .5, .47), iris=(.38, .46, .52), stubble=.55,
           colors={'top': (.2, .27, .36), 'pants': (.36, .32, .24), 'boots': (.28, .2, .13), 'lash': (.2, .19, .18)},
           extra=[('head/head-oval.target', .3), ('chin/chin-prominent-incr.target', .4), ('chin/chin-bones-incr.target', .3),
                  ('nose/nose-point-width-decr.target', .2), ('neck/neck-scale-horiz-decr.target', .3)]),
}
CLOTH = {'top': ('knit', 14), 'pants': ('twill', 12), 'boots': ('leather', 6)}

def pack(M, colors):
    """Interleaves nothing: each part's arrays are written one after another, 4-byte aligned."""
    blob = bytearray(); parts = []
    def put(arr):
        while len(blob) % 4:
            blob.append(0)
        off = len(blob); blob.extend(arr.tobytes()); return off
    for mat in ('skin', 'top', 'pants', 'boots', 'hair', 'strands', 'eye', 'lash'):
        if mat not in M:
            continue
        pos, nrm, uv, w, tri = M[mat]
        if mat in CLOTH:
            uv = uv * CLOTH[mat][1]
        top = np.argsort(-w, 1)[:, :4]
        ww = np.take_along_axis(w, top, 1)
        ww /= np.maximum(ww.sum(1, keepdims=True), 1e-9)
        q = np.round(ww * 255).astype(np.int32)
        q[:, 0] += 255 - q.sum(1)
        n4 = np.concatenate([np.clip(np.round(nrm * 127), -127, 127), np.zeros((len(nrm), 1))], 1).astype(np.int8)
        wide = len(pos) > 65535
        parts.append(dict(mat=mat, verts=len(pos), count=int(tri.size), wide=wide,
                          pos=put(pos.astype(np.float32)), nrm=put(n4), uv=put(uv.astype(np.float32)),
                          bone=put(top.astype(np.uint8)), weight=put(q.astype(np.uint8)),
                          idx=put(tri.astype(np.uint32 if wide else np.uint16)),
                          color=list(colors.get(mat, (1, 1, 1)))))
    return bytes(blob), parts

def main():
    os.makedirs(OUT, exist_ok=True)
    info = {'bones': None, 'people': {}, 'license': 'CC0 1.0: shapes, skeleton and weights from MakeHuman (makehumancommunity/makehuman); clothes, hair and textures generated by tools/human.py'}
    for name, fn in (('knit', knit), ('twill', twill), ('leather', leather)):
        a, n = fn()
        save_webp(a, os.path.join(OUT, f'cloth-{name}.webp')); save_webp(n, os.path.join(OUT, f'cloth-{name}-n.webp'))
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
    old = json.load(open(os.path.join(OUT, 'hero.json'))) if only and os.path.exists(os.path.join(OUT, 'hero.json')) else None
    if old:
        info['people'].update(old['people'])
    for key, p in PEOPLE.items():
        if only and key not in only:
            continue
        h, M, tex = make(p)
        blob, parts = pack(M, p['colors'])
        open(os.path.join(OUT, f'hero-{key}.bin'), 'wb').write(blob)
        save_webp(tex['skin'], os.path.join(OUT, f'hero-{key}-skin.webp'), quality=90)
        save_webp(tex['hair'], os.path.join(OUT, f'hero-{key}-hair.webp'), alpha=True)
        save_webp(tex['eye'], os.path.join(OUT, f'hero-{key}-eye.webp'))
        save_webp(tex['strands'], os.path.join(OUT, f'hero-{key}-strands.webp'), alpha=True)
        bones = [dict(name=NAMES[i], parent=h['parents'][i], head=[round(float(v), 5) for v in h['head'][b]],
                      tail=[round(float(v), 5) for v in h['tail'][b]]) for i, b in enumerate(KEEP)]
        info['people'][key] = dict(file=f'hero-{key}.bin', parts=parts, bones=bones,
                                   height=round(float(h['P'][:, 1].max()), 3),
                                   eye=[round(float(v), 4) for v in (h['eyes'][0] + h['eyes'][1]) / 2])
        print(key, 'verts', sum(pt['verts'] for pt in parts), 'tris', sum(pt['count'] for pt in parts) // 3, 'bytes', len(blob))
        if PREVIEW:
            os.makedirs(PREVIEW, exist_ok=True)
            np.save(os.path.join(PREVIEW, f'{key}.npy'), np.array([0]))
    json.dump(info, open(os.path.join(OUT, 'hero.json'), 'w'), separators=(',', ':'))

if __name__ == '__main__':
    main()
