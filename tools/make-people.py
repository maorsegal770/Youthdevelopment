#!/usr/bin/env python3
"""Build semi-realistic people (real-life proportions) as skinned GLBs.

Source data: the MakeHuman base mesh, macro targets and "game_engine" rig + weights shipped
with MPFB2 (https://github.com/makehumancommunity/mpfb2, src/mpfb/data — CC0 assets).
Clothes, hair, beard, kippah, glasses and tzitzit are built here from the base mesh and its
helper geometry, so the results are CC0 as well.

    git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/mpfb2
    (sparse-checkout: src/mpfb/data/3dobjs, src/mpfb/data/rigs/standard/*game_engine.json,
     src/mpfb/data/targets/macrodetails/*)
    python3 tools/make-people.py <mpfb2>/src/mpfb/data <out-dir>      # all presets
    python3 tools/make-people.py <mpfb2>/src/mpfb/data <out-dir> boy  # one preset

Presets: man (≈30, dark beard, glasses), elder (≈60, long grey beard, glasses), boy (≈11,
kippah + tzitzit), girl (≈11, long hair, blouse and long skirt). Output: real_<preset>.glb, one
mesh with a primitive per material, a 53-bone skin with world-aligned (unrotated) bones,
metres, facing +Z. Colours are vertex colours; the game varies them per person.
"""
import gzip, json, struct, sys
from collections import defaultdict
import numpy as np

DATA, OUTDIR = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:] or ['man', 'elder', 'boy', 'girl', 'woman']
SCALE = 0.1  # MakeHuman units are decimetres

PRESETS = {
    'man': dict(targets=[('caucasian-male-young', 1), ('caucasian-male-old', 0.12),
                         ('height/male-young-averagemuscle-averageweight-minheight', 0.13),
                         ('proportions/male-young-averagemuscle-averageweight-idealproportions', 0.6),
                         ('universal-male-young-averagemuscle-maxweight', 0.15)],
                beard=dict(color=(0.09, 0.07, 0.055), length=0.045, full=0.012), glasses=True, tzitzit=True,
                hair=(0.07, 0.055, 0.045), kippah=True, jacket=True, skin=(0.74, 0.53, 0.43)),
    'elder': dict(targets=[('caucasian-male-young', 0.45), ('caucasian-male-old', 0.55),
                           ('universal-male-young-averagemuscle-maxweight', 0.4),
                           ('height/male-young-averagemuscle-averageweight-minheight', 0.1)],
                  beard=dict(color=(0.42, 0.4, 0.37), length=0.075, full=0.016), glasses=True, tzitzit=True,
                  hair=(0.38, 0.36, 0.33), kippah=True, jacket=True, skin=(0.74, 0.54, 0.45)),
    'boy': dict(targets=[('caucasian-male-child', 1), ('universal-male-child-averagemuscle-averageweight', 1),
                         ('height/male-child-averagemuscle-averageweight-maxheight', 0.22)],
                beard=None, glasses=False, tzitzit=True, hair=(0.16, 0.1, 0.06), kippah=True, skin=(0.8, 0.6, 0.5)),
    'woman': dict(targets=[('caucasian-female-young', 1), ('universal-female-young-averagemuscle-averageweight', 1),
                           ('caucasian-female-old', 0.1)],
                  beard=None, glasses=False, tzitzit=False, hair=(0.2, 0.13, 0.08), kippah=False, scarf=(0.32, 0.18, 0.24),
                  skirt=True, shirt=(0.86, 0.84, 0.8), skin=(0.8, 0.6, 0.5)),
    'girl': dict(targets=[('caucasian-female-child', 1), ('universal-female-child-averagemuscle-averageweight', 1),
                          ('height/female-child-averagemuscle-averageweight-maxheight', 0.3)],
                 beard=None, glasses=False, tzitzit=False, hair=(0.2, 0.12, 0.07), kippah=False, long_hair=True,
                 skirt=True, shirt=(0.66, 0.76, 0.9), skin=(0.82, 0.62, 0.52)),
}

