#!/usr/bin/env python3
"""Build a semi-realistic chassid (real-life proportions) as a skinned GLB.

Source data: the MakeHuman base mesh, macro targets and "game_engine" rig + weights shipped
with MPFB2 (https://github.com/makehumancommunity/mpfb2, src/mpfb/data — CC0 assets).
Clothes, beard and kippah are built here from the base mesh's own helper geometry, so the
result is CC0 as well.

    git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/mpfb2
    (sparse-checkout: src/mpfb/data/3dobjs, src/mpfb/data/rigs/standard/*game_engine.json,
     src/mpfb/data/targets/macrodetails/*)
    python3 tools/make-chassid.py <mpfb2>/src/mpfb/data src/game/seforim/models/chassid_real.glb

Output: one mesh with a primitive per material (skin, shirt, trousers, shoes, hair, beard,
kippah, eyes, glasses, tzitzit), a 53-bone skin with world-aligned (unrotated) bones, units in
metres, facing +Z. Materials are plain colours; the game adds the fine detail in its shaders.
"""
import gzip, json, struct, sys
from collections import defaultdict
import numpy as np

DATA, OUT = sys.argv[1], sys.argv[2]
SCALE = 0.1  # MakeHuman units are decimetres

# ---------------------------------------------------------------- base mesh
V, faces, groups = [], [], defaultdict(list)
g = None
for line in open(f'{DATA}/3dobjs/base.obj'):
    if line.startswith('v '):
        V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '):
        g = line.split()[1]
    elif line.startswith('f '):
        f = [int(t.split('/')[0]) - 1 for t in line.split()[1:]]
        groups[g].append(len(faces))
        faces.append(f)
V = np.array(V)


def target(name, w=1.0):
    path = f'{DATA}/targets/macrodetails/{name}.target.gz'
    for line in gzip.open(path, 'rt'):
        p = line.split()
        if len(p) == 4 and not line.startswith('#'):
            V[int(p[0])] += w * np.array([float(p[1]), float(p[2]), float(p[3])])


# a grown man: male, ~30 years, average build, a little taller than the base, ideal proportions
target('caucasian-male-young', 1.0)
target('caucasian-male-old', 0.12)
target('height/male-young-averagemuscle-averageweight-minheight', 0.35)
target('proportions/male-young-averagemuscle-averageweight-idealproportions', 0.6)
target('universal-male-young-averagemuscle-maxweight', 0.15)
V *= SCALE
V[:, 1] -= V[np.array(groups_v := sorted({i for fi in groups['body'] for i in faces[fi]}))][:, 1].min()  # feet on y=0


def gverts(name):
    return sorted({i for fi in groups[name] for i in faces[fi]})


def center(name):
    return V[gverts(name)].mean(0)


# ---------------------------------------------------------------- rig
rig = json.load(open(f'{DATA}/rigs/standard/rig.game_engine.json'))
W = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights']
bones = list(rig.keys())
order = []
def visit(b):
    if b in order: return
    p = rig[b]['parent']
    if p: visit(p)
    order.append(b)
for b in bones: visit(b)
bones = order
bidx = {b: i for i, b in enumerate(bones)}
head = {}
for b in bones:
    h = rig[b]['head']
    head[b] = center(h['cube_name']) if h['strategy'] == 'CUBE' else V[h['vertex_indices']].mean(0)

nv = len(V)
wj = [[] for _ in range(nv)]
for b, lst in W.items():
    for vi, w in lst:
        wj[vi].append((w, bidx[b]))
J = np.zeros((nv, 4), np.uint8)
Wt = np.zeros((nv, 4), np.float32)
for i, l in enumerate(wj):
    l = sorted(l, reverse=True)[:4]
    if not l: l = [(1.0, bidx['pelvis'])]
    s = sum(w for w, _ in l)
    for k, (w, j) in enumerate(l):
        J[i, k] = j
        Wt[i, k] = w / s

