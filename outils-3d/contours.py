"""Contours des pieds, sabots et serres pris dans la poussière peinte (SAM 2.1, Apache-2.0, en local).

    python outils-3d/contours.py [granit_t1 …]

Les cadres et les points posés à la main sont dans tools/figures_fiches.py. Écrit un masque de 1024 points
par tableau dans docs/reference/creatures/contours ; tools/figures.py s'en sert. Aucune image ne quitte la machine.
"""
import os, sys, time
import numpy as np, torch
from PIL import Image
from transformers import Sam2Model, Sam2Processor

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, f'{ICI}/../tools')
from figures_fiches import FIGURES

NOM = os.environ.get('SAM', 'facebook/sam2.1-hiera-large')
MEMOIRE = os.environ.get('MEMOIRE')  # dossier où garder ce que le modèle a vu : on rejoue les points en une seconde
SOURCES = f'{ICI}/../docs/reference/creatures'
FOND = (96, 140, 200)  # loin de toute couleur peinte : la silhouette se détache
torch.set_num_threads(int(os.environ.get('FILS', 4)))
mod = Sam2Model.from_pretrained(NOM, dtype=torch.float32).eval()
pro = Sam2Processor.from_pretrained(NOM)

for nom in sys.argv[1:] or FIGURES:
    fiche = FIGURES[nom]
    if not fiche['releves']:
        continue
    im = Image.open(f"{SOURCES}/renders/{fiche.get('source', nom)}.webp").convert('RGBA')
    fond = Image.new('RGBA', im.size, FOND + (255,))
    fond.alpha_composite(im)
    masque = np.zeros((1024, 1024), np.float32)
    for x0, y0, x1, y1, dedans, dehors in [(*c, a, b) for c, a, b in fiche['releves']]:
        t0, c = time.time(), max(x1 - x0, y1 - y0)
        carre = Image.new('RGB', (c, c), FOND)
        carre.paste(fond.convert('RGB').crop((x0, y0, x1, y1)))
        pts = [[(x - x0) * 1024 / c, (y - y0) * 1024 / c] for x, y in dedans + dehors]
        x = pro(images=carre.resize((1024, 1024), Image.LANCZOS), input_points=[[pts]], input_labels=[[[1] * len(dedans) + [0] * len(dehors)]], return_tensors='pt')
        f = MEMOIRE and f"{MEMOIRE}/{fiche.get('source', nom)}-{x0}-{y0}-{x1}-{y1}.pt"
        with torch.no_grad():
            vu = torch.load(f) if f and os.path.exists(f) else mod.get_image_embeddings(x['pixel_values'])
            if f:
                torch.save(vu, f)
            r = mod(image_embeddings=vu, input_points=x['input_points'], input_labels=x['input_labels'], multimask_output=False)
        m = torch.sigmoid(torch.nn.functional.interpolate(r.pred_masks[0].float(), (c, c), mode='bicubic'))[0, 0].numpy()
        masque[y0:y1, x0:x1] = np.maximum(masque[y0:y1, x0:x1], m[: y1 - y0, : x1 - x0])
        print(nom, (x0, y0, x1, y1), round(float(r.iou_scores.max()), 3), f'{time.time() - t0:.1f}s', flush=True)
    os.makedirs(f'{SOURCES}/contours', exist_ok=True)
    # seize niveaux suffisent : le bord reste doux et le fichier léger
    Image.fromarray((np.round(masque * 15) * 17).astype(np.uint8)).save(f'{SOURCES}/contours/{nom}.png', optimize=True)
