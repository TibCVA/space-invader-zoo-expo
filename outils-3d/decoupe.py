"""Détoure la pose trois-quarts (quart bas-gauche) des planches de créatures : fond parchemin -> alpha."""
import sys,glob,os,numpy as np,cv2
from PIL import Image
src,dst=sys.argv[1:3]
def un(p):
    n=os.path.basename(p)[:-5]; im=np.array(Image.open(p).convert('RGB')); H=im.shape[0]//2
    q=im[H-20:,:H+30][...,::-1].copy(); h,w=q.shape[:2]
    lab=cv2.cvtColor(q,cv2.COLOR_BGR2LAB).astype(np.float32)
    # fond : surface lisse ajustée (polynôme d'ordre 3) sur les pixels clairs du bord
    yy,xx=np.mgrid[0:h,0:w]/float(h); A=np.stack([xx**i*yy**j for i in range(3) for j in range(3-i)],-1)
    br=np.concatenate([lab[:60,:200].reshape(-1,3),lab[-14:].reshape(-1,3),lab[:,:10].reshape(-1,3)]); med=np.median(br,0); mono=cv2.GaussianBlur(np.abs(cv2.Laplacian(lab[...,0],cv2.CV_32F)),(0,0),4)
    sel=(lab[...,0]>med[0]-55)&(np.abs(lab[...,1]-med[1])<9)&(np.abs(lab[...,2]-med[2])<14)&(mono<7); S0=sel.copy()
    for _ in range(8):
        co=np.linalg.lstsq(A[sel][::7],lab[sel][::7],rcond=None)[0]; bg=A@co; d=lab-bg; e=np.sqrt((d[...,0]*.8)**2+(d[...,1]*2)**2+(d[...,2]*2)**2); sel=S0&(e<max(12,np.percentile(e[sel],88)))
    m=np.full((h,w),cv2.GC_PR_BGD,np.uint8); m[e>26]=cv2.GC_PR_FGD; m[e>55]=cv2.GC_FGD; m[e<7]=cv2.GC_BGD
    # morceaux voisins (planches du haut et de droite) écartés : on garde la plus grande composante
    b=(cv2.dilate((e>30).astype(np.uint8),np.ones((5,5)))); nb,lb,st,ce=cv2.connectedComponentsWithStats(b)
    sc=[st[i,4]*(1.0 if (st[i,1]>4 and st[i,0]+st[i,2]<w-2) else .25) for i in range(1,nb)]; k=1+int(np.argmax(sc)); keep=cv2.dilate((lb==k).astype(np.uint8),np.ones((9,9)))
    m[keep==0]=cv2.GC_BGD
    # l'ombre portée est claire, jaune et sans détail : L peu réduit et chroma du fond
    y0=st[k,1]+int(st[k,3]*.86); omb=(np.abs(d[...,1])<7)&(np.abs(d[...,2])<9)&(d[...,0]>-95); g=cv2.GaussianBlur(np.abs(cv2.Laplacian(lab[...,0],cv2.CV_32F)),(0,0),3)
    s=omb&(g<5)&(np.arange(h)[:,None]>y0); m[s]=cv2.GC_BGD
    B=np.zeros((1,65));F=np.zeros((1,65)); cv2.grabCut(q,m,None,B,F,6,cv2.GC_INIT_WITH_MASK)
    a=((m==1)|(m==3)).astype(np.uint8); nb,lb,st,ce=cv2.connectedComponentsWithStats(a); 
    for i in range(1,nb):
        if st[i,4]<60: a[lb==i]=0
    # ombre au sol = fond assombri (mêmes rapports de couleur), peu de détail, dans le bas de la figure
    bgr=cv2.cvtColor(np.clip(bg,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR).astype(np.float32)+1; qf=cv2.GaussianBlur(q.astype(np.float32),(0,0),1.2)+1; ra=qf/bgr; km=ra.mean(-1); 
    ys=np.where(a.any(1))[0]; yb=ys.max(); y1=yb-int((yb-ys.min())*.17); gr=cv2.GaussianBlur(np.abs(cv2.Laplacian(cv2.GaussianBlur(lab[...,0],(0,0),1),cv2.CV_32F)),(0,0),2.2)
    omb=(km>.3)&(ra.std(-1)/km<.17)&(gr<4.2)&(np.arange(h)[:,None]>y1); omb=cv2.morphologyEx(omb.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3)))
    ext=np.zeros((h+2,w+2),np.uint8); lib=((a==0)|(omb>0)).astype(np.uint8); fl=lib.copy(); cv2.floodFill(fl,ext,(0,0),2); a[(fl==2)]=0
    a=cv2.morphologyEx(a,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3)))|(a&(np.arange(h)[:,None]<y1).astype(np.uint8))
    nb,lb,st,ce=cv2.connectedComponentsWithStats(a); 
    for i in range(1,nb):
        if st[i,4]<250: a[lb==i]=0
    nb,lb,st,ce=cv2.connectedComponentsWithStats(1-a)
    for i in range(1,nb):
        if st[i,4]<420 and km[lb==i].mean()<.97: a[lb==i]=1
    al=cv2.GaussianBlur(a.astype(np.float32),(0,0),.8); al=np.clip((al-.35)/.45,0,1)
    x,y,ww,hh=cv2.boundingRect(a); o=np.dstack([q[...,::-1],(al*255).astype(np.uint8)])[max(y-6,0):y+hh+6,max(x-6,0):x+ww+6]
    Image.fromarray(o).save(f'{dst}/{n}.png')
from multiprocessing import Pool
cv2.setNumThreads(1)
Pool(4).map(un,sorted(glob.glob(src+'/*_t*.webp')))
