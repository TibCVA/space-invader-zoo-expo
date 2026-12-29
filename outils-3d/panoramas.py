"""Profondeur des grands panoramas de cité (Depth Anything V2 Small, Apache-2.0, en local).

    python panoramas.py apps/client/public/img/cites [fades]

Écrit `profondeur/<nom>.webp` : disparité normalisée sur 16 bits (rouge = poids fort,
vert = poids faible serait fragile en WebP) — ici 8 bits adoucis suffisent, le maillage
est plus grossier que l'image. Aube et crépuscule partagent la géométrie de midi.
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
racine = sys.argv[1]
os.makedirs(f'{racine}/profondeur', exist_ok=True)
for f in sorted(glob.glob(f"{racine}/{sys.argv[2] if len(sys.argv) > 2 else '*'}-midi*.webp")):
    t0 = time.time()
    im = Image.open(f).convert('RGB')
    w, h = im.size
    s = 770 / min(w, h)
    x = proc(images=im, return_tensors='pt', size={'height': round(h * s / 14) * 14, 'width': round(w * s / 14) * 14}, keep_aspect_ratio=False)
    with torch.no_grad():
        p = mod(**x).predicted_depth[0].numpy()
    lo, hi = p.min(), np.percentile(p, 99.8)
    q = np.clip((p - lo) / (hi - lo), 0, 1)
    k = 960 / max(w, h)
    q = np.asarray(Image.fromarray(q.astype(np.float32)).resize((round(w * k), round(h * k)), Image.BICUBIC))
    q = nd.median_filter(q, 3)
    q = nd.gaussian_filter(q, 0.7)
    nom = os.path.basename(f).replace('-midi', '')
    Image.fromarray((np.clip(q, 0, 1) * 255 + 0.5).astype(np.uint8)).convert('RGB').save(f'{racine}/profondeur/{nom}', quality=94, method=6)
    np.save(f"{os.environ.get('SORTIE', '/tmp')}/{nom[:-5]}.npy", q)
    print(nom, p.shape, f'{lo:.2f}..{hi:.2f}', f'{time.time()-t0:.1f}s', flush=True)