# ---------------------------------------------------------------- base mesh (read once)
V0, faces, groups = [], [], defaultdict(list)
g = None
for line in open(f'{DATA}/3dobjs/base.obj'):
    if line.startswith('v '):
        V0.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '):
        g = line.split()[1]
    elif line.startswith('f '):
        groups[g].append(len(faces))
        faces.append([int(t.split('/')[0]) - 1 for t in line.split()[1:]])
V0 = np.array(V0)
nv = len(V0)
rig = json.load(open(f'{DATA}/rigs/standard/rig.game_engine.json'))
WTS = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights']
# the game_engine rig has no jaw; add one at MakeHuman's jaw joint so people can speak
rig['jaw'] = {'parent': 'head', 'head': {'strategy': 'CUBE', 'cube_name': 'joint-jaw'}}
order = []
def visit(b):
    if b in order: return
    if rig[b]['parent']: visit(rig[b]['parent'])
    order.append(b)
for b in rig: visit(b)
bones = order
bidx = {b: i for i, b in enumerate(bones)}
wj = [[] for _ in range(nv)]
for b, lst in WTS.items():
    for vi, w in lst: wj[vi].append((w, bidx[b]))
J = np.zeros((nv, 4), np.uint8)
Wt = np.zeros((nv, 4), np.float32)
for i, l in enumerate(wj):
    l = sorted(l, reverse=True)[:4] or [(1.0, bidx['pelvis'])]
    s = sum(w for w, _ in l)
    for k, (w, j) in enumerate(l): J[i, k], Wt[i, k] = j, w / s


def gverts(name):
    return sorted({i for fi in groups[name] for i in faces[fi]})


def tris_of(face_ids):
    t = []
    for fi in face_ids:
        f = faces[fi]
        t.append([f[0], f[1], f[2]])
        if len(f) == 4: t.append([f[0], f[2], f[3]])
    return np.array(t, np.int64).reshape(-1, 3)


