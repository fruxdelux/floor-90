"""Floor 90 v6: the one character. Man in his 40s: short full beard, a little grey hair, only yellow shorts (bare chest, bare feet).
Repaints the vertex colours of tools/man-base.bin (the v5 mesh, kept untouched) and writes man/man.bin. The mesh and bones do not change.
  python tools/restyle-man.py            (from the app folder)"""
import json, os
import numpy as np
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
m = json.load(open(os.path.join(root, 'man', 'man.json'))); b = open(os.path.join(root, 'tools', 'man-base.bin'), 'rb').read()
n, t = m['vertices'], m['triangles']; lo, hi = np.array(m['box'][0]), np.array(m['box'][1])
o = 0; q = np.frombuffer(b, '<u2', n * 3, o).reshape(n, 3); o += n * 6 + t * 6; tri_end = o
si = np.frombuffer(b, 'u1', n * 4, o).reshape(n, 4); o += n * 8; col0 = np.frombuffer(b, 'u1', n * 3, o).reshape(n, 3)
P = lo + (hi - lo) * q / 65535; names = [x['name'] for x in m['bones']]; dom = si[:, 0]
head_i = names.index('head'); is_head = dom == head_i
c0 = col0.astype(int)
def near(c, k): return (np.abs(c0 - np.array(k)) < 3).all(1)
SKIN = near(c0, (222, 163, 128)); SHIRT = near(c0, (237, 237, 230)); SHORTS = near(c0, (51, 107, 184)); SHOE = near(c0, (41, 48, 61)); EYEW = near(c0, (247, 247, 247)); IRIS = near(c0, (51, 36, 26))
HAIR = near(c0, (66, 43, 28)); EYE = EYEW | IRIS
rng = np.random.default_rng(40)
col = c0.astype(float) / 255
skin = np.array([0.84, 0.60, 0.47])  # a little weathered, not a boy's pink
col[SKIN | SHIRT | SHOE] = skin
# eye white / iris stay: only head vertices that were not skin
yel = np.array([1.0, 0.80, 0.08]); col[SHORTS] = yel
# a little cloth shading: a darker waistband
waist_top = P[SHORTS][:, 1].max(); band = SHORTS & (P[:, 1] > waist_top - 0.025); col[band] = yel * 0.86
# ---------- face ----------
eye_y, mouth_y, chin_y = 0.822, 0.742, 0.700
H = P.copy(); x, y, z = H[:, 0], H[:, 1], H[:, 2]
front = is_head & ~EYE
sm = lambda a, e0, e1: np.clip((a - e0) / (e1 - e0), 0, 1) ** 2 * (3 - 2 * np.clip((a - e0) / (e1 - e0), 0, 1))
# beard: cheeks and jaw from the sideburns down, chin, moustache; not the lips, not the nose, not the eye sockets
low = sm(eye_y - 0.040 - y, 0, 0.022)                          # starts below the cheekbone
ear = sm(z, 0.0, 0.05)                                       # not behind the ears (hair there)
nose = 1 - sm(0.030 - np.hypot(x, y - 0.775), 0, 0.012) * 0 - np.where((np.abs(x) < 0.024) & (y > 0.752) & (z > 0.14), 1, 0)  # keep the nose clear
lips = np.where((np.abs(x) < 0.021) & (np.abs(y - mouth_y) < 0.0045) & (z > 0.12), 1, 0)
under = sm(y - (chin_y - 0.03), 0, 0.012)                      # the underside of the chin
mous = np.where((np.abs(x) < 0.030) & (y > mouth_y + 0.0045) & (y < 0.766) & (z > 0.12), 1, 0)  # moustache above the lips
bw = np.clip(np.maximum(low * ear * under, mous * 0.9) * nose, 0, 1) * (~lips.astype(bool)) * front
bw *= 0.95 * (0.85 + 0.2 * rng.random(n))                                 # stubble: uneven
beard = np.array([0.20, 0.14, 0.10]); grey = np.array([0.60, 0.58, 0.56])
gmix = np.clip(sm(np.abs(x), 0.0, 0.015) * 0.0 + sm(chin_y + 0.035 - y, 0, 0.03) * 0.55 + sm(np.abs(x) - 0.045, 0, 0.03) * 0.25 + (rng.random(n) - 0.5) * 0.25, 0, 0.8)  # grey on the chin and by the ears
bcol = beard * (1 - gmix[:, None]) + grey * gmix[:, None]
col = col * (1 - bw[:, None]) + bcol * bw[:, None]
# a faint shadow where beard meets skin so it reads as short, not painted on
lipc = np.array([0.69, 0.42, 0.38]); col[lips.astype(bool) & front] = lipc
# ---------- hair: short, brown, grey above the ears ----------
hair_dark = np.array([0.24, 0.17, 0.12]); hair_grey = np.array([0.66, 0.65, 0.64])
temple = sm(np.abs(x) - 0.045, 0, 0.04) * sm(0.86 - y, 0, 0.05)      # sides above the ears
top = sm(y - 0.90, 0, 0.03)
g = np.clip(0.18 + 0.6 * temple + 0.25 * top * rng.random(n) + 0.15 * (rng.random(n) - 0.5), 0, 0.85)
hc = hair_dark * (1 - g[:, None]) + hair_grey * g[:, None]
col[HAIR] = hc[HAIR]
# thin eyebrows keep their dark brown with a little grey
brow = is_head & ~EYE & (np.abs(y - (eye_y + 0.022)) < 0.007) & (np.abs(x) > 0.014) & (np.abs(x) < 0.05) & (z > 0.12)
col[brow] = np.array([0.30, 0.23, 0.18])
out = b[:tri_end] + si.tobytes() + b[tri_end + n * 4: tri_end + n * 8] + np.round(np.clip(col, 0, 1) * 255).astype('u1').tobytes()
assert len(out) == len(b)
open(os.path.join(root, 'man', 'man.bin'), 'wb').write(out)
print('written', len(out), 'bytes; shorts', int(SHORTS.sum()), 'hair', int(HAIR.sum()), 'beard weight>0.3', int((bw > 0.3).sum()))
