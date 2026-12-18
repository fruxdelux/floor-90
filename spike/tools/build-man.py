"""Builds spike/man.json + spike/man.bin: one 3D man for the figure spike, from MakeHuman's CC0 assets.
  python build-man.py <folder with base.obj, default.mhskel, default_weights.mhw and the .target files> <out folder>
Body: base mesh + young male + some muscle. The 163-bone MakeHuman skeleton is merged into 22 bones that the exercises move.
Clothes are colours painted on the skin (T-shirt, shorts, shoes), plus short hair and eyes."""
import json, os, sys, struct
import numpy as np
src, out = sys.argv[1], sys.argv[2]
def rd(n): return open(os.path.join(src, n), encoding='utf8').read()

# ---------- mesh ----------
V, groups, faces, cur = [], {}, [], None
for line in rd('base.obj').splitlines():
    if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '): cur = line[2:].strip()
    elif line.startswith('f '):
        idx = [int(p.split('/')[0]) - 1 for p in line.split()[1:]]
        faces.append((cur, idx))
V = np.array(V)
for name, w in [('caucasian-male-young', 1.0), ('universal-male-young-averagemuscle-averageweight', 0.5), ('universal-male-young-maxmuscle-averageweight', 0.5)]:
    for line in rd(name + '.target').splitlines():
        p = line.split()
        if len(p) == 4 and not line.startswith('#'): V[int(p[0])] += w * np.array([float(x) for x in p[1:]])
skel = json.loads(rd('default.mhskel')); W = json.loads(rd('default_weights.mhw'))['weights']
J = {k: V[v].mean(0) for k, v in skel['joints'].items()}
head = lambda b: J[skel['bones'][b]['head']]; tail = lambda b: J[skel['bones'][b]['tail']]

# ---------- 22 bones ----------
def side(b, s): return b.replace('*', s)
RIG = [  # name, parent, MakeHuman bones whose weights it takes, where the bone starts, where it ends
    ('hips', None, ['root', 'pelvis.L', 'pelvis.R', 'spine05'], head('spine05'), head('spine04')),
    ('spine', 'hips', ['spine04', 'spine03'], head('spine04'), head('spine02')),
    ('chest', 'spine', ['spine02', 'spine01', 'breast.L', 'breast.R'], head('spine02'), head('neck01')),
    ('neck', 'chest', ['neck01', 'neck02', 'neck03'], head('neck01'), head('head')),
    ('head', 'neck', ['head', '#face'], head('head'), tail('head')),
]
for s, S in [('l', 'L'), ('r', 'R')]:
    RIG += [
        (f'clav_{s}', 'chest', [f'clavicle.{S}'], head(f'clavicle.{S}'), head(f'shoulder01.{S}')),
        (f'arm_{s}', f'clav_{s}', [f'shoulder01.{S}', f'upperarm01.{S}', f'upperarm02.{S}'], head(f'upperarm01.{S}'), head(f'lowerarm01.{S}')),
        (f'fore_{s}', f'arm_{s}', [f'lowerarm01.{S}', f'lowerarm02.{S}'], head(f'lowerarm01.{S}'), head(f'wrist.{S}')),
        (f'hand_{s}', f'fore_{s}', [f'wrist.{S}', f'#hand.{S}'], head(f'wrist.{S}'), tail(f'finger3-1.{S}') if f'finger3-1.{S}' in skel['bones'] else tail(f'wrist.{S}')),
        (f'thigh_{s}', 'hips', [f'upperleg01.{S}', f'upperleg02.{S}'], head(f'upperleg01.{S}'), head(f'lowerleg01.{S}')),
        (f'shin_{s}', f'thigh_{s}', [f'lowerleg01.{S}', f'lowerleg02.{S}'], head(f'lowerleg01.{S}'), head(f'foot.{S}')),
        (f'foot_{s}', f'shin_{s}', [f'foot.{S}'], head(f'foot.{S}'), tail(f'foot.{S}')),
        (f'toes_{s}', f'foot_{s}', [f'#toe.{S}'], tail(f'foot.{S}'), tail(f'toe3-1.{S}') if f'toe3-1.{S}' in skel['bones'] else tail(f'foot.{S}')),
    ]
names = [r[0] for r in RIG]; owner = {}
for i, (n, _, src_bones, _, _) in enumerate(RIG):
    for b in src_bones: owner[b] = i
for b in skel['bones']:  # everything not named goes to the nearest named part
    if b in owner: continue
    if any(k in b for k in ['finger', 'metacarpal']): owner[b] = names.index('hand_' + b[-1].lower())
    elif 'toe' in b: owner[b] = names.index('toes_' + b[-1].lower())
    else: owner[b] = names.index('head')  # face muscles, eyes, jaw, tongue
n = len(V); acc = np.zeros((n, len(RIG)))
for b, lst in W.items():
    for vi, w in lst: acc[vi, owner[b]] += w

# ---------- which faces to keep ----------
keep_groups = {'body', 'helper-l-eye', 'helper-r-eye'}
tris, used = [], set()
for g, f in faces:
    if g not in keep_groups: continue
    tris += [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] if len(f) == 4 else [f[:3]]
