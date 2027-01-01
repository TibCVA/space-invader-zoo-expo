"""Paul, cavalier à l'épée. Axes et unités communs aux Farges."""
from volume import Forme, V, TAU, cos, sin, ton, acier, orfin, laine, cuir, peau, crin, barbe, oeil, soie, losange, cotte, SORTIE
from farges import visage, main, OR, ENCRE, SOMBRE, CUIR, FER
import numpy as np
BAI='524443'
CRIN='362b2b'
BLEU='56606a'
ROUGE='c13431'
CHAIR='d78d5c'
OR='cb9456'

def cavalier():
    f=Forme()
    bassin=f.lier('bassin',(0,41,-1))
    encolure=f.lier('cou',(0,46,18),bassin)
    tete=f.lier('tete',(0,62,34),encolure)
    queue=f.lier('queue',(0,48,-27),bassin)
    selle=f.lier('selle',(0,54,-4),bassin)
    buste=f.lier('buste',(0,65,-3),selle)
    visagePaul=f.lier('visage',(0,87,-3),buste)
    epee=f.lier('epee',(8,80,-1),buste)
    manteau=f.lier('manteau',(0,82,-8),buste)
    pan=f.lier('bas',(0,73,-28),manteau)
    # Du croupion au poitrail. Le flanc s'élargit à la cage thoracique.
    f.filet([(0,44,-34),(0,43,-31),(0,42,-24),(0,42,-15),(0,41,-3),(0,42,9),(0,43,19),(0,44,26),(0,45,30)],
        [.3,7.8,11.5,10.6,12.1,12.7,11,8.6,.4],BAI,crin,bassin,18,aplati=1.25)
    f.filet([(0,40,11),(0,48,19),(0,55,22),(0,62,26),(0,66,32),(0,65,37)],
             [9.3,10.57,9,7.53,5.8,4],BAI,crin,encolure,15,aplati=1.43)
    f.filet([(0,65,30),(0,64,35),(0,61,40),(0,57,44),(0,53,48),(0,50,51),(0,49,53)],
             [2.86,6.72,6.17,4.2,4.13,4.19,.47],'685449',crin,tete,14,aplati=1.28)
    f.boule((0,50,50.5),(4.45,4.38,5.3),'67524c',peau,tete,12,7)
    # Liste, frontal, mors et muserolle.
    f.filet([(0,67,40),(0,64.4,44),(0,58,49),(0,54,51)],[1.5,1.23,.64,.22],'bda384',crin,tete,6)
    for i,s in enumerate([-1,1,-1,1],1):
        av=i<=2
        x=7.1*s
        z=17 if av else -21
        g=V((x,22 if av else 23,z+(2 if av else 4)+4*s))
        h=V((x*1.19,5,z+(4 if av else -7)+8*s))
        a=f.lier('cuisse'+str(i),(x,43,z),bassin)
        b=f.lier('jambe'+str(i),g,a)
        pied=f.lier('pied'+str(i),h,b)
        f.filet([(x,51,z),(x,43,z),(x,36,z-1),(x,30,z+(1 if av else 4)),g,g-[0,1.3,0]],
                [2,5.61,5.73,4.33,3.06,1.67],BAI,crin,a,11,aplati=1.55)
        f.filet([g+[0,2,0],g,g*.68+h*.32+V((0,0,-.85 if av else -4)),g*.2+h*.8,h,h-[0,1,0]],
                [1.3,3.29,2.7,2.1,2.98,2.3],BAI,crin,b,9)
        f.fuseau([(0,3.76,4.76,h[0],h[2]+1.5,.55),(.81,4,4.9,h[0],h[2]+1.5,1.1),
                  (4.85,3.04,3.61,h[0],h[2],1.06),(6.14,2.6,2.74,h[0],h[2],.68)],
                 '86624a',cuir,pied,11)
        f.boule(h+[0,-4.46,1.44],(3.8,.54,4.56),ENCRE,acier,pied,9,3)
        for a0 in np.linspace(0,TAU,9):
            f.filet([h+V((1.97*sin(a0),2.73,2*cos(a0))),h+V((3*sin(a0),.5,3.16*cos(a0))),h+V((3.8*sin(a0),-2,3.86*cos(a0)-1))],
                    [1.4,1.22,.04],ton('867365',.91+.24*cos(7*a0)),crin,b,5)
        if not av:continue
        f.filet([(s*3.7,66,34),(s*4.35,70,34),(s*5.2,75,36)],[2.58,1.91,.07],BAI,crin,tete,8)
        f.filet([(s*3.7,68,36),(s*4.25,70.7,36),(s*5.1,74.3,36.4)],[1.41,1.09,.08],ENCRE,peau,tete,6)
        f.boule((s*5.39,61.79,41),(1.01,1.12,1.65),ENCRE,peau,tete,8,5)
        f.boule((s*5.85,61.85,41.64),(.71,.76,1.06),'25181a',oeil,tete,7,5)
        f.boule((s*6.4,62.21,41.94),(.21,.23,.21),'f1d8ae',oeil,tete,5,3)
        f.boule((s*3.45,51.13,53.32),(.81,1.22,1.35),ENCRE,peau,tete,7,4)
        f.filet([(s*4.3,66.32,35),(s*6.83,61,37),(s*6.38,58,40),(s*4.9,50,47)],.86,CUIR,cuir,tete,7)
        f.filet([(s*4.79,50,47),(s*4.83,52.63,49),(s*3,55,51.32),(0,55.5,51.46)],.75,OR,cuir,tete)
        f.filet([(s*5.56,66.4,36),(s*5.54,65.2,40),(s*4,64.16,43.33),(0,64,44.4)],.61,OR,orfin,tete)
        for y,z,x in [(50,47,4.9),(64.3,36.3,6),(65,39,5.8)]:
            f.boule((s*x,y,z),(.88,1.28,1.29),OR,orfin,tete,7,4)
        f.filet([(s*5.2,50+1.82*sin(q),47+1.83*cos(q)) for q in np.linspace(0,TAU,11)],.39,OR,orfin,tete,5)
        # Les extrémités des rênes suivent le mors et le poing.
        for dy in (0,-1.8):
            f.filet([(s*4.83,50,47),(s*8.46,48+dy,38),(s*12.06,48.5+dy,28),(s*11,53.2,15),(-6.7,64,9)],
                    .43,'a76438',cuir,lambda t:(tete,buste,t),5)
        f.filet([(s*10.3,52,1),(s*12.67,47,10),(s*11.8,43.5,19),(s*8.5,41,25),(0,40,29.62)],1.36,CUIR,cuir,bassin,7)
        f.boule((s*11.82,43.5,19),(1.56,2.27,2.31),OR,orfin,bassin)
        f.boule((s*12.72,43.5,19),(1.03,1.58,1.66),CUIR,cuir,bassin)
        # Tapis de selle, brodé et teint par le joueur.
        def point(i,j):
            u=i/8; v=j/5
            return V((s*(6.7+7.36*sin(v*1.74)+.48*sin(20*u)),57.5-v*(24+3*sin(u*3.14)),12-32*u-v*3))
        f.grille(8,5,lambda i,j:f.sommet(point(i,j),(i/8,j/5),ton(ROUGE,.9+.09*sin(i*2.9)),soie,selle))
        for lst in [[point(i,5) for i in range(9)],[point(0,j) for j in range(6)],[point(8,j) for j in range(6)]]:
            f.filet(lst,.66,OR,orfin,selle,5)
        # Bottes et étriers.
        f.filet([(s*5,58,-5),(s*10,53,0),(s*14.7,47,4),(s*15,42,3)],[4.7,4.75,3.9,3.6],SOMBRE,cuir,selle,10)
        f.filet([(s*15.6,46,4),(s*15.65,42,3),(s*15.4,34,-1),(s*15.4,32,-.85)],[4.38,3.6,2.9,2.41],CUIR,cuir,selle,9)
        f.boule((s*15.4,32.35,1.95),(3.03,2.58,5.61),SOMBRE,cuir,selle,10,5)
        f.filet([(s*10,55,-6),(s*18,47,-2),(s*18.6,32.84,4),(s*17.96,29.43,4),(s*13,29.43,4)],.57,OR,orfin,selle)
    # Crinière et queue par mèches.
    for k in range(26):
        s=1 if k%2 else -1
        z=13+k*.93; y=57+min(k*.62,12)
        f.filet([(0,y-2,z),(s*1.5,y+2,z-1),(s*4.8,y+.3,z-5),(s*7,y-4,z-9+cos(k)*2)],
                [1.04,1.91,1.61,.04],ton(CRIN,1+.45*sin(4*k)),crin,encolure,5)
    for i in range(12):
        x=4.87*sin(4*i)
        f.filet([(0,46,-29),(x*.46,45,-36),(x,37,-43),(x-2,23,-46),(x+1,18+5*cos(i),-52+3*sin(i))],
                [2.14,3.43,2.67,2.1,0],ton(CRIN,1+.36*sin(i*2)),crin,queue,6)
    f.boule((0,56,-5),(9.6,3.72,13.9),CUIR,cuir,selle,12,5)
    f.fuseau([(54,11,9,0,-4),(62,8.26,7.23,0,-4),(66,8,6.53,0,-4),(76,10.6,7.9,0,-3),(82,10,6.85,0,-3),(85,4.89,4.8,0,-3)],BLEU,losange,buste,15)
    f.fuseau([(63,8.92,7.62,0,-4),(66,8.69,7.59,0,-4)],CUIR,cuir,buste)
    f.boule((0,64,3.44),(2,.96,.63),OR,orfin,buste)
    f.boule((0,85,-2),(4.13,4.3,4.3),CHAIR,peau,buste)
    visage(f,visagePaul,(0,91,-2),.88,True)
    for s in (-1,1):
        o=epee if s>0 else buste
        q=V((8,80,13) if s>0 else (-13.74,68,-4))
        h=V((7,81,27) if s>0 else (-6.7,64,9))
        f.filet([(s*9,79,-2),q*.64+V((s*9,79,-2))*.36,q,h*.25+q*.75],[4.55,4.91,3.84,3.7],FER,cotte,o,12)
        f.boule(q,(4.1,4.12,4.16),BLEU,cotte,o,9,5)
        f.trait(q*.82+h*.18,h,[3.36,1.92],CUIR,cuir,o,10)
        for v in [.21,.8]:
            f.trait(q*(1-v)+h*v,q*(.94-v)+h*(v+.06),3.75-1.61*v,OR,orfin,o,8)
        main(f,o,h,s)
    f.trait((7,81,19),(7,81,31),1.05,SOMBRE,cuir,epee,8)
    f.boule((7,81,19),(1.6,1.6,1.61),OR,orfin,epee)
    f.filet([(7,76,31),(7,78,30),(7,84,30),(7,86,31)],.64,OR,orfin,epee)
    f.filet([(7,81,30),(7,81,33),(7,81,56),(7,81,62)],[1.31,1.65,.87,.04],'e0d4c0',acier,epee,4,aplati=.37,axe=(0,1,0))
    # Cape en éventail. Chaque pli se prolonge au verso.
    def drape(i,j):
        u=i/18; v=j/10
        return V(((u-.5)*(23+22*v),82-v*(23-7*abs(2*u-1))+v*3.73*sin(25*u+4*v),
                  -5-v*(41+5*cos(13*u))-(1-v)*5*sin(u*3.14)))
    def poids(t):
        return (manteau,pan,np.clip(2*t-.65,0,1))
    f.grille(18,10,lambda i,j:f.sommet(drape(i,j),(i/18,j/10),ton(ROUGE,.9+.2*cos(i*1.39+j*.4)),soie,poids(j/10)))
    f.filet([drape(i,10) for i in range(19)],.48,OR,orfin,pan,5)
    for i in [0,18]: f.filet([drape(i,j) for j in range(11)],.43,OR,orfin,poids,5)
    f.fuseau([(79,10.56,8.11,0,-3),(81,12.14,8.64,0,-3),(84,8.06,6.74,0,-3),(86,6.15,5.34,0,-3)],ROUGE,soie,buste,15,.04)
    f.boule((-7.4,80.4,3.62),(1.86,1.87,1.3),OR,orfin,buste)
    return f

if __name__=='__main__':cavalier().glb(SORTIE/'heros_paul.glb')
