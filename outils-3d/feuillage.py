"""Peint l'atlas de feuillage (1024², alpha) : branche de sapin, ramure de hêtre, herbe, fougère, fleurs, callune, roseau, buisson.
Grille 4x4 ; sapin et hêtre occupent chacun 2x2."""
import sys, math, random
import numpy as np
from scipy.ndimage import uniform_filter
from PIL import Image, ImageDraw, ImageFilter
S = 3; T = 1024 * S
img = Image.new('RGBA', (T, T), (0, 0, 0, 0)); d = ImageDraw.Draw(img); rnd = random.Random(7)
def mel(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def trait(p, q, c, w): d.line([p, q], fill=c + (255,), width=max(1, int(w * S)))
def boite(cx, cy, n): return cx * 256 * S, cy * 256 * S, n * 256 * S
# — sapin : la branche part du bas (tronc) vers le haut (pointe)
X, Y, L = boite(0, 0, 2)
def rameau(x, y, a, lon, ep, prof):
    n = max(2, int(lon / (2.6 * S))); px, py = x, y
    for i in range(n):
        t = i / n; aa = a + math.sin(t * 2.2) * .12
        qx, qy = px + math.cos(aa) * lon / n, py + math.sin(aa) * lon / n
        trait((px, py), (qx, qy), mel((62, 44, 28), (74, 78, 40), t), ep * (1 - t * .7))
        for s in (-1, 1):
            for _ in range(2):
                b = aa + s * rnd.uniform(.55, 1.05); m = rnd.uniform(15, 25) * S * (1 - t * .55)
                cl = min(1, max(0, t * .75 + rnd.uniform(-.15, .3))); col = mel((22, 44, 26), (118, 146, 72), cl)
                trait((px, py), (px + math.cos(b) * m, py + math.sin(b) * m), col, 2.6)
        px, py = qx, qy
cx, base = X + L / 2, Y + L * .985
tige = L * .95
for i in range(10):
    t = i / 10; w = L * .5 * (1 - t) ** .7 * (.6 + .4 * min(1, t * 5))
    for s in (-1, 1): rameau(cx, base - tige * (t + rnd.uniform(0, .05)), -math.pi / 2 + s * (1.05 - .4 * t), w * rnd.uniform(.62, 1.08), 2.6, 1)
rameau(cx, base, -math.pi / 2, tige, 5, 0)
# — hêtre : grappe de feuilles, du sombre (dessous) au clair (dessus)
X, Y, L = boite(2, 0, 2); C = (X + L / 2, Y + L / 2)
for i in range(9):
    a = i / 9 * math.tau; trait(C, (C[0] + math.cos(a) * L * .36, C[1] + math.sin(a) * L * .36), (58, 42, 30), 3)
G = [(math.cos(k * 2.4) * L * .36 * math.sqrt((k + .5) / 13), math.sin(k * 2.4) * L * .36 * math.sqrt((k + .5) / 13), L * rnd.uniform(.075, .125)) for k in range(13)]
N = 820
for i in range(N):
    t = i / N; gx, gy, gr = G[rnd.randrange(13)]; r = gr * math.sqrt(rnd.random()) * 1.1; a = rnd.random() * math.tau
    x, y = C[0] + gx + math.cos(a) * r, C[1] + gy + math.sin(a) * r; l = rnd.uniform(20, 32) * S; o = math.atan2(gy, gx) + rnd.uniform(-1.3, 1.3); w = l * .32
    col = mel((34, 52, 20), (142, 168, 72), min(1, max(0, t * .85 + rnd.uniform(-.2, .2)))); ux, uy = math.cos(o), math.sin(o)
    P = [(x + ux * l * k - uy * w * m, y + uy * l * k + ux * w * m) for k, m in ((-.5, 0), (-.2, .8), (.15, .95), (.5, 0), (.15, -.95), (-.2, -.8))]
    d.polygon(P, fill=col + (255,)); trait(P[0], P[3], mel(col, (200, 214, 130), .35), .8)
# — herbe
def brins(cx, cy, n, ca, cb, h0, h1, ep, pli, tete=None):
    X, Y, L = boite(cx, cy, 1)
    for i in range(n):
        x = X + L * rnd.uniform(.3, .7); h = L * rnd.uniform(h0, h1); p = (x - X - L / 2) / L * pli + rnd.uniform(-.25, .25) * pli; e = ep * rnd.uniform(.7, 1.3) * S
        c0, c1 = mel(ca, (40, 56, 22), rnd.uniform(0, .35)), mel(cb, ca, rnd.uniform(0, .5)); pts = []
        for k in range(9):
            t = k / 8; pts.append((x + p * L * t * t, Y + L * .995 - h * t))
        for k in range(8):
            t = k / 8; q, r = pts[k], pts[k + 1]; w0, w1 = e * (1 - t), e * (1 - (k + 1) / 8)
            d.polygon([(q[0] - w0, q[1]), (q[0] + w0, q[1]), (r[0] + w1, r[1]), (r[0] - w1, r[1])], fill=mel(c0, c1, t) + (255,))
        if tete and i % tete[1] == 0:
            q = pts[-1]
            for m in range(tete[2]):
                a = rnd.random() * math.tau; rr = rnd.uniform(0, tete[3]) * S; c = mel(tete[0], (255, 255, 255), rnd.uniform(0, .3)); z = tete[4] * S
                d.ellipse([q[0] + math.cos(a) * rr - z, q[1] + math.sin(a) * rr - z, q[0] + math.cos(a) * rr + z, q[1] + math.sin(a) * rr + z], fill=c + (255,))
brins(0, 2, 34, (96, 122, 52), (184, 200, 104), .3, .95, 4.6, 1.1)
brins(1, 2, 26, (96, 122, 52), (170, 190, 96), .3, .75, 4, 1, ((246, 214, 70), 2, 6, 6, 6))
brins(2, 2, 26, (96, 122, 52), (170, 190, 96), .3, .78, 4, 1, ((250, 248, 250), 2, 6, 7, 5.5))
brins(3, 2, 46, (92, 96, 48), (178, 160, 88), .5, .98, 2.6, .5, ((96, 62, 36), 4, 14, 5, 4))
# — fougère
X, Y, L = boite(0, 3, 1)
for i in range(9):
    a = -math.pi / 2 + (i - 4) * .3; px, py = X + L / 2, Y + L * .98; lon = L * rnd.uniform(.62, .85); n = 26
    for k in range(n):
        t = k / n; aa = a + (i - 4) * .12 * t * 3; qx, qy = px + math.cos(aa) * lon / n, py + math.sin(aa) * lon / n; m = 40 * S * math.sin(math.pi * min(1, t * .92 + .08)) * .8 * (1 - t * .3)
        for s in (-1, 1):
            e = (px + math.cos(aa + s * 1.25) * m, py + math.sin(aa + s * 1.25) * m); c = mel((40, 70, 26), (130, 160, 62), t * .7 + rnd.uniform(0, .3)); d.polygon([(px - 4 * S * math.cos(aa), py - 4 * S * math.sin(aa)), (px + 4 * S * math.cos(aa), py + 4 * S * math.sin(aa)), e], fill=c + (255,))
        px, py = qx, qy
# — callune
X, Y, L = boite(1, 3, 1)
for i in range(70):
    x = X + L * rnd.uniform(.25, .75); h = L * rnd.uniform(.3, .85); p = (x - X - L / 2) * rnd.uniform(.3, .9); trait((x, Y + L * .99), (x + p, Y + L - h), (74, 58, 40), 2)
    for k in range(34):
        t = rnd.uniform(.25, 1); q = (x + p * t + rnd.uniform(-7, 7) * S, Y + L - h * t); z = rnd.uniform(2, 3.8) * S; c = mel((86, 82, 44), (178, 96, 150), t * rnd.uniform(.6, 1.1) if t > .4 else .1); c = tuple(min(255, max(0, v)) for v in c); d.ellipse([q[0] - z, q[1] - z, q[0] + z, q[1] + z], fill=c + (255,))
# — buisson
X, Y, L = boite(2, 3, 1); C = (X + L / 2, Y + L * .58)
for i in range(1100):
    t = i / 1100; a = rnd.random() * math.tau; r = L * .4 * math.sqrt(rnd.random()); x, y = C[0] + math.cos(a) * r * 1.1, C[1] + math.sin(a) * r * .95; l = rnd.uniform(8, 13) * S; o = rnd.random() * math.tau
    c = mel((30, 46, 20), (118, 142, 62), min(1, max(0, .55 * t + .45 * (1 - (y - Y) / L) + rnd.uniform(-.15, .15)))); ux, uy = math.cos(o), math.sin(o); d.polygon([(x + ux * l * .5, y + uy * l * .5), (x - uy * l * .3, y + ux * l * .3), (x - ux * l * .5, y - uy * l * .5), (x + uy * l * .3, y - ux * l * .3)], fill=c + (255,))
# — genêt en fleur
X, Y, L = boite(3, 3, 1)
for i in range(90):
    x = X + L * rnd.uniform(.4, .6); h = L * rnd.uniform(.45, .92); p = (x - X - L / 2) * rnd.uniform(1.5, 4); trait((x, Y + L * .99), (x + p, Y + L - h), (70, 92, 40), 1.6)
    for k in range(9):
        t = rnd.uniform(.45, 1); q = (x + p * t, Y + L - h * t); z = rnd.uniform(2.5, 4.4) * S; d.ellipse([q[0] - z, q[1] - z, q[0] + z, q[1] + z], fill=mel((214, 168, 30), (250, 222, 90), rnd.random()) + (255,))
im = img.resize((1024, 1024), Image.LANCZOS); a = np.array(im).astype(np.float32)
# couleur prolongée hors du trait pour éviter les franges
c = a[..., :3] * (a[..., 3:] / 255); w = a[..., 3] / 255; C0, W0 = c.copy(), w.copy()
for r in (2, 4, 8, 16):
    cf = uniform_filter(C0, (2 * r + 1, 2 * r + 1, 1)); wf = uniform_filter(W0, 2 * r + 1); m = w < .02; c[m] = cf[m] / np.maximum(wf[m], 1e-4)[:, None]; w = np.where(m & (wf > 1e-3), .02, w)
fg = a[..., 3] > 4; o = a[..., :3].copy(); o[~fg] = np.clip(c[~fg], 0, 255)
Image.fromarray(np.dstack([o, a[..., 3]]).astype(np.uint8)).save(sys.argv[1], quality=88, method=6, exact=True)