def vnormals(P, tris):
    n = np.zeros_like(P)
    a, b, c = P[tris[:, 0]], P[tris[:, 1]], P[tris[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3): np.add.at(n, tris[:, k], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def smooth01(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def tube(path, r, seg=8):
    P, I = [], []
    path = np.array(path, float)
    for i, p in enumerate(path):
        d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        a = np.cross(d, [0, 0, 1]) if abs(d[2]) < 0.9 else np.cross(d, [1, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        for s in range(seg):
            t = 2 * np.pi * s / seg
            P.append(p + r * (np.cos(t) * a + np.sin(t) * b))
    for i in range(len(path) - 1):
        for s in range(seg):
            a0, a1 = i * seg + s, i * seg + (s + 1) % seg
            I += [[a0, a0 + seg, a1], [a1, a0 + seg, a1 + seg]]
    return np.array(P), np.array(I)


def build(name, cfg):
    V = V0.copy()
    for t, w in cfg['targets']:
        for line in gzip.open(f'{DATA}/targets/macrodetails/{t}.target.gz', 'rt'):
            p = line.split()
            if len(p) == 4 and not line.startswith('#'):
                V[int(p[0])] += w * np.array([float(p[1]), float(p[2]), float(p[3])])
    V *= SCALE
    body_ids = np.array(gverts('body'))
    V[:, 1] -= V[body_ids, 1].min()  # feet on y = 0
    center = lambda grp: V[gverts(grp)].mean(0)
    head = {}
    for b in bones:
        h = rig[b]['head']
        head[b] = center(h['cube_name']) if h['strategy'] == 'CUBE' else V[h['vertex_indices']].mean(0)

    parts = []
    Jm, Wm = J.copy(), Wt.copy()  # this person's skin weights (the jaw is set from the face below)

    def add_part(pname, face_ids, offset=0.0, color=(1, 1, 1), colors=None, P=None):
        T = tris_of(face_ids)
        if not len(T): return
        src = V if P is None else P
        used = np.unique(T)
        remap = -np.ones(nv, np.int64)
        remap[used] = np.arange(len(used))
        nn = vnormals(src, T)[used]
        off = offset if np.ndim(offset) == 0 else offset[used][:, None]
        PP = src[used] + nn * off
        tri = remap[T]
        col = np.tile(np.array(color, np.float32), (len(used), 1)) if colors is None else colors[used]
        parts.append((pname, PP.astype(np.float32), vnormals(PP, tri).astype(np.float32), col.astype(np.float32), Jm[used], Wm[used], tri.astype(np.uint32)))

    def add_solid(pname, P, I, bone, col):
        m = len(P)
        cols = np.asarray(col, np.float32)
        cols = cols if cols.ndim == 2 else np.tile(cols, (m, 1))
        jj = np.zeros((m, 4), np.uint8); jj[:, 0] = bidx[bone]
        ww = np.zeros((m, 4), np.float32); ww[:, 0] = 1
        parts.append((pname, P.astype(np.float32), vnormals(P, I).astype(np.float32), cols, jj, ww, I.astype(np.uint32)))

    def shell(field, edge):
        """Faces touching a region (field > 0) and per-vertex offsets that dive under the skin
        outside it, so the visible border is a smooth curve, not a jagged row of triangles."""
        inside = field > 0
        fids = [fi for fi in groups['body'] if inside[faces[fi]].any()]
        return fids, smooth01(field / edge)

    yv = V[:, 1]
    neck, headc = head['neck_01'], center('joint-head-2')
    eyeL, eyeR = center('helper-l-eye'), center('helper-r-eye')
    eye_y = (eyeL[1] + eyeR[1]) / 2
    hs = (eye_y - neck[1]) / 0.127  # head size relative to the adult model the numbers were tuned on
    hd = body_ids[yv[body_ids] > neck[1] + 0.02 * hs]
    mid = hd[np.abs(V[hd, 0]) < 0.012 * hs]
    nose_tip = V[mid[np.argmax(V[mid, 2])]]
    lipz = mid[(yv[mid] < nose_tip[1] - 0.02 * hs) & (yv[mid] > nose_tip[1] - 0.07 * hs)]
    mouth = V[lipz[np.argsort(-V[lipz, 2])[:6]]].mean(0)
    chin_y = nose_tip[1] - 0.075 * hs
    ax = np.abs(V[:, 0] - headc[0])
    in_head = np.zeros(nv, bool); in_head[hd] = True

    # ---- jaw: the lower lip, chin and lower cheeks follow the jaw bone, fading out towards the
    # neck and the hinge; the lower teeth and tongue follow it fully
    band = mid[(np.abs(yv[mid] - mouth[1]) < 0.012 * hs) & (V[mid, 2] > mouth[2] - 0.012 * hs)]
    seam_y = yv[band[np.argmin(V[band, 2])]] if len(band) else mouth[1]
    # MakeHuman's jaw joint sits just behind the chin; the real hinge is in front of the ear
    hinge = np.array([headc[0], eye_y - 0.038 * hs, headc[2] + 0.008 * hs])
    head['jaw'] = hinge
    wy = smooth01((seam_y - 0.001 - yv) / (0.004 * hs))
    wz = smooth01((V[:, 2] - (hinge[2] + 0.025 * hs)) / (0.045 * hs))
    wn = smooth01((yv - (chin_y - 0.03 * hs)) / (0.025 * hs))
    wj_ = wy * wz * wn * 0.95
    wj_[~in_head] = 0
    wj_[gverts('helper-lower-teeth')] = 0.8  # a little behind the lip, so they never cut through it
    wj_[gverts('helper-tongue')] = 0.6
    jb, hb = bidx['jaw'], bidx['head']
    for i in np.nonzero(wj_ > 0.01)[0]:
        Jm[i] = [jb, hb, 0, 0]
        Wm[i] = [wj_[i], 1 - wj_[i], 0, 0]
    # the teeth sit a few millimetres behind the lips (more for children, whose helper teeth fit loosely)
    Pt = V.copy()
    child = any('child' in t for t, _ in cfg['targets'])
    Pt[:, 2] -= (0.009 if child else 0.004) * hs
    add_part('teeth', groups['helper-upper-teeth'] + groups['helper-lower-teeth'], color=(0.9, 0.87, 0.78), P=Pt)
    add_part('tongue', groups['helper-tongue'], color=(0.72, 0.36, 0.36))
    # a dark inside of the mouth behind the teeth (the head is hollow)
    mc = np.array([mouth[0], seam_y - 0.004 * hs, mouth[2] - 0.03 * hs])
    sph_v, sph_i = [], []
    for i in range(9):
        th = np.pi * i / 8
        for k in range(16):
            ph = 2 * np.pi * k / 16
            sph_v.append(mc + np.array([0.022 * hs * np.sin(th) * np.cos(ph), 0.017 * hs * np.cos(th), 0.022 * hs * np.sin(th) * np.sin(ph)]))
    for i in range(8):
        for k in range(16):
            a0, a1 = i * 16 + k, i * 16 + (k + 1) % 16
            sph_i += [[a0, a1, a0 + 16], [a1, a1 + 16, a0 + 16]]
    add_solid('mouth', np.array(sph_v), np.array(sph_i), 'head', (0.09, 0.025, 0.025))

    # ---- skin with a little life: warmer lips and cheeks
    skin = np.tile(np.array(cfg['skin'], np.float32), (nv, 1))
    lip_e = ((V[:, 0] - mouth[0]) / (0.026 * hs)) ** 2 + ((V[:, 1] - mouth[1]) / (0.013 * hs)) ** 2
    skin[(lip_e < 1) & (V[:, 2] > mouth[2] - 0.012 * hs)] = np.array(cfg['skin']) * np.array([0.92, 0.78, 0.86])
    # the inside of the lips and mouth: darker pink, not skin colour (seen when the mouth opens)
    Nf = vnormals(V, tris_of(groups['body']))
    inner = ((np.abs(V[:, 0] - mouth[0]) < 0.021 * hs) & (np.abs(V[:, 1] - mouth[1]) < 0.011 * hs)
             & (V[:, 2] < mouth[2] - 0.005 * hs) & (V[:, 2] > mouth[2] - 0.06 * hs) & (Nf[:, 2] < 0.35))
    skin[inner] = [0.42, 0.17, 0.17]
    for side in (-1, 1):
        d = np.linalg.norm(V - np.array([side * 0.045 * hs, eye_y - 0.035 * hs, eyeL[2] - 0.01 * hs]), axis=1)
        w = np.clip(1 - d / (0.035 * hs), 0, 1)[:, None] * 0.22
        skin = skin * (1 - w) + np.array([0.86, 0.5, 0.44]) * w
    add_part('skin', groups['body'], colors=skin)

    # ---- beard: cheeks, jaw, chin and moustache; longer towards the chin
    if cfg['beard']:
        bd = cfg['beard']
        top = nose_tip[1] - 0.01 * hs + 0.05 * hs * np.clip((ax - 0.015 * hs) / (0.05 * hs), 0, 1)
        mouth_open = ((V[:, 0] - mouth[0]) / (0.022 * hs)) ** 2 + ((V[:, 1] - mouth[1] + 0.005 * hs) / (0.009 * hs)) ** 2
        field = np.minimum.reduce([
            top - yv,
            (V[:, 2] - (headc[2] - 0.035 * hs)),
            0.08 * hs - ax,
            np.where(V[:, 2] > mouth[2] - 0.02 * hs, (np.sqrt(mouth_open) - 1) * 0.01, 1),
            np.where(V[:, 2] < mouth[2] - 0.045 * hs, yv - (chin_y + 0.01 * hs), 1),
        ])
        field[~in_head] = -1
        fids, k = shell(field, 0.006)
        grow = np.clip((top - yv) / (0.09 * hs), 0, 1)
        off = -0.002 + (0.005 + bd['full'] * grow) * k
        Pb = V.copy()
        chin = np.clip((chin_y + 0.025 * hs - yv) / (0.04 * hs), 0, 1) * (ax < 0.06 * hs)
        Pb[:, 1] -= bd['length'] * chin ** 1.3
        Pb[:, 2] += 0.3 * bd['length'] * chin
        add_part('beard', fids, offset=off, color=bd['color'], P=Pb)

    # ---- head covering (tichel) for married women: over the scalp to the nape, smooth edges
    if cfg.get('scarf'):
        zr = np.clip((V[:, 2] - headc[2]) / (0.08 * hs), -1, 1)
        line = np.where(zr > 0.2, eye_y + 0.03 * hs, eye_y - 0.07 * hs * (0.2 - zr) / 1.2)
        sfield = np.minimum(yv - line, 0.04 - np.exp(-(((ax - 0.07 * hs) / (0.02 * hs)) ** 2 + ((yv - eye_y + 0.01 * hs) / (0.025 * hs)) ** 2 + ((V[:, 2] - headc[2]) / (0.025 * hs)) ** 2)) * 0.06)
        sfield[~in_head] = -1
        fids_s, ks = shell(sfield, 0.008)
        add_part('scarf', fids_s, offset=-0.002 + 0.022 * ks, color=cfg['scarf'])

    # kippah frame (used to clear the hair under it and to build it below)
    if cfg['kippah']:
        scalp = hd[(yv[hd] > eye_y + 0.02 * hs)]
        top_i = scalp[np.argmax(yv[scalp])]
        n_up = np.array([0.0, 1.0, -0.25]); n_up /= np.linalg.norm(n_up)  # the crown, tipped a little back
        a = np.array([1.0, 0, 0]); b = np.cross(n_up, a); b /= np.linalg.norm(b)
        c0 = V[top_i] + b * (0.024 * hs)  # centre a little behind the top of the head (b points back)
        Nb = vnormals(V, tris_of(groups['body']))
        scalp = scalp[(Nb[scalp] @ n_up) > 0.25]  # only the upward-facing scalp, never the face or neck
        rel = V[scalp] - c0
        su, sv, sh = rel @ a, rel @ b, rel @ n_up  # scalp in the kippah's own frame

        R = 0.068 * hs + 0.004

    # ---- hair: short on the scalp, or long (girl) from the hair helper without the fringe
    zrel = np.clip((V[:, 2] - headc[2]) / (0.08 * hs), -1, 1)  # +1 forehead, -1 back of the head
    hairline = np.where(zrel > 0.3, eye_y + (0.045 * zrel + 0.025) * hs, eye_y - 0.035 * hs * (1 - zrel) / 1.3)
    ear = np.exp(-(((ax - 0.07 * hs) / (0.02 * hs)) ** 2 + ((yv - eye_y + 0.01 * hs) / (0.03 * hs)) ** 2 + ((V[:, 2] - headc[2]) / (0.03 * hs)) ** 2))
    hfield = np.minimum(yv - hairline, 0.03 - ear * 0.05)
    hfield[~in_head] = -1
    fids, k = shell(hfield, 0.008)
    add_part('hair', fids, offset=-0.002 + 0.006 * k, color=cfg['hair'])
    if cfg.get('long_hair'):
        hf = [fi for fi in groups['helper-hair']
              if not (V[faces[fi]].mean(0)[2] > headc[2] + 0.02 * hs and V[faces[fi]].mean(0)[1] < eye_y + 0.05 * hs)]
        Ph = V.copy()
        back = np.clip((eye_y - yv) / 0.15, 0, 1)
        Ph[:, 2] -= 0.02 * back  # falls down the back, behind the shoulders
        add_part('hair', hf, offset=0.004, color=cfg['hair'], P=Ph)

    # ---- kippah: black velvet laid over the scalp itself (so it hugs the head and never lets hair
    # through). The scalp under it is subdivided finely, so its round edge, the four sewn panels
    # and the stitched edge come out smooth; the edge dives under the hair in a clean circle.
    if cfg['kippah']:
        Nb = vnormals(V, tris_of(groups['body']))
        kf_v = lambda P: R - np.hypot((P - c0) @ a, (P - c0) @ b)
        cand = [fi for fi in groups['body'] if in_head[faces[fi]].all() and (kf_v(V[faces[fi]]) > -0.008).any()
                and ((V[faces[fi]] - c0) @ n_up > -0.08).all()]
        T = tris_of(cand)
        n = 7
        bary = np.array([(i / n, j / n) for i in range(n + 1) for j in range(n + 1 - i)])
        idx = {(i, j): k for k, (i, j) in enumerate((i, j) for i in range(n + 1) for j in range(n + 1 - i))}
        sub = []
        for i in range(n):
            for j in range(n - i):
                sub.append([idx[(i, j)], idx[(i + 1, j)], idx[(i, j + 1)]])
                if j < n - i - 1:
                    sub.append([idx[(i + 1, j)], idx[(i + 1, j + 1)], idx[(i, j + 1)]])
        sub = np.array(sub)
        w0 = 1 - bary[:, 0] - bary[:, 1]
        P_all, I_all, m = [], [], len(bary)
        for t, (i0, i1, i2) in enumerate(T):
            p = w0[:, None] * V[i0] + bary[:, :1] * V[i1] + bary[:, 1:] * V[i2]
            nn = w0[:, None] * Nb[i0] + bary[:, :1] * Nb[i1] + bary[:, 1:] * Nb[i2]
            nn /= np.linalg.norm(nn, axis=1, keepdims=True)
            f = kf_v(p)
            kk = smooth01(f / 0.004)
            off = -0.003 + 0.0135 * kk + 0.003 * np.clip(f / R, 0, 1)
            P_all.append(p + nn * off[:, None])
            keep = (f[sub] > -0.004).any(1)
            I_all.append(sub[keep] + t * m)
        P = np.vstack(P_all); I = np.vstack(I_all)
        used = np.unique(I); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
        P = P[used]; I = remap[I]
        rel = P - c0
        ph = np.arctan2(rel @ b, rel @ a)
        f = kf_v(P)
        seam = np.abs(((ph / (np.pi / 2)) % 1) - 0.5) > 0.485
        edge = (f > 0) & (f < 0.0045)
        stitch = edge & (np.sin(ph * 90) > 0.3)
        kc = np.tile(np.array([0.034, 0.034, 0.04], np.float32), (len(P), 1))
        kc[seam | edge] = [0.017, 0.017, 0.02]
        kc[stitch] = [0.05, 0.05, 0.056]
        add_solid('kippah', P, I, 'head', kc)

    # ---- clothes from the tights helper
    tf = groups['helper-tights']
    waist = head['pelvis'][1] + 0.1 * hs
    ankle = (head['foot_l'][1] + head['foot_r'][1]) / 2 + 0.035
    cen = lambda fi: V[faces[fi]].mean(0)
    arm_bones = {bidx[b] for b in bones if b.startswith(('upperarm', 'lowerarm', 'hand', 'clavicle'))}
    is_arm = lambda fi: all(J[i, 0] in arm_bones for i in faces[fi])
    collar = lambda c: neck[1] - 0.035 * hs + 0.045 * hs * np.clip((neck[2] + 0.03 * hs - c[2]) / (0.07 * hs), 0, 1)
    # the neckline dives under the skin smoothly instead of following the triangle edges
    cf = collar(V.T) - yv
    shirt = [fi for fi in tf if (is_arm(fi) or cen(fi)[1] > waist - 0.03) and (cf[faces[fi]] > 0).any()]
    add_part('shirt', shirt, offset=-0.003 + 0.01 * smooth01(cf / 0.012), color=cfg.get('shirt', (0.93, 0.93, 0.92)))
    # jacket (grown men): black, over the shirt to below the hips, sleeves to the wrist, a V
    # opening at the front that shows the white shirt; hidden unless a look asks for it, so the
    # same model serves learners indoors (shirt) and chassidim outdoors (jacket and hat)
    if cfg.get('jacket'):
        chest_y = neck[1] - 0.24 * hs
        hem = head['pelvis'][1] - 0.06 * hs
        front = V[:, 2] > head['spine_03'][2]
        vw = np.clip((yv - chest_y) / (neck[1] - chest_y), 0, 1) * 0.115 * hs  # V half-width
        jf = np.minimum.reduce([
            collar(V.T) - 0.006 - yv,
            np.where(front, np.abs(V[:, 0] - neck[0]) - vw, 1),
            np.where(J[:, 0] == bidx['hand_l'], -1, 1), np.where(J[:, 0] == bidx['hand_r'], -1, 1),
            yv - hem,
        ])
        arm_v = np.isin(J[:, 0], list(arm_bones))
        jf = np.where(arm_v, np.minimum(collar(V.T) - yv, 1), jf)
        jfids = [fi for fi in tf if (jf[faces[fi]] > 0).any() and (is_arm(fi) or cen(fi)[1] > hem - 0.03)]
        hips = np.clip((waist + 0.02 - yv) / 0.12, 0, 1)  # flares a little over the hips
        add_part('jacket', jfids, offset=-0.004 + (0.019 + 0.01 * hips) * smooth01(jf / 0.01), color=(0.035, 0.035, 0.04))
    shoes = [fi for fi in tf if cen(fi)[1] <= ankle + 0.01]
    if cfg.get('skirt'):
        sk = groups['helper-skirt']
        Ps = V.copy()
        flare = np.clip((waist - yv) / 0.5, 0, 1)
        Ps[:, 0] *= 1 + 0.12 * flare
        Ps[:, 2] = head['pelvis'][2] + (Ps[:, 2] - head['pelvis'][2]) * (1 + 0.15 * flare)
        add_part('skirt', sk, offset=0.012, color=(0.12, 0.14, 0.26), P=Ps)
        legs = [fi for fi in tf if ankle < cen(fi)[1] <= waist + 0.02 and not is_arm(fi)]
        add_part('trousers', legs, offset=0.002, color=(0.1, 0.1, 0.14))  # stockings
    else:
        pants = [fi for fi in tf if ankle < cen(fi)[1] <= waist + 0.02 and not is_arm(fi)]
        loose = np.full(nv, 0.012) + 0.006 * np.clip((waist - 0.35 - yv) / 0.4, 0, 1)
        add_part('trousers', pants, offset=loose, color=(0.05, 0.05, 0.06))
    add_part('shoes', shoes, offset=0.012, color=(0.02, 0.02, 0.02))

    # ---- eyes: white, brown iris, dark pupil
    eye_col = np.tile(np.array([0.92, 0.9, 0.86], np.float32), (nv, 1))
    for eg in ('helper-l-eye', 'helper-r-eye'):
        c = center(eg)
        vs = gverts(eg)
        r = np.linalg.norm(V[vs] - c, axis=1).max()
        for i in vs:
            dz = (V[i] - c)[2] / r
            if dz > 0.93: eye_col[i] = [0.03, 0.02, 0.02]
            elif dz > 0.72: eye_col[i] = [0.3, 0.18, 0.09]
    add_part('eyes', groups['helper-l-eye'] + groups['helper-r-eye'], colors=eye_col)

    # ---- glasses
    if cfg['glasses']:
        gp, gi, n = [], [], 0
        def push(P, I):
            nonlocal n
            gp.append(P); gi.append(I + n); n += len(P)
        for c in (eyeL, eyeR):
            cc = c + np.array([0, 0, 0.022])
            push(*tube([cc + np.array([np.cos(t) * 0.021, np.sin(t) * 0.016, 0]) for t in np.linspace(0, 2 * np.pi, 21)], 0.0012, 6))
        push(*tube(sorted([eyeL + [-0.021, 0.004, 0.022], (eyeL + eyeR) / 2 + [0, 0.008, 0.024], eyeR + [0.021, 0.004, 0.022]], key=lambda p: p[0]), 0.0012, 6))
        for c, s in ((eyeL, 1), (eyeR, -1)):
            push(*tube([c + np.array([s * 0.021, 0.004, 0.02]), c + np.array([s * 0.03, 0.006, -0.06])], 0.0012, 6))
        add_solid('glasses', np.vstack(gp), np.vstack(gi), 'head', (0.12, 0.1, 0.08))

    # ---- tzitzit: four white strands at the hips
    if cfg['tzitzit']:
        tp, ti, n = [], [], 0
        hip = head['pelvis']
        for sx in (-1, 1):
            for sz in (-1, 1):
                base = np.array([hip[0] + sx * 0.17 * hs, waist - 0.02, hip[2] + sz * 0.06 * hs])
                for k in range(4):
                    o = np.array([k * 0.003 - 0.0045, 0, (k % 2) * 0.003])
                    P, I = tube([base + o + np.array([0, -t * 0.3 * hs, 0.006 * np.sin(t * 5 + k)]) for t in np.linspace(0, 1, 6)], 0.0011, 4)
                    tp.append(P); ti.append(I + n); n += len(P)
        add_solid('tzitzit', np.vstack(tp), np.vstack(ti), 'pelvis', (0.95, 0.95, 0.93))

    write_glb(f'{OUTDIR}/real_{name}.glb', parts, head)
    print(f'real_{name}.glb: {sum(len(p[6]) for p in parts)} triangles, height {V[body_ids, 1].max():.2f} m')


MAT = {'skin': (0.55, 0), 'shirt': (0.85, 0), 'trousers': (0.75, 0), 'skirt': (0.8, 0), 'shoes': (0.3, 0),
       'hair': (0.85, 0), 'beard': (0.9, 0), 'kippah': (0.95, 0), 'eyes': (0.15, 0), 'glasses': (0.35, 0.6), 'tzitzit': (0.85, 0), 'scarf': (0.9, 0), 'jacket': (0.7, 0), 'teeth': (0.3, 0), 'tongue': (0.5, 0), 'mouth': (1, 0)}


def write_glb(path, parts, head):
    buf = bytearray()
    views, accessors, materials, prims = [], [], [], []

    def add(arr, target=None, comp=5126, typ='VEC3', minmax=False):
        while len(buf) % 4: buf.append(0)
        data = np.ascontiguousarray(arr).tobytes()
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(data), **({'target': target} if target else {})})
        buf.extend(data)
        a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': typ}
        if minmax: a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        accessors.append(a)
        return len(accessors) - 1

    matidx = {}
    for name, P, Nn, C, JJ, WW, I in parts:
        if name not in matidx:
            r, m = MAT[name]
            matidx[name] = len(materials)
            materials.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'roughnessFactor': r, 'metallicFactor': m},
                              **({'doubleSided': True} if name in ('kippah', 'hair', 'beard', 'skirt', 'scarf') else {})})
        prims.append({'attributes': {'POSITION': add(P, 34962, minmax=True), 'NORMAL': add(Nn, 34962), 'COLOR_0': add(C, 34962),
                                     'JOINTS_0': add(JJ, 34962, 5121, 'VEC4'), 'WEIGHTS_0': add(WW, 34962, 5126, 'VEC4')},
                      'indices': add(I.reshape(-1), 34963, 5125, 'SCALAR'), 'material': matidx[name]})
    nodes = []
    for b in bones:
        p = rig[b]['parent']
        nodes.append({'name': b, 'translation': [float(x) for x in head[b] - (head[p] if p else 0)]})
    for i, b in enumerate(bones):
        ch = [bidx[c] for c in bones if rig[c]['parent'] == b]
        if ch: nodes[i]['children'] = ch
    ibm = np.zeros((len(bones), 16), np.float32)
    for i, b in enumerate(bones):
        M = np.eye(4, dtype=np.float32); M[:3, 3] = -head[b]
        ibm[i] = M.T.reshape(-1)
    ibm_acc = add(ibm, None, 5126, 'MAT4')
    nodes.append({'name': 'person', 'mesh': 0, 'skin': 0})
    nodes.append({'name': 'person_root', 'children': [len(nodes) - 1, bidx['Root']]})
    gltf = {'asset': {'version': '2.0', 'generator': 'make-people.py (MakeHuman/MPFB2 CC0 data)', 'copyright': 'CC0'},
            'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes,
            'meshes': [{'name': 'person', 'primitives': prims}],
            'skins': [{'joints': list(range(len(bones))), 'inverseBindMatrices': ibm_acc, 'skeleton': bidx['Root']}],
            'materials': materials, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    while len(buf) % 4: buf.append(0)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)


for name in ONLY:
    build(name, PRESETS[name])
