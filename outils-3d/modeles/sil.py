"""Contrôle automatique d'une structure : meilleure ressemblance entre sa silhouette et celle du dessin."""
import sys,numpy as np,torch
from PIL import Image
def masque(prep,n=64):
    a=np.array(Image.open(prep).convert('RGB').resize((256,256))).max(2)>10
    from scipy.ndimage import binary_fill_holes,binary_closing
    a=binary_fill_holes(binary_closing(a,iterations=2)); return a
def cadre(m,n=48):
    ys,xs=np.where(m)
    if len(xs)<5: return np.zeros((n,n),bool)
    h=ys.max()-ys.min()+1; w=xs.max()-xs.min()+1; s=max(h,w); o=np.zeros((s,s),bool); oy=s-h; ox=(s-w)//2; o[oy:oy+h,ox:ox+w]=m[ys.min():ys.max()+1,xs.min():xs.max()+1]
    return np.array(Image.fromarray(o.astype(np.uint8)*255).resize((n,n),Image.BOX))>100
def note(co,prep):
    M=cadre(masque(prep)); p=co[:,1:].numpy().astype(float); p=p-(p.max(0)+p.min(0))/2; best=(0,0,0)
    q=np.concatenate([p+np.array(d) for d in ((0,0,0),(.5,.5,.5),(.5,0,.5),(0,.5,.5))])
    for el in (0,12,25,38):
        for az in range(0,360,15):
            a,e=np.radians(az),np.radians(el); x=q[:,0]*np.cos(a)-q[:,1]*np.sin(a); y=q[:,0]*np.sin(a)+q[:,1]*np.cos(a); v=q[:,2]*np.cos(e)-y*np.sin(e)*-1*-1
            r=np.zeros((140,140),bool); r[(70-v*1.0).astype(int),(70+x).astype(int)]=1
            S=cadre(r); i=(S&M).sum()/max(1,(S|M).sum())
            if i>best[0]: best=(round(float(i),3),az,el)
    return best
if __name__=='__main__':
    for n in sys.argv[1:]: co=torch.load(f'out/{n}.co.pt'); print(n,len(co),note(co,f'out/{n}.prep.png'))
