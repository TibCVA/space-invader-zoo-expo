"""Profondeur des figures nettoyées (Depth Anything V2 Small, Apache-2.0, en local).

    python tools/figures.py && python outils-3d/profondeurs.py [granit_t1 …] && python tools/figures.py

Relit apps/client/public/img/creatures et range dans docs/reference/creatures/profondeurs une petite image
grise par figure (blanc = vers le spectateur) ; tools/figures.py la glisse ensuite dans creatures/relief.
"""
import glob, os, sys, time
import numpy as np, torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

NOM = os.environ.get('PROFONDEUR', 'depth-anything/Depth-Anything-V2-Small-hf')
ICI = os.path.dirname(os.path.abspath(__file__))
IMAGES, SORTIE = f'{ICI}/../apps/client/public/img/creatures', f'{ICI}/../docs/reference/creatures/profondeurs'
T = 256
torch.set_num_threads(int(os.environ.get('FILS', 4)))
proc = AutoImageProcessor.from_pretrained(NOM)
mod = AutoModelForDepthEstimation.from_pretrained(NOM).eval()
os.makedirs(SORTIE, exist_ok=True)

for nom in sys.argv[1:] or sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{IMAGES}/*.webp')):
    t0 = time.time()
    im = Image.open(f'{IMAGES}/{nom}.webp').convert('RGBA')
    fond = Image.new('RGBA', im.size, (150, 156, 150, 255))
    fond.alpha_composite(im)
    with torch.no_grad():
        p = mod(**proc(images=fond.convert('RGB'), return_tensors='pt')).predicted_depth[0].numpy()
    p = np.asarray(Image.fromarray(p).resize((T, T), Image.BICUBIC))
    m = np.asarray(im.getchannel('A').resize((T, T), Image.LANCZOS)) > 110
    # la pente du sol (le bas est plus près) ne nous apprend rien : on l'ôte en partie
    y = np.mgrid[0:T, 0:T][0]
    c, *_ = np.linalg.lstsq(np.c_[y[m], np.ones(m.sum())], p[m], rcond=None)
    p = p - 0.6 * c[0] * y
    lo, hi = np.percentile(p[m], [3, 97])
    q = np.where(m, np.clip((p - lo) / (hi - lo + 1e-6), 0, 1), 0.5)
    Image.fromarray((q * 255).astype(np.uint8)).save(f'{SORTIE}/{nom}.webp', quality=85, method=6)
    print(nom, f'{time.time() - t0:.1f}s', flush=True)
