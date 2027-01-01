"""Le Loup des Bois Noirs. Une masse continue du rein au garrot, avec des
mèches effilées sur la collerette, les flancs et le fouet. Pas de plan alpha.
"""
from volume import Forme, V, TAU, sin, cos, ton, pelage, peau, oeil, barbe, crin, SORTIE, unit
import numpy as np

NOIR='29272b'
BRUN='51433d'
GRIS='5f5c5b'
CLAIR='b6aa94'
BLANC='dbccb3'
CROC='f5d9ad'

def loup():
    f=Forme()
    rng=np.random.default_rng(16)
    dos=f.lier('bassin',(0,41,-6))
    cou=f.lier('cou',(0,44,17),dos)
    tete=f.lier('tete',(0,50,33),cou)
    machoire=f.lier('machoire',(0,46,42),tete)
    queue=f.lier('queue',(0,42,-31),dos)
    bout=f.lier('bout',(0,33,-50),queue)
    # Un fuseau suivant l'échine, y central et rayons inégaux.
    sections=[(-37,42,.2,.3),(-33,41,9,10),(-26,42,12,15),(-17,43,11.4,13),(-9,44,10,12),
        (1,44,12,15),(12,46,14,19),(20,47,14.3,18),(28,49,12.5,15),(36,49,10,12),(42,50,4,7)]
    def manteau(a,j):
        z,y,rx,ry=sections[j]
        return V((rx*sin(a),y+ry*cos(a),z))
    def poids(j):
        return (dos,cou,max(0,min(1,(j-6)/3)))
    def vertex(i,j):
        a=i*TAU/20
        v=j/(len(sections)-1)
        return f.sommet(manteau(a,j),(i/20,1-v),ton(GRIS,1.05-.51*cos(a)),pelage,poids(j))
    f.grille(20,len(sections)-1,vertex,True)
    def meche(p,d,w,c,o,axe):
        # Trois arêtes, la racine est plus sombre que la pointe.
        a=unit(V(axe)); b=unit(np.cross(d,a))
        t=f.sommet(p-a*w,(0,0),ton(c,.78),pelage,o)
        f.sommet(p+b*.77*w,(.5,0),ton(c,1.22),pelage,o)
        f.sommet(p+a*w,(1,0),ton(c,.86),pelage,o)
        f.sommet(p+V(d),(.55,1),ton(c,1.04),pelage,o)
        f.faces.extend([(t,t+1,t+3),(t+1,t+2,t+3),(t+2,t,t+3)])
    for j in range(2,len(sections)-1):
        for a in rng.uniform(-3.14,3.14,93 if j>=6 else 49):
            n=V((sin(a),cos(a),0))
            p=manteau(a,j)-n*.9
            e=1 if j<6 else 1.32
            d=(n*rng.uniform(2.1,4.2)+V((0,-2.7*abs(sin(a)),-rng.uniform(4,9))))*e
            c=ton(GRIS,(1.15-.49*cos(a))*rng.uniform(.65,1.3))
            meche(p,d,rng.uniform(.93,2.21),c,poids(j),(cos(a),-sin(a),0))
    for i,s in enumerate([-1,1,-1,1],1):
        av=i<=2
        x=s*(9.1 if av else 8.3)
        y=45 if av else 42
        z=18 if av else -23
        avance=s*(7 if av else -6)
        genou=(x,25 if av else 21,z+(-4 if av else 8)+avance*.53)
        cheville=(x*1.14,5,z+(6 if av else -6)+avance)
        a=f.lier('cuisse'+str(i),(x,y,z),dos)
        b=f.lier('jambe'+str(i),genou,a)
        c=f.lier('pied'+str(i),cheville,b)
        f.filet([(x,y+9,z),(x,y,z),(x,y-7,z+2),genou,(x,genou[1]-2,genou[2])],
                [1,6.9 if av else 8,6.8 if av else 8.5,4.5,2.2],GRIS,pelage,a,12,aplati=1.37)
        g=V(genou); h=V(cheville)
        f.filet([g+V((0,3,0)),g,.47*g+.53*h+V((0,0,1 if av else -4)),h,h-V((0,1,0))],
                [3.15,4.21,2.97,2.8,1],ton(GRIS,1.12),pelage,b,10)
        f.boule(h+V((0,-1.73,1.63)),(3.95,3.18,5.34),GRIS,pelage,c,10,5)
        for k in [-1,0,1]:
            q=h+V((k*2.26,-2.94,5.12-.69*abs(k)))
            f.boule(q,(1.47,1.98,2.76),ton(CLAIR,.84),pelage,c,7,4)
            f.trait(q+V((0,0,1)),q+V((0,-1.36,3.47)),[.68,.06],NOIR,peau,c,5)
        for k in range(12):
            w=rng.uniform(0,TAU)
            meche(g+V((3.7*sin(w),1,3.7*cos(w))),V((2*sin(w),-5,2*cos(w)-1)),1.7,GRIS,b,(cos(w),0,-sin(w)))
        # Oreille pointue, pavillon intérieur et masque à sourcils clairs.
        if av:
            oreille=f.lier('oreille'+str(i),(7*s,57,39),tete)
            f.fuseau([(53,5.6,4.5,s*7,38),(60,4.5,3.2,s*8,38),(66,2.52,1.86,s*10,39),(70,.2,.5,s*11.6,40)],NOIR,pelage,oreille,9)
            f.fuseau([(56,3.2,1.6,s*7,41.4),(60,2.74,1,s*8.2,41.3),(68,.06,.5,s*11,40.4)],'8d6a58',barbe,oreille,8)
            f.filet([(s*10,52,41),(s*6,53,47),(s*2,51.4,50)], [2,2.1,.91],CLAIR,pelage,tete,8)
            f.boule((s*5.27,50.48,47.84),(2.7,1.66,1.94),NOIR,peau,tete)
            f.boule((s*5.3,50.35,49.31),(1.48,.87,.72),'ffc03a',oeil,tete)
            f.boule((s*5.28,50.37,49.95),(.54,.74,.27),'211923',oeil,tete,7,5)
            f.boule((s*5.72,50.7,50.14),(.25,.25,.19),CROC,oeil,tete,5,3)
            f.filet([(s*2.4,51,50),(s*5.6,52,49),(s*9,54,45)],[.45,.87,1.27],BRUN,pelage,tete,6)
            f.boule((s*6.4,46.9,44.3),(4.8,5.1,5.66),CLAIR,pelage,tete)
            for j in range(58):
                v=rng.uniform(42.5,55)
                x0=rng.uniform(6.1,9.5)
                meche(V((s*x0,v,46.3-(x0-6)*.65)),(s*rng.uniform(3,6.5),-rng.uniform(3,6),-rng.uniform(4.7,9.6)),
                      rng.uniform(.9,2.2),ton(CLAIR if v<49 else GRIS,rng.uniform(.71,1.26)),tete,(.2*s,1,.4))
    f.boule((0,50.5,40),(10.4,10.7,10.96),GRIS,pelage,tete,16,10)
    # Babines, truffe et langue sont des volumes distincts.
    f.filet([(0,49,43),(0,47,49),(0,45.85,55),(0,45.31,60)],[7.5,6.85,4.87,4.06],CLAIR,pelage,tete,14,aplati=.82)
    f.boule((0,46.17,60.3),(3.83,2.84,2.89),'282126',peau,tete,13,6)
    for s in [-1,1]:
        f.boule((s*1.9,46.1,62.55),(1.03,.63,.72),'171421',cuir_noir,tete,6,4)
        f.boule((s*2.41,43.61,55),(3.45,2.41,6.6),BLANC,pelage,tete,10,5)
        f.filet([(s*5.8,42.1,46),(s*5.16,41.76,52),(s*3.68,41.64,60)],[1.16,.64,.51],NOIR,peau,tete)
        for j in range(5):
            z=50+2*j; h=3.86 if j==3 else 1.83
            f.trait((s*(4.23-.2*j),42.16,z),(s*(4.28-.21*j),42.16-h,z+.43),[.86,.04],CROC,peau,tete,6)
            f.trait((s*(3.92-.2*j),39.05,z),(s*(4.18-.2*j),41.13,z-.42),[.78,.03],CROC,peau,machoire,6)
    f.boule((0,39,51),(5.56,3.15,10.09),BLANC,pelage,machoire,13,6)
    f.boule((0,41.2,51),(5.01,2,10.26),'3b2027',peau,machoire,12,5)
    f.boule((0,42.27,53),(3.55,1.42,7.61),'bc6661',peau,machoire,10,6)
    f.boule((0,42.45,47),(5.67,4.28,5.5),'391e25',peau,tete,10,6)
    f.filet([(0,45,-27),(0,40,-39),(2,34,-48),(5,30,-56),(9,22,-64),(8,16,-68)],
             [4,7.21,7.84,6,4.4,0],GRIS,pelage,lambda t:(queue,bout,np.clip((t-.3)*2.5,0,1)),12)
    for i in range(112):
        t=rng.uniform(0,1); a=rng.uniform(0,TAU)
        d=V((sin(a),cos(a),0))
        pos=V((7*t,41-19*t,-37-27*t))
        meche(pos+d*(6-2*t),d*3+V((0,-5,-7)),1.73,ton(GRIS,rng.uniform(.67,1.34)),(queue,bout,np.clip((t-.17)*3,0,1)),(cos(a),-sin(a),0))
    return f

cuir_noir=(1,.47,.01,0,0)
if __name__=='__main__': loup().glb(SORTIE/'ermitage_t3.glb')
