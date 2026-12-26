#!/usr/bin/env python3
"""Compose le dessin de chaque demeure améliorée à partir des peintures du jeu.

    python3 outils-3d/ameliorations.py [g1 e6 …]

Chaque fonction g1…g7 (granit) et e1…e7 (ermitage) empile des pièces existantes, de
l'arrière vers l'avant : l'amélioration garde l'emprise de la demeure et change de
silhouette. `citadelle` et `chateau` prolongent de même les tours de guet. Repère : fractions du cadre, y vers le bas. Relancer ensuite reliefs.py
(profondeur) et tools/emprises.py (bord avant).
"""
import sys,os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
I=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','apps/client/public/img/')
N=1024
def lire(nom):
    for d in ('batiments','decor'):
        f=f'{I}{d}/{nom}.webp'
        if os.path.exists(f):
            a=np.asarray(Image.open(f).convert('RGBA')).astype(float)/255
            if d=='batiments':
                n=a.shape[0]; y=np.arange(n)[:,None]/n
                s=(nom!='hotel-ville-2')*np.clip((a[...,2]-1.25*np.maximum(a[...,0],a[...,1])-.035)/.04,0,1)*np.clip((y-.5)/.08,0,1)
                a[...,3]*=1-s
            return Image.fromarray((a*255).astype(np.uint8))
def teinte(im,quoi):
    a=np.asarray(im).astype(float)/255; r,g,b=a[...,0],a[...,1],a[...,2]; l=.3*r+.59*g+.11*b; mx=a[...,:3].max(-1); mn=a[...,:3].min(-1); sat=(mx-mn)/(mx+1e-3)
    y=np.linspace(0,1,a.shape[0])[:,None]
    if quoi=='ardoise': x=np.linspace(0,1,a.shape[1])[None,:]; m=np.clip((sat-.34)/.12,0,1)*(r>b)*np.clip((.835-y)/.02,0,1)*np.clip((x-.265)/.01+(.74-y)*30,0,1)*np.clip((.845-y-.08*(x<.5)*(.5-x)/.2)/.01,0,1); c=np.stack([l*.80,l*.83,l*.90],-1)
    elif quoi=='or': m=np.ones_like(l); c=np.stack([np.clip(l*2.1,0,1),np.clip(l*1.55,0,1),l*.55],-1)
    elif quoi=='orhaut': m=np.clip((.30-y)/.05,0,1)*(1-np.clip((r-1.7*g)/.1,0,1)); c=np.stack([np.clip(l*2.2,0,1),np.clip(l*1.6,0,1),l*.5],-1)
    elif quoi=='brume': m=np.ones_like(l)*.55; c=np.stack([l*.75+.08,l*.95+.12,l*1.1+.16],-1)
    elif quoi=='vert': m=np.clip((sat-.45)/.15,0,1)*(r>g*1.15); c=np.stack([l*.95,l*1.02,l*.42],-1)
    elif quoi=='fleur': m=np.ones_like(l)*np.clip((sat-.3)/.15,0,1); c=np.clip(np.stack([l*1.75+.04,l*1.7+.05,l*1.15+.04],-1),0,1)
    elif quoi=='clair': m=np.ones_like(l); c=np.clip(np.stack([l*1.5+.05,l*1.45+.05,l*1.3+.03],-1),0,1)
    a[...,:3]=a[...,:3]*(1-m[...,None])+c*m[...,None]
    return Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8))
def piece(nom,coupe=None,flip=False,t=None):
    im=lire(nom)
    if coupe: w,h=im.size; im=im.crop((int(coupe[0]*w),int(coupe[1]*h),int(coupe[2]*w),int(coupe[3]*h)))
    if t: im=teinte(im,t)
    if flip: im=im.transpose(Image.FLIP_LEFT_RIGHT)
    return im.crop(im.getchannel('A').point(lambda v:255 if v>90 else 0).getbbox())
