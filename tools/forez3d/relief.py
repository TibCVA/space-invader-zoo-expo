"""Contre-épreuve A. Épaissir le contour par la distance au bord.
Essai hors du jeu. La face récupère ses UV, le dos les tons locaux moyens.
"""
import sys
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter
from PIL import Image
from volume import Forme, RACINE, Path, laine

def relief(chemin):
    image=np.array(Image.open(RACINE/'apps/client/public/img/creatures/granit_t3.webp').convert('RGBA'))
    alpha=image[:,:,3]>96
    d=gaussian_filter(distance_transform_edt(alpha),2)
    # Une enveloppe continue recto et verso, 2 faces d'une même grille.
    F=Forme()
    pas=4
    sommets={}
    couleurs=gaussian_filter(image[:,:,:3].astype(float),(14,14,0))
    for y,x in np.argwhere(alpha[::pas,::pas])*pas:
        r=2+64*(1-np.exp(-d[y,x]/41))**.68
        for signe in [1,-1]:
            pt=[(x-268)/5.75,(609-y)/5.75,signe*r/5.75]
            i=F.sommet(pt,(0,0),'ffffff' if signe==1 else couleurs[y,x],laine,'racine')
            F.uv[i]=[x/640,y/640] if signe==1 else [0,0]
            sommets[x,y,signe]=i
    aretes=set()
    for (x,y,s),a in sommets.items():
        if s!=1:continue
        carre=[(x,y,1),(x,y+pas,1),(x+pas,y+pas,1),(x+pas,y,1)]
        ids=[sommets[k] for k in carre if k in sommets]
        if len(ids)<3:continue
        for k in range(2,len(ids)):
            a,b,c=ids[0],ids[k-1],ids[k]
            F.faces.extend([(a,b,c),(c+1,b+1,a+1)])
            for e,g in ((a,b),(b,c),(c,a)):
                if (g,e) in aretes: aretes.remove((g,e))
                else: aretes.add((e,g))
    for a,b in sorted(aretes):
        F.faces.extend([(a,a+1,b),(b,a+1,b+1)])
    F.glb(chemin)

if __name__=='__main__':relief(Path(sys.argv[1]))