# ---------------------------------------------------------------- normals
def vnormals(P, tris):
    n = np.zeros_like(P)
    a, b, c = P[tris[:, 0]], P[tris[:, 1]], P[tris[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3): np.add.at(n, tris[:, k], fn)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return n


def tris_of(face_ids):
    t = []
    for fi in face_ids:
        f = faces[fi]
        t.append([f[0], f[1], f[2]])
        if len(f) == 4: t.append([f[0], f[2], f[3]])
    return np.array(t, np.int64)


all_body_tris = tris_of(groups['body'])
N = vnormals(V, all_body_tris)

parts = []  # (name, positions, normals, colors, joints, weights, indices)


def add_part(name, face_ids=None, tris=None, offset=0.0, color=(1, 1, 1), colors=None, P=None, smooth_from=None):
    """Make a primitive from a subset of the base mesh (re-indexed), pushed out along normals."""
    T = tris if tris is not None else tris_of(face_ids)
    used = np.unique(T)
    remap = -np.ones(nv, np.int64)
    remap[used] = np.arange(len(used))
    PP = (P if P is not None else V)[used].copy()
    nn = vnormals(P if P is not None else V, T)[used]
    if np.ndim(offset) == 0:
        PP += nn * offset
    else:
        PP += nn * offset[used][:, None]
    nn = vnormals(np.zeros((nv, 3)) + 0, T)  # placeholder (recomputed below)
    tri = remap[T]
    nrm = vnormals(PP, tri)
    col = np.tile(np.array(color, np.float32), (len(used), 1)) if colors is None else colors[used]
    parts.append((name, PP.astype(np.float32), nrm.astype(np.float32), col.astype(np.float32), J[used], Wt[used], tri.astype(np.uint32)))


# ---- regions on the body
yv = V[:, 1]
jaw, neck, headc = head['head'], head['neck_01'], center('joint-head-2')
eyeL, eyeR = center('helper-l-eye'), center('helper-r-eye')
eye_y = (eyeL[1] + eyeR[1]) / 2
body_ids = np.array(gverts('body'))

# landmarks found from the face itself
neck_top = neck[1] + 0.06
hd = body_ids[(yv[body_ids] > neck[1] + 0.02)]
mid = hd[np.abs(V[hd, 0]) < 0.012]
nose_tip = V[mid[np.argmax(V[mid, 2])]]
lipz = mid[(yv[mid] < nose_tip[1] - 0.02) & (yv[mid] > nose_tip[1] - 0.07)]
mouth = V[lipz[np.argsort(-V[lipz, 2])[:6]]].mean(0)  # the most forward points under the nose: the lips
chin_y = nose_tip[1] - 0.075

# skin colour with a little life: warmer lips, cheeks and nose
skin = np.tile(np.array([0.74, 0.53, 0.43], np.float32), (nv, 1))
lip_e = ((V[:, 0] - mouth[0]) / 0.026) ** 2 + ((V[:, 1] - mouth[1]) / 0.013) ** 2
lips = (lip_e < 1) & (V[:, 2] > mouth[2] - 0.012)
skin[lips] = [0.68, 0.42, 0.38]
for side in (-1, 1):
    ch = np.array([side * 0.045, eye_y - 0.035, eyeL[2] - 0.01])
    d = np.linalg.norm(V - ch, axis=1)
    skin[d < 0.03] = skin[d < 0.03] * 0.8 + np.array([0.85, 0.48, 0.42]) * 0.2

# beard: cheeks, jaw, chin and moustache around the lips; fuller and longer towards the chin
ax = np.abs(V[:, 0] - headc[0])
top = nose_tip[1] - 0.01 + 0.05 * np.clip((ax - 0.015) / 0.05, 0, 1)  # rises along the cheeks
beard_v = np.zeros(nv, bool)
beard_v[hd] = True
front = V[:, 2] > headc[2] - 0.035
beard_v &= (yv < top) & front & (ax < 0.08)
mouth_open = ((V[:, 0] - mouth[0]) / 0.022) ** 2 + ((V[:, 1] - mouth[1] + 0.005) / 0.009) ** 2
beard_v &= ~((mouth_open < 1) & (V[:, 2] > mouth[2] - 0.02))
under = (yv < chin_y + 0.01) & (V[:, 2] < mouth[2] - 0.045)  # throat behind the chin
beard_v &= ~under
bf = [fi for fi in groups['body'] if all(beard_v[i] for i in faces[fi])]
k = np.clip((top - yv) / 0.09, 0, 1)
off = 0.003 + 0.012 * k
Pb = V.copy()
chin = np.clip((chin_y + 0.025 - yv) / 0.04, 0, 1) * (ax < 0.06)
Pb[:, 1] -= 0.045 * chin ** 1.3  # the beard hangs below the chin
Pb[:, 2] += 0.015 * chin
beard_col = np.tile(np.array([0.09, 0.07, 0.055], np.float32), (nv, 1))
add_part('beard', bf, offset=off, colors=beard_col, P=Pb)

add_part('skin', groups['body'], colors=skin)

# clothes from the tights helper: shirt above the waist, trousers (tucked over it) below,
# shoes at the feet
tf = groups['helper-tights']
waist = head['pelvis'][1] + 0.1
ankle = (head['foot_l'][1] + head['foot_r'][1]) / 2 + 0.035
cen = lambda fi: V[faces[fi]].mean(0)
arm_bones = {bidx[b] for b in bones if b.startswith(('upperarm', 'lowerarm', 'hand', 'clavicle'))}
is_arm = lambda fi: all(J[i, 0] in arm_bones for i in faces[fi])
shirt = [fi for fi in tf if (is_arm(fi) or cen(fi)[1] > waist - 0.03) and cen(fi)[1] < neck[1] - 0.035 + 0.045 * np.clip((neck[2] + 0.03 - cen(fi)[2]) / 0.07, 0, 1)]
pants = [fi for fi in tf if ankle < cen(fi)[1] <= waist + 0.02 and not is_arm(fi)]
shoes = [fi for fi in tf if cen(fi)[1] <= ankle + 0.01]
add_part('shirt', shirt, offset=0.007, color=(0.93, 0.93, 0.92))
loose = np.full(nv, 0.012)
loose += 0.006 * np.clip((waist - 0.35 - yv) / 0.4, 0, 1)  # trouser legs hang a little wider
add_part('trousers', pants, offset=loose, color=(0.05, 0.05, 0.06))
add_part('shoes', shoes, offset=0.012, color=(0.02, 0.02, 0.02))

# short hair on the scalp (from the body: above the hairline), black kippah on the crown
zrel = np.clip((V[:, 2] - headc[2]) / 0.08, -1, 1)  # +1 forehead, -1 back of the head
hairline = eye_y + 0.035 * (zrel > 0.3) + (0.045 * zrel - 0.01) * (zrel > 0.3) - 0.035 * (zrel <= 0.3) * (1 - zrel) / 1.3
hair_v = np.zeros(nv, bool)
hair_v[hd] = True
hair_v &= yv > hairline
ears = (ax > 0.06) & (yv < eye_y + 0.01) & (np.abs(V[:, 2] - headc[2]) < 0.03)
hair_v &= ~ears
hf = [fi for fi in groups['body'] if all(hair_v[i] for i in faces[fi])]
add_part('hair', hf, offset=0.004, color=(0.07, 0.055, 0.045))
top_y = V[hd, 1].max()
crown = np.array([headc[0], top_y, headc[2] - 0.035])
kf = [fi for fi in groups['body'] if hair_v[faces[fi]].all() and np.linalg.norm(cen(fi) - crown) < 0.065]
add_part('kippah', kf, offset=0.007, color=(0.015, 0.015, 0.02))

# eyes: white with a brown iris and a dark pupil
eye_col = np.tile(np.array([0.92, 0.9, 0.86], np.float32), (nv, 1))
for eg in ('helper-l-eye', 'helper-r-eye'):
    c = center(eg)
    vs = gverts(eg)
    r = np.linalg.norm(V[vs] - c, axis=1).max()
    for i in vs:
        d = (V[i] - c) / r
        if d[2] > 0.93: eye_col[i] = [0.03, 0.02, 0.02]
        elif d[2] > 0.72: eye_col[i] = [0.30, 0.18, 0.09]
add_part('eyes', groups['helper-l-eye'] + groups['helper-r-eye'], colors=eye_col)

# ---------------------------------------------------------------- extra solids (skinned rigidly)
extra = []  # (name, P, N, idx, bone, color)


def tube(path, r, seg=8):
    P, I = [], []
    path = np.array(path)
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
            b0, b1 = a0 + seg, a1 + seg
            I += [[a0, b0, a1], [a1, b0, b1]]
    return np.array(P), np.array(I)


# glasses: two thin rims and a bridge, like many of the men in the photo
gl_P, gl_I = [], []
for c in (eyeL, eyeR):
    cc = c + np.array([0, 0, 0.022])
    ring = [cc + np.array([np.cos(t) * 0.021, np.sin(t) * 0.016, 0]) for t in np.linspace(0, 2 * np.pi, 21)]
    P, I = tube(ring, 0.0012, 6)
    gl_I.append(I + sum(len(p) for p in gl_P)); gl_P.append(P)
bridge = [eyeL + np.array([-0.021, 0.004, 0.022]), (eyeL + eyeR) / 2 + np.array([0, 0.008, 0.024]), eyeR + np.array([0.021, 0.004, 0.022])]
bridge.sort(key=lambda p: p[0])
P, I = tube(bridge, 0.0012, 6); gl_I.append(I + sum(len(p) for p in gl_P)); gl_P.append(P)
for c, s in ((eyeL, 1), (eyeR, -1)):
    arm = [c + np.array([s * 0.021, 0.004, 0.02]), c + np.array([s * 0.03, 0.006, -0.06])]
    P, I = tube(arm, 0.0012, 6); gl_I.append(I + sum(len(p) for p in gl_P)); gl_P.append(P)
extra.append(('glasses', np.vstack(gl_P), np.vstack(gl_I), 'head', (0.12, 0.1, 0.08)))

# tzitzit: four strands of white threads hanging at the hips
tz_P, tz_I = [], []
hip = head['pelvis']
for sx in (-1, 1):
    for sz in (-1, 1):
        base = np.array([hip[0] + sx * 0.17, waist - 0.02, hip[2] + sz * 0.06])
        for k in range(4):
            o = np.array([k * 0.003 - 0.0045, 0, (k % 2) * 0.003])
            path = [base + o + np.array([0, -t * 0.32, 0.006 * np.sin(t * 5 + k)]) for t in np.linspace(0, 1, 6)]
            P, I = tube(path, 0.0011, 4)
            tz_I.append(I + sum(len(p) for p in tz_P)); tz_P.append(P)
extra.append(('tzitzit', np.vstack(tz_P), np.vstack(tz_I), 'pelvis', (0.95, 0.95, 0.93)))

for name, P, I, bone, col in extra:
    n = vnormals(P, I)
    m = len(P)
    jj = np.zeros((m, 4), np.uint8); jj[:, 0] = bidx[bone]
    ww = np.zeros((m, 4), np.float32); ww[:, 0] = 1
    parts.append((name, P.astype(np.float32), n.astype(np.float32), np.tile(np.array(col, np.float32), (m, 1)), jj, ww, I.astype(np.uint32)))

# ---------------------------------------------------------------- GLB writer
buf = bytearray()
views, accessors = [], []


def add(arr, target=None, comp=None, typ=None, minmax=False):
    while len(buf) % 4: buf.append(0)
    off = len(buf)
    data = np.ascontiguousarray(arr).tobytes()
    buf.extend(data)
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
    if target: v['target'] = target
    views.append(v)
    a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': typ}
    if minmax:
        a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accessors.append(a)
    return len(accessors) - 1


materials, prims = [], []
MAT = {  # name -> (roughness, metallic)
    'skin': (0.55, 0), 'shirt': (0.8, 0), 'trousers': (0.75, 0), 'shoes': (0.3, 0), 'hair': (0.85, 0),
    'beard': (0.9, 0), 'kippah': (0.95, 0), 'eyes': (0.15, 0), 'glasses': (0.35, 0.6), 'tzitzit': (0.85, 0),
}
for name, P, Nn, C, JJ, WW, I in parts:
    r, m = MAT[name]
    materials.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'roughnessFactor': r, 'metallicFactor': m},
                      **({'doubleSided': True} if name in ('kippah', 'hair', 'beard') else {})})
    prims.append({
        'attributes': {
            'POSITION': add(P, 34962, 5126, 'VEC3', True),
            'NORMAL': add(Nn, 34962, 5126, 'VEC3'),
            'COLOR_0': add(C, 34962, 5126, 'VEC3'),
            'JOINTS_0': add(JJ, 34962, 5121, 'VEC4'),
            'WEIGHTS_0': add(WW, 34962, 5126, 'VEC4'),
        },
        'indices': add(I.reshape(-1), 34963, 5125, 'SCALAR'),
        'material': len(materials) - 1,
    })

