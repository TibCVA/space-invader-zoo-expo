"""Relief des peintures : profondeur estimée localement (Depth Anything V2 Small, Apache-2.0).

    python reliefs.py apps/client/public/img decor carte batiments

Pour chaque dessin détouré, écrit `relief/<nom>.webp` à côté : rouge = profondeur
normalisée dans la silhouette (1 = vers le spectateur), vert = épaisseur (distance
adoucie au contour). Les reliefs déjà là sont gardés, sauf avec `--tout`. Aucune image ne quitte la machine.
Les créatures ont leur propre chaîne, à quatre canaux : tools/figures.py.
"""
import sys, os, glob, time
import numpy as np, torch
from PIL import Image
from scipy import ndimage as nd
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

NOM = 'depth-anything/Depth-Anything-V2-Small-hf'
torch.set_num_threads(4)
proc = AutoImageProcessor.from_pretrained(NOM)
mod = AutoModelForDepthEstimation.from_pretrained(NOM).eval()
racine, *dossiers = [x for x in sys.argv[1:] if x != '--tout']
T = 256

for d in dossiers:
    os.makedirs(f'{racine}/{d}/relief', exist_ok=True)
    for f in sorted(glob.glob(f'{racine}/{d}/*.webp')):
        t0 = time.time()
        r = f'{racine}/{d}/relief/{os.path.basename(f)}'
        if os.path.exists(r) and '--tout' not in sys.argv:
            continue  # déjà estimé
        im = Image.open(f).convert('RGBA')
        w, h = im.size
        a = np.asarray(im)[..., 3].astype(np.float32) / 255
        if a.min() > 0.9:
            continue  # pas un dessin détouré
        fond = Image.new('RGBA', im.size, (150, 156, 150, 255))
        fond.alpha_composite(im)
        with torch.no_grad():
            x = proc(images=fond.convert('RGB'), return_tensors='pt')
            p = mod(**x).predicted_depth[0].numpy()
        k = T / max(w, h)
        tw, th = max(8, round(w * k)), max(8, round(h * k))
        p = np.asarray(Image.fromarray(p).resize((tw, th), Image.BICUBIC))
        m = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((tw, th), Image.LANCZOS)) > 110
        if m.sum() < 60:
            continue
        # la pente du sol (le bas est plus près) ne nous apprend rien : on l'ôte en partie
        yy, xx = np.mgrid[0:th, 0:tw]
        A = np.c_[yy[m], np.ones(m.sum())]
        c, *_ = np.linalg.lstsq(A, p[m], rcond=None)
        p = p - 0.6 * c[0] * yy
        lo, hi = np.percentile(p[m], [3, 97])
        q = np.clip((p - lo) / (hi - lo + 1e-6), 0, 1)
        # au bord, la profondeur se prolonge vers l'extérieur sans marche
        dedans = nd.binary_erosion(m, iterations=2) if nd.binary_erosion(m, iterations=2).sum() > 40 else m
        idx = nd.distance_transform_edt(~dedans, return_distances=False, return_indices=True)
        q = nd.gaussian_filter(q[tuple(idx)], 0.8)
        e = nd.distance_transform_edt(m)
        e = nd.gaussian_filter(1 - np.exp(-e / (T * 0.035)), 1.2)
        out = np.dstack([q, e, np.zeros_like(q)])
        Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(f'{racine}/{d}/relief/{os.path.basename(f)}', quality=88, method=6)
        print(d, os.path.basename(f), f'{time.time()-t0:.1f}s', flush=True)