def base(nom,t=None,dy=0,e=1.0):
    im=lire(nom); im=teinte(im,t) if t else im
    n=int(N*e); im=im.resize((n,n),Image.LANCZOS); O=Image.new('RGBA',(N,N)); O.alpha_composite(im,((N-n)//2,N-n+int(dy*N))) if N-n+int(dy*N)>=0 else None; return O
def coller(O,C):
    """Pose un calque et l'ombre qu'il porte sur ce qui est derrière lui."""
    al=C.getchannel('A'); o=Image.new('L',(N,N)); o.paste(al,(-int(.012*N),int(.004*N)))
    f=np.asarray(o.filter(ImageFilter.GaussianBlur(N*.016))).astype(float)/255*.55+np.asarray(al.filter(ImageFilter.GaussianBlur(N*.004))).astype(float)/255*.35
    a=np.asarray(O).astype(float); a[...,:3]*=(1-np.clip(f,0,.8))[...,None]*np.array([1,1,1])+np.clip(f,0,.8)[...,None]*np.array([.10,.12,.18])
    O.paste(Image.fromarray(np.clip(a,0,255).astype(np.uint8)),(0,0)); O.alpha_composite(C)
def poser(O,im,cx,bas,w):
    W=int(w*N); H=int(im.size[1]*W/im.size[0]); C=Image.new('RGBA',(N,N)); C.alpha_composite(im.resize((W,H),Image.LANCZOS),(max(0,int(cx*N-W/2)),max(0,int(bas*N-H)))); coller(O,C)
def rogner(im):
    """Casse les bords droits d'une découpe : contour irrégulier, comme une roche."""
    a=np.asarray(im).astype(float); h,w=a.shape[:2]; y=np.arange(h)/h; r=np.random.RandomState(3)
    b=lambda k:np.interp(y,np.linspace(0,1,k),r.rand(k))
    g=.02+.10*b(11)+.03*b(40)+np.clip(.10-y,0,1)*1.6; d=.02+.10*b(12)+.03*b(40)+np.clip(.08-y,0,1)*1.2; x=np.arange(w)/w
    m=np.clip((x[None]-g[:,None])/.012,0,1)*np.clip((1-d[:,None]-x[None])/.012,0,1); v=np.arange(h)/h; q=.03+.12*np.interp(x,np.linspace(0,1,14),r.rand(14)); m=m*np.clip((1-q[None]-v[:,None])/.012,0,1); a[...,3]*=m; return Image.fromarray(a.astype(np.uint8))
def lueur(O,cx,cy,r,c,f=.8):
    y,x=np.mgrid[0:N,0:N]/N; g=np.clip(1-np.hypot((x-cx)/r,(y-cy)/(r*.6)),0,1)**1.5*f; a=np.asarray(O).astype(float)/255
    a[...,:3]=1-(1-a[...,:3])*(1-g[...,None]*np.array(c)); return Image.fromarray((a*255).astype(np.uint8))
def banniere(O,x,y,h,c,or_=True):
    """Bannière en deux pans, ombrée comme une étoffe."""
    K=4; H=int(h*N); w=int(H*.36); T=Image.new('RGBA',((w+24)*K//4*1,int(H*1.6))); W2,H2=T.size; yy,xx=np.mgrid[0:H2,0:W2].astype(float); o=int(H*.2)
    u=(xx-10)/w; v=(yy-o-3*np.sin(u*5))/H; pli=.62+.38*np.cos(u*9+v*1.6)**2; bas=.80+.16*(1-abs(u-.5)*2)
    m=((u>=0)&(u<=1)&(v>=0)&(v<=bas)); a=np.zeros((H2,W2,4)); col=np.array(c)/255*1.15
    a[...,:3]=col*pli[...,None]; g=np.array((.80,.60,.26))*pli[...,None]
    bord=m&((u<.08)|(u>.92)|(v<.04)|(v>bas-.05)); a[bord,:3]=g[bord]
    if or_: r=np.hypot((u-.5)*w,(v-.42)*H)/w; e=m&(r<.24)&(r>.13); a[e,:3]=g[e]; e=m&(r<.07); a[e,:3]=g[e]
    a[...,3]=m
    p=(abs(xx-8)<2.6)&(yy>6); a[p]=(.30,.20,.12,1); p=np.hypot(xx-8,yy-8)<6; a[p]=(.9,.7,.32,1)
    O.alpha_composite(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)),(int(x*N)-8,max(0,int(y*N)-o)))
R=(150,34,28); B=(36,84,96); V=(46,96,60)
def g1():
    O=Image.new('RGBA',(N,N)); poser(O,piece('hotel-ville-3',(.255,.34,.431,.62)),.60,.70,.20); poser(O,piece('hotel-ville-1'),.40,.86,.50); b=base('granit-demeure-1','ardoise',e=.98); coller(O,b); banniere(O,.335,.71,.11,R); banniere(O,.655,.72,.11,R); return O
def g2():
    O=Image.new('RGBA',(N,N)); poser(O,piece('capitaine',(.30,.28,.68,.95)),.42,.86,.30); coller(O,base('granit-demeure-2')); banniere(O,.385,.50,.12,R); banniere(O,.745,.80,.11,R); return O
def g3():
    O=Image.new('RGBA',(N,N)); poser(O,piece('ferme-0'),.60,.80,.56); poser(O,piece('tour-0'),.30,.80,.17); coller(O,base('granit-demeure-3')); banniere(O,.30,.80,.10,R); banniere(O,.73,.72,.12,R); return O
def g4():
    O=Image.new('RGBA',(N,N)); poser(O,piece('tour-3',t='orhaut'),.70,.80,.22); poser(O,piece('hotel-ville-3',(.26,.30,.46,.62),t='or'),.38,.56,.20); coller(O,base('granit-demeure-4')); banniere(O,.245,.70,.15,(190,132,44),False); banniere(O,.555,.60,.11,(190,132,44),False); banniere(O,.76,.72,.13,(190,132,44),False); return O
def g5():
    O=Image.new('RGBA',(N,N)); poser(O,piece('aiguille-1'),.76,.74,.24); poser(O,piece('tour-0'),.24,.74,.17); poser(O,piece('rocher-2'),.52,.60,.34); coller(O,base('granit-demeure-5')); poser(O,piece('rocher-1'),.83,.85,.15); poser(O,piece('rocher-4'),.165,.85,.13); banniere(O,.60,.56,.12,R); banniere(O,.18,.66,.11,R); return O
def g6():
    O=Image.new('RGBA',(N,N)); poser(O,piece('chapelle-2'),.68,.78,.42); coller(O,base('granit-demeure-6')); 
    for x,y in ((.13,.72),(.235,.66),(.46,.60),(.83,.74)): banniere(O,x,y,.13,R)
    return O
def g7():
    O=Image.new('RGBA',(N,N)); poser(O,piece('aiguille-3'),.765,.80,.19); poser(O,piece('tour-3'),.26,.80,.17); coller(O,base('granit-demeure-7','orhaut')); banniere(O,.40,.50,.15,R); banniere(O,.585,.50,.15,R); return O
def e1():
    O=Image.new('RGBA',(N,N)); poser(O,piece('chapelle-0'),.62,.80,.34); coller(O,base('ermitage-demeure-1',e=1)); poser(O,piece('muret-2'),.30,.93,.20); poser(O,piece('croix-0'),.215,.915,.125); poser(O,piece('croix-3'),.735,.872,.11); poser(O,piece('croix-1'),.46,.965,.07); return O
def e2():
    O=Image.new('RGBA',(N,N)); poser(O,piece('hetre-0',t='vert'),.655,.88,.56); poser(O,piece('hetre-2',t='vert'),.31,.895,.42); coller(O,base('ermitage-demeure-2')); 
    for x,y in ((.39,.60),(.54,.70),(.22,.52),(.65,.64),(.42,.75)): O=lueur(O,x,y,.05,(.35,1,.9),1)
    return O
def e3():
    O=Image.new('RGBA',(N,N)); 
    for x,b,w in ((.22,.78,.20),(.80,.80,.22),(.50,.64,.20)): poser(O,piece('sapin-4',t='brume'),x,b,w)
    poser(O,piece('aiguille-0',t='brume'),.35,.72,.07); poser(O,piece('aiguille-3',t='brume'),.66,.72,.12); coller(O,base('ermitage-demeure-3')); poser(O,piece('borne-1'),.17,.93,.09); poser(O,piece('borne-2'),.88,.92,.09); O=lueur(O,.52,.78,.24,(.5,.8,.9),.6); return O
def e4():
    O=Image.new('RGBA',(N,N)); t=piece('ermitage-demeure-4'); poser(O,piece('sapin-3'),.86,.86,.26); poser(O,piece('sapin-4'),.14,.84,.26); poser(O,t.transpose(Image.FLIP_LEFT_RIGHT),.70,.80,.44); poser(O,t,.36,.965,.50); banniere(O,.58,.52,.15,V); return O
def e5():
    O=Image.new('RGBA',(N,N)); poser(O,piece('aiguille-1'),.24,.72,.18); poser(O,piece('hetre-0',t='fleur'),.50,.70,.42); coller(O,base('ermitage-demeure-5')); poser(O,piece('borne-2',t='clair'),.20,.92,.09); poser(O,piece('borne-0',t='clair'),.80,.90,.09); O=lueur(O,.45,.72,.26,(.35,.95,.9),.95); return O
def e6():
    O=base('ermitage-demeure-6'); s=piece('ermitage-demeure-6',(.44,.30,.64,.68)); poser(O,rogner(s),.52,.80,.36); poser(O,piece('aiguille-4'),.33,.74,.19); poser(O,piece('aiguille-1'),.735,.75,.17); return O
def e7():
    O=Image.new('RGBA',(N,N))
    for x,b,w in ((.36,.60,.09),(.46,.52,.10),(.56,.48,.12),(.66,.54,.10),(.75,.62,.09)): poser(O,piece('aiguille-0',t='or'),x,b,w)
    coller(O,base('ermitage-demeure-7'))
    O=lueur(O,.545,.41,.07,(1,.15,.1),1); O=lueur(O,.55,.62,.22,(.2,.95,.8),.9); return O
def citadelle():
    O=Image.new('RGBA',(N,N)); poser(O,piece('capitaine',(.30,.28,.68,.95)),.53,.70,.30); poser(O,piece('tour-0'),.14,.80,.17); poser(O,piece('tour-0'),.87,.88,.17); coller(O,base('tours')); banniere(O,.50,.36,.12,R); return O
def chateau():
    O=Image.new('RGBA',(N,N)); poser(O,piece('granit-capitole',(.0,.0,1,.72)),.53,.74,.74); poser(O,piece('tour-3'),.13,.82,.18); poser(O,piece('tour-3'),.88,.90,.18); coller(O,base('tours')); banniere(O,.215,.62,.12,R); banniere(O,.74,.66,.12,R); return O
M=dict(citadelle=citadelle,chateau=chateau,g1=g1,g2=g2,g3=g3,g4=g4,g5=g5,g6=g6,g7=g7,e1=e1,e2=e2,e3=e3,e4=e4,e5=e5,e6=e6,e7=e7)
if __name__=='__main__':
    for k in (sys.argv[1:] or M):
        nom=k if len(k)>2 else ('granit' if k[0]=='g' else 'ermitage')+'-amelioration-'+k[1]
        M[k]().resize((512,512),Image.LANCZOS).save(f'{I}batiments/{nom}.webp',quality=90,method=6); print(nom)
