"""Patrons de l'Arbalétrier tracés sur la gouache de 640 points.
Chaque pièce reçoit son propre dépliage dans le repère du tissu ou du métal.
Chevauchements intentionnels (l'intérieur d'une botte et l'autre côté du cuir).
"""
from volume import V, TAU, cos, sin, Forme
import numpy as np


class Patron(Forme):
    def __init__(self):
        super().__init__()
        self.pieces=[]

    def grille(self,n,m,sommet,boucle=False):
        depart=len(self.pts)
        super().grille(n,m,sommet,boucle)
        self.pieces.append((depart,n,m))


def finir(f):
    noms=list(f.os)
    poses=V(f.pts)
    def saturer(v): return max(0,min(1,v))
    def raccord(rows,t):
        k=saturer(t)*(len(rows)-1)
        i=min(len(rows)-2,int(k))
        return V(rows[i])*(1-k+i)+V(rows[i+1])*(k-i)
    botte=[(420,561,22,-9),(409,538,21,-7),(392,510,23,-8),(384,483,22,-7),(381,450,26,-4)]
    braies=[(382,449,21,-5),(380,436,27,-5),(371,407,28,-8),(356,384,13,-7)]
    col=[(249,133,18,1),(258,122,13,6),(244,112,9,4),(229,98,7,2)]
    plastron=[(210,246,26,4),(237,254,48,6),(243,229,48,5),
              (255,206,43,-5),(267,188,33,-4),(283,183,12,2)]
    capeline=[(265,113,8,-6),(265,97,19,-13),(278,79,33,-14),
              (282,59,27,-9),(282,46,15,0),(282,42,2,0)]
    epaule=[(194,131,26,2),(195,122,30,1),(200,116,26,3),(208,106,11,2)]
    tabard=[(228,291,7,0),(214,325,15,3),(192,367,32,13),(157,411,44,25)]
    ecaille=[(257,299,11,-1),(263,332,13,-3),(279,383,17,-6),(292,437,18,-6)]
    for dep,n,m in f.pieces:
        ids=range(dep,dep+(n+1)*(m+1))
        ensemble=poses[dep:dep+len(ids)]
        centre=ensemble.mean(0)
        X,Y,Z=centre
        grand=max(np.ptp(ensemble,axis=0))
        joint=noms[f.joints[dep][0]]
        # Numéro de la matière de l'étude initiale, avant le dépliage définitif.
        tu,tv=f.uv[dep]
        mat=int(tu*4)+4*int(tv*4)
        for i in ids:
            x,y,z=poses[i]
            u=(i-dep)%(n+1)/n
            v=((i-dep)//(n+1))/m
            c=V(f.teintes[i])
            # La surface d'un tube est lue une fois par demi-tour, en décalant les coutures.
            a=TAU*(u-.5)
            face=sin(a+.61)
            lum=1.
            def bande(rows,haut,t=face):
                xx,yy,r,p=raccord(rows,haut)
                return xx+t*r,yy+p*t
            if mat==3: # galon de la capuche, boutons, rivets
                tx,ty=295+u*24,86-u*15+4*v
                lum=1.13
            elif mat in (2,5):
                tx,ty=536+u*15,156+v*12
            elif mat in (1,6,12):
                tx,ty=224+u*41,216+v*26-u*16
            elif mat==7:
                tx,ty=299+u*16,147+v*13
                lum=.94
            elif mat in (13,14):
                tx,ty=282+u*13,121+v*7
                lum=.71
            else:
                tx,ty=137+u*42,367+v*20
            if mat==15:
                tx,ty=266+u*16,67+v*16-u*9
                lum=.82+.26*v
            if joint.startswith('cuisse'):
                tx,ty=bande(braies,(y-23)/20)
            elif joint.startswith('jambe'):
                if mat==1 and m>1: tx,ty=bande(botte,(y-4)/23)
                elif mat==5: tx,ty=bande([(385,486,27,-7),(382,450,29,-6)],v)
                elif mat==1:
                    tx,ty=403+12*v,537+4*u-5*v
                    lum=.89
            elif joint.startswith('pied'):
                if m==3: tx,ty=442+32*u,599+3*v
                else:
                    h=saturer((z-Z+8)/16)
                    tx=397+89*h
                    ty=598-5.21*y+7*h-2*cos(a)
                    lum=.746
                    ty=min(599,max(567,ty))
            elif joint.startswith('pan'):
                pan=int(joint[3:])
                if mat in (4,11):
                    tx,ty=bande(ecaille if pan%2==0 else tabard,v,2*u-1)
                    lum=1.025-.12*sin(u*14+v)
                elif mat==0: tx,ty=164+u*12,415+u*7+v*6
                elif n==4: tx,ty=230-36*v+6*u,304+110*v
            elif joint=='torse':
                if mat==12: tx,ty=bande(plastron,(y-48)/35)
                elif mat==0: tx,ty=bande(col,v)
                elif mat==1 and n==16:
                    tx,ty=239+45*sin(a),273+sin(a)*7-v*14
                elif mat==4:
                    tx,ty=269+32*x/15,75-23*(y-66)/15
                    lum=.86
                elif mat==1 and n==6:
                    tx,ty=199+95*v,239-46*v+5*(u-.5)
            elif joint=='tete':
                if mat==4:
                    tx,ty=bande(capeline,(y-79)/21,cos(TAU*u-.35))
                    lum=1.12
                elif mat==14 and Z<0:
                    tx,ty=254-27*v+u*6,44+26*v+u*6
                elif mat in (7,13,14):
                    if n==16:
                        tx=310+2.6*x-.31*(y-89)
                        ty=96-3.39*(y-89)
                        tx=min(321,max(294,tx))
                        ty=min(128,max(88,ty))
                    elif mat==14:
                        tx,ty=290+22*u,115+12*v
                    elif mat==13 or c[0]<99: tx,ty=294+4*u,122+3*v
                    else:
                        tx,ty=304+9*u,96+9*v
                        lum=.87 if c[0]<191 else 1.03
            elif joint=='affut':
                if mat==5:
                    tx,ty=bande(epaule,v)
                    lum=1.13
                elif mat==0:
                    tx,ty=bande([(195,145,11,0),(198,160,17,-1),(198,185,17,-4),(199,193,7,-3)],v)
                elif mat==12:
                    tx,ty=223+60*v,168-9*v+sin(u*TAU+.05)*(20-6*v)
                elif mat==7:
                    tx,ty=291+u*26,149+v*17
                elif mat==1 and n==5:
                    tx,ty=396+99*v,161+12*v+u*2
                    lum=.7
                elif mat==6:
                    tx,ty=332+181*saturer((z-10)/35),141+26*saturer((z-10)/35)+7*cos(TAU*u)
                elif mat==2:
                    tx,ty=530+16*u,160+v*9
                    lum=1.01
            f.uv[i]=(tx/640,ty/640)
            f.teintes[i]=V([186,186,186])*lum
            # Silhouette ramassée, avant-bras dégagés et appuis largement écartés.
            if joint=='tete':
                z+=3.86+.06*(y-84)
                y-=.88
                x*=1.07
            if joint in ('torse','affut','corde','carreau','tete'):
                z+=max(0,y-55)*.134
            if joint.startswith('pan'):
                z*=1.12
                x*=1.09
                if z<0: z+=min(0,z)*.52*saturer((57-y)/21)
            if joint=='affut' and x<-7 and z<26 and y<78:
                y+=max(0,min(5.2,(75-y)*.62))*saturer((-x-7)/10)
            if joint.startswith(('jambe','pied','cuisse')):
                z+=max(0,49-y)*.105*(1 if x>0 else -1)
                x*=1.09
                if joint.startswith('pied'):
                    z+=(z-Z)*.22
                    x+=(x-X)*.075
            if joint in ('affut','corde','carreau') and z>29:
                z+=.175*(z-29)
            f.pts[i]=V((x,y,z))
    for k,(p,parent,index) in f.os.items():
        x,y,z=p
        if k.startswith(('jambe','pied','cuisse')):
            x*=1.09
            z+=max(0,49-y)*.105*(1 if x>0 else -1)
        if k in ('affut','tete','corde','carreau'):
            z+=(y-55)*.134
        f.os[k]=(V((x,y,z)),parent,index)
