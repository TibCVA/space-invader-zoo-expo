"""Seize motifs originaux. La même texture sert aux deux côtés de chaque couture.
Valeur de gris = densité du lavis, couleur locale et propriétés portées par le maillage.
"""
from volume import SORTIE, RACINE
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image

def encres():
    rng=np.random.default_rng(173)
    y,x=np.mgrid[0:128,0:128]/128
    def bruit(r,t=None):
        a=gaussian_filter(rng.normal(size=x.shape),(r,r if t is None else t),mode='wrap')
        return a/np.std(a)
    def bord(t,l):
        return np.exp(-(t/l)**2)
    def fil(t):
        return np.abs((t+.5)%1-.5)
    def plaque(n,m,r):
        v=y*m
        u=(x*n+np.floor(v)*.5)%1-.5
        d=(v%1)-.96+r*abs(u)**1.55
        u=abs(u)
        return -95*bord(d,.065)+47*bord(d+.095,.065)-63*bord(.5-u,.055)+23*bord(.41-u,.055)+35*(y*m%1-.6)-22*bord(d-.11,.12)
    def fourrure(l):
        f=np.zeros_like(y)
        for i in range(680):
            x0,y0=rng.random(2); h=rng.uniform(.03,l)
            s=(y-y0+.5)%1-.5
            a=fil(x-x0+s*rng.normal(0,.14)+s*s*1.3)
            f+=rng.normal(0,42)*bord(a,.004+rng.random()*.01)*np.maximum(0,1-abs(s)/h)
        return f
    def couture(d):
        return -68*bord(d,.022)+44*bord(d-.032,.013)
    fils=fil((x+.05*np.sin(13*y))*7)
    mat=[
        bruit(9,1.8)*16+bruit(.4)*13+8*np.sin(300*(x+y)),
        16*bruit(2)+10*bruit(.6)+couture(fil(y))*1.05,
        bruit(12,.8)*12+bruit(.65)*8+bruit(6)*14,
        bruit(2)*11+couture(fil(y*2))*.77+18*np.sin(x*95+np.sin(y*11)),
        plaque(10,6,.93)+bruit(1.4)*14,
        plaque(7,4,1.4)+bruit(2)*17,
        bruit(18,1.2)*17+bruit(25,.45)*9-22*bord(fils,.04),
        bruit(3)*7+bruit(.7)*8,
        fourrure(.095)*.9+bruit(6,1)*22+bruit(2,.5)*13,
        fourrure(.21)*.45+bruit(15,.6)*23,
        bruit(12,1.7)*17+bruit(.55)*11,
        bruit(6,1)*17+31*bord(fil((x+y)*12),.17)*bord(fil((x-y)*12),.18),
        couture(fil(4*x+2*y))+couture(fil(4*x-2*y))+bruit(1.4)*12,
        bruit(1.4)*4,
        fourrure(.08)*.67+bruit(5,.5)*23,
        plaque(14,11,.96)+bruit(.6)*18
    ]
    # Prélever le grain sur de petits échantillons de surface, selon les UV
    # propres à chaque pièce. Pas de lumière directionnelle dans le lavis.
    def empreinte(nom, points, nx, ny):
        original=np.asarray(Image.open(RACINE/('apps/client/public/img/creatures/'+nom+'.webp')).convert('RGB'),float)
        lum=original @ np.array([.3,.59,.11])
        d=lum-gaussian_filter(lum,5)
        u=abs((nx*x)%2-1)
        v=abs((ny*y)%2-1)
        p,q,r,s=np.array(points)
        pos=(1-u)[:,:,None]*((1-v)[:,:,None]*p+v[:,:,None]*s)+u[:,:,None]*((1-v)[:,:,None]*q+v[:,:,None]*r)
        f=map_coordinates(d,[pos[:,:,1],pos[:,:,0]],order=1)
        return np.clip((f-f.mean())/f.std(),-2.4,2.4)
    def grain(i,points,nx,ny,force):
        mat[i]=mat[i]*.83+force*empreinte('granit_t3',points,nx,ny)
    grain(0,[(355,391),(388,378),(403,429),(369,447)],3,1.6,51)
    grain(1,[(397,476),(423,525),(396,541),(370,496)],3,1.7,43)
    grain(4,[(267,53),(304,50),(287,80),(248,101)],5,1.8,53)
    grain(5,[(268,49),(297,49),(278,86),(248,100)],4,1,55)
    grain(6,[(339,141),(398,154),(397,164),(331,152)],3,2,37)
    grain(11,[(164,346),(219,329),(201,380),(159,373)],1.4,2,36)
    grain(12,[(222,149),(274,145),(274,172),(231,186)],3,1.4,56)
    mat[8]+=42*empreinte('ermitage_t3',[(370,241),(430,234),(401,313),(341,300)],4,2)
    mat[10]+=42*empreinte('heros_paul',[(95,239),(157,213),(147,242),(88,264)],3,3)
    a=np.block([mat[i:i+4] for i in range(0,16,4)])
    a+=rng.normal(0,7,size=a.shape)
    Image.fromarray(np.clip(173+a,32,250).astype('uint8')).save(SORTIE/'encres.webp',quality=91)

if __name__=='__main__': encres()