nodes = []
for b in bones:
    p = rig[b]['parent']
    t = head[b] - (head[p] if p else 0)
    nodes.append({'name': b, 'translation': [float(x) for x in t]})
for i, b in enumerate(bones):
    ch = [bidx[c] for c in bones if rig[c]['parent'] == b]
    if ch: nodes[i]['children'] = ch
ibm = np.zeros((len(bones), 16), np.float32)
for i, b in enumerate(bones):
    M = np.eye(4, dtype=np.float32); M[:3, 3] = -head[b]
    ibm[i] = M.T.reshape(-1)  # column-major
ibm_acc = add(ibm, None, 5126, 'MAT4')
mesh_node = len(nodes)
nodes.append({'name': 'chassid', 'mesh': 0, 'skin': 0})
root = len(nodes)
nodes.append({'name': 'chassid_real', 'children': [mesh_node, bidx['Root']]})

gltf = {
    'asset': {'version': '2.0', 'generator': 'make-chassid.py (MakeHuman/MPFB2 CC0 data)', 'copyright': 'CC0'},
    'scene': 0, 'scenes': [{'nodes': [root]}], 'nodes': nodes,
    'meshes': [{'name': 'chassid', 'primitives': prims}],
    'skins': [{'joints': list(range(len(bones))), 'inverseBindMatrices': ibm_acc, 'skeleton': bidx['Root']}],
    'materials': materials, 'accessors': accessors, 'bufferViews': views,
    'buffers': [{'byteLength': len(buf)}],
}
js = json.dumps(gltf, separators=(',', ':')).encode()
js += b' ' * ((4 - len(js) % 4) % 4)
while len(buf) % 4: buf.append(0)
with open(OUT, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)
print(OUT, len(buf) // 1024, 'KB,', sum(len(p[6]) for p in parts), 'triangles,', len(bones), 'bones,',
      'height %.2f m' % V[body_ids][:, 1].max())