tris = np.array(tris); vids = np.unique(tris); remap = -np.ones(n, int); remap[vids] = np.arange(len(vids))
eye_v = set(); [eye_v.update(f) for g, f in faces if g in ('helper-l-eye', 'helper-r-eye')]
eye_center = {s: V[[v for g, f in faces if g == f'helper-{s}-eye' for v in f]].mean(0) for s in 'lr'}
for e in eye_v:  # eyes follow the head
    acc[e] = 0; acc[e, names.index('head')] = 1

# ---------- colours (painted clothes) ----------
P = V / 10  # metres
JJ = {r[0]: (np.array(r[3]) / 10, np.array(r[4]) / 10) for r in RIG}
dom = acc.argmax(1)
def along(i, bone):  # 0 at the bone's start, 1 at its end
    a, b = JJ[bone]; d = b - a; return np.dot(P[i] - a, d) / np.dot(d, d)
SKIN, SHIRT, SHORTS, SHOE, SOLE, HAIR, EYEW, IRIS, LIP = (0.87, 0.64, 0.50), (0.93, 0.93, 0.90), (0.20, 0.42, 0.72), (0.16, 0.19, 0.24), (0.97, 0.97, 0.95), (0.26, 0.17, 0.11), (0.97, 0.97, 0.97), (0.20, 0.14, 0.10), (0.78, 0.47, 0.42)
col = np.tile(SKIN, (n, 1)).astype(float)
waist = JJ['spine'][0][1] + 0.02; neck_y = JJ['neck'][0][1] - 0.035; head_a, head_b = JJ['head']
ear_z = head_a[2] - 0.01; brow_y = head_a[1] + 0.07
for i in vids:
    nm = names[dom[i]]
    if i in eye_v:
        c = eye_center['l' if P[i][0] > 0 else 'r'] / 10; d = P[i] - c; col[i] = IRIS if d[2] > 0.0085 and np.hypot(d[0], d[1]) < 0.006 else EYEW; continue
    if nm in ('chest', 'spine', 'clav_l', 'clav_r') or (nm == 'hips' and P[i][1] > waist):
        if P[i][1] < neck_y: col[i] = SHIRT
    if nm.startswith('arm_') and along(i, nm) < 0.42: col[i] = SHIRT
    if (nm == 'hips' and P[i][1] <= waist) or (nm.startswith('thigh_') and along(i, nm) < 0.58): col[i] = SHORTS
    if nm.startswith('foot_') or nm.startswith('toes_') or (nm.startswith('shin_') and along(i, nm) > 0.93): col[i] = SHOE if P[i][1] - P[:, 1].min() > 0.022 else SOLE
    if nm == 'head':
        y, z = P[i][1], P[i][2]
        if (y > brow_y + 0.012 and z < head_a[2] + 0.075) or (z < ear_z - 0.03 and y > head_a[1] - 0.02) or (y > brow_y + 0.04):
            col[i] = HAIR
mouth = J['joint-mouth'] / 10 if 'joint-mouth' in J else None
if mouth is not None:
    for i in vids:
        d = P[i] - mouth
        if names[dom[i]] == 'head' and abs(d[1]) < 0.009 and abs(d[0]) < 0.026 and d[2] > -0.01 and col[i] is not None and tuple(col[i]) == SKIN: col[i] = LIP

# ---------- 4 strongest bones per vertex ----------
vi = vids; sk = np.argsort(-acc[vi], 1)[:, :4]; sw = np.take_along_axis(acc[vi], sk, 1); sw[sw.sum(1) == 0, 0] = 1; sw = sw / sw.sum(1, keepdims=True)
pos = P[vi]; lo = pos.min(0) - 0.01; hi = pos.max(0) + 0.01
q = np.round((pos - lo) / (hi - lo) * 65535).astype('<u2')
blob = q.tobytes() + remap[tris].astype('<u2').tobytes() + sk.astype('u1').tobytes() + np.round(sw * 255).astype('u1').tobytes() + np.round(col[vi] * 255).astype('u1').tobytes()
os.makedirs(out, exist_ok=True); open(os.path.join(out, 'man.bin'), 'wb').write(blob)
meta = {'source': 'MakeHuman 1.x base mesh, targets, default skeleton and weights (CC0 1.0). Built by tools/build-man.py.', 'vertices': int(len(vi)), 'triangles': int(len(tris)), 'box': [lo.tolist(), hi.tolist()],
        'bones': [{'name': r[0], 'parent': r[1], 'head': (np.array(r[3]) / 10).round(4).tolist(), 'tail': (np.array(r[4]) / 10).round(4).tolist()} for r in RIG],
        'eyes': {s: (eye_center[s] / 10).round(4).tolist() for s in 'lr'}, 'height': float(pos[:, 1].max() - pos[:, 1].min())}
json.dump(meta, open(os.path.join(out, 'man.json'), 'w'), indent=1)
print(len(vi), 'vertices', len(tris), 'triangles', len(blob) // 1024, 'KB', 'height', round(meta['height'], 3), 'm')
