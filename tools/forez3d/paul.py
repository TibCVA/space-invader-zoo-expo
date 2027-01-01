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

class Pigments(Forme):
    """Lavis du dessin, réemployés comme échantillons locaux de matière.

    Les coordonnées sont relevées dans la peinture 640 × 640 (haut gauche).
    Les coutures, plis, boucles et crins ont leurs propres patrons, même à
    l'arrière. Aucune coordonnée écran ou direction de caméra à l'exécution.
    """
    zone = ''
    reflet = 0

    def patron(self,p,uv,c,mat,os):
        x,y,z=p
        u,v=uv
        t=1-v
        a=cos(TAU*u)
        secteur=self.zone
        os=os if isinstance(os,str) else os[0]
        # Parties métalliques. Les tons d'ombre et de lumière sont prélevés
        # sur la médaille du poitrail et l'arête claire du fort de l'épée.
        if mat==orfin:
            return 397+5*sin(TAU*u),325+8*v
        if mat==acier:
            if os!='epee':return 367+8*a,582+4*t
            px=449+142*(z-30)/32
            return px,121.5-(px-445)*.144-(y-81)*2.74
        if mat==oeil:
            return (471,114) if c[0]>180 else (508,220)
        if secteur=='criniere':
            # Des nappes qui se chevauchent, de la nuque au garrot.
            return 470-63*t+7*a+self.reflet,169+51*t+5*a
        if secteur=='queue':
            return 131-62*t+11*a+self.reflet+5*sin(7*t),386+84*t+8*a
        if secteur=='cheveux':
            return 294+(7+6*t)*a+3*sin(t*4+self.reflet),55+10*t
        if os=='visage':
            if mat==barbe:
                return 289+9*u,104+7*t
            if c[0]<100: return 302+4*u,80+2*v
            if c[2]>134: return 290+9*u,73+4*v
            # Les volumes propres du menton et des pommettes suivent
            # le trait. Les yeux et la bouche sont déjà sculptés.
            return 294+1.23*x+1.36*z,92-1.44*(y-90)+1.5*a
        if mat==soie:
            if secteur=='cape':
                # Deux grandes vagues écarlates et le revers bordeaux.
                return 207-105*v+5*cos(u*TAU),186+19*v+u*(67+45*v)
            if os=='selle':
                return 239-u*(44+33*v),359+73*v
            return 270+27*sin(TAU*u),133+14*v
        if mat==peau:
            if os=='tete':return (525+8*a,288+13*v) if z>45 and c[0]>80 else (509,220)
            if os=='buste' and y>77:return 291+8*u,92+13*v
            return (418+14*u,118+10*v) if os=='epee' else (303+16*u,248+12*v)
        if mat==cotte:
            return 249+10*a,194+23*v
        if mat==losange:
            if y<62:return 248+18*u,289+12*v
            return 301+23*sin(TAU*u),214-2.89*(y-66)
        if mat==cuir:
            if os.startswith('pied'):
                return 378+15*sin(TAU*u),605-16*t
            if os=='epee':
                return 381+27*t,129-5*t+6*a
            if os=='selle':
                return 281+12*a,354+49*t
            if os=='buste' and x<-5:return 267+28*t,228+21*t+5*a
            return 272+15*t,364+21*v+6*a
        if mat==crin:
            if os=='bassin': return 389+37*t,376+19*a
            if os=='cou': return 421+28*t+12*a,263-55*t+4*a
            if os=='tete':
                if secteur=='liste':return 529+5*a,207+36*t
                if y>68:return 497+4*a,173+10*v
                return 517+11*t+6*a,207+74*t
            if os.startswith('cuisse'):
                return (397-28*t+12*a,386+106*t) if os[-1] in '12' else (405-17*t+15*a,368+67*t)
            if os.startswith('jambe'):
                if y<9:return 359+14*a,550+26*t
                return 365-9*t+8*a,491+64*t
        raise ValueError((secteur,c,mat,os))

    def sommet(self,p,uv,teinte,mat,os):
        i=super().sommet(p,uv,teinte,mat,os)
        x,y=self.patron(p,uv,self.teintes[i],mat,os)
        self.uv[i]=(x/640,y/640)
        # Le shader ramène ce gris à l'unité après le calcul d'occlusion.
        ombre = (mat==barbe or (mat==cuir and isinstance(os,str) and os.startswith('pied')))
        self.teintes[i]=[134,131,128] if ombre else [186,186,186]
        return i


def boucles(f,encolure,tete,queue):
    """Mèches fuselées et franges chevauchantes. Les pointes remontent au vent."""
    rng=np.random.default_rng(511)
    f.zone='criniere'
    for i in range(35):
        s=1 if i%2 else -1
        k=i/34
        y=57.4+13.6*sin(1.67*k)
        z=10+23*k
        boucle=rng.uniform(.71,1.14)
        haut=rng.uniform(.9,3.4)
        f.reflet=rng.uniform(-11,5)
        points=[(0,y-2,z),(s*1.5,y+haut,z-1),
                (s*4.36,y+haut-.43,z-4.3),
                (s*6.54,y+.2,z-7.1),
                (s*8.2,y-4.47*boucle,z-9),
                (s*(8.4+1.5*boucle),y-7.1*boucle,z-12.2),
                (s*(7.5+2.4*boucle),y-6.7*boucle,z-15.5+sin(i)*2)]
        f.filet(points,[1.42,1.97,2.1,2.01,1.72,1,.04],CRIN,crin,encolure,5,.65)
    # Toupet retombant entre les deux oreilles.
    for i in range(-4,5):
        a=i*.79
        f.reflet=i*2
        f.filet([(a,67,33),(a*.85,70,36),(a+.32,69,40),
                 (a+.8,67,42),(a+2,64+cos(i*2),44)],
                [.97,1.34,1.18,.87,.04],CRIN,crin,tete,5,.76)
    f.zone='queue'
    for i in range(22):
        x=6.8*sin(i*2.4)
        vague=rng.uniform(-2,2)
        f.reflet=rng.uniform(-5,5)
        bout=-51+3.87*sin(i*4)-vague
        y=17+3.54*cos(i)+vague
        f.filet([(0,46,-26),(x*.35,46.4,-32),
                 (x*.68,44+vague,-36),(x*.92,39+vague,-38.6+vague),
                 (x,35+vague,-42.7+vague),(x-1.6,31+vague,-46),
                 (x-2.7,26+vague,bout+5.8),(x-1.32,y+3.8,bout+4.6),
                 (x+.33,y+.77,bout+2.3),(x+1,y,bout)],
                [1.8,2.69,3.3,3.37,2.88,2.62,2.15,1.63,.88,.05],CRIN,crin,queue,5,.83)
    f.zone=''


def coiffure(f,os):
    f.zone='cheveux'
    # Calotte continue. Une raie décentrée et des mèches couchées sur les tempes.
    f.fuseau([(92.7,4.81,5.1,0,-2.34),(94.5,4.97,5.34,0,-2.28),
              (96.4,4.3,4.31,-.25,-2.19),(97.6,2.91,3.33,-.39,-2.86),
              (98.29,.05,.05,-.54,-2.8)],CRIN,barbe,os,15,.034)
    for i in range(28):
        a=TAU*i/28
        c=cos(a)
        s=sin(a)
        f.reflet=i*.27
        h=91+2.84*c+.65*sin(1.74*i)
        f.filet([(-.51,97.3,-1.63),
                 (2.34*s-.61,97.76-.36*c,-2+2.72*c),
                 (4.45*s-.38,96+.71*c,-2+4.13*c),
                 (5.07*s-.23,94.16+1.04*c,-2+5.23*c),
                 (4.66*s-.64,h,-1.9+4.87*c)],
                [.72,.82,.91,.71,.05],CRIN,barbe,os,5,.67)
    f.zone=''


def manteau_royal(f,manteau,pan):
    """Plis rabattus sur chaque flanc. Les deux pans restent libres de la croupe."""
    f.zone='cape'
    n,m=34,15
    def drape(i,j):
        u=2*i/n-1
        t=j/m
        a=u*1.28
        pli=(sin(15*u+2.3*t)+.33*cos(24*u-3*t))*(.72+2.14*t)
        frange=(2.24*sin(9*u+2)-1.73*cos(16*u+1.74))*t**3
        x=(12.63+6.97*t+pli)*sin(a)+2*sin(6.8*t)*t
        y=81.8-1.92*abs(u)-(14.93+20.3*abs(u)**1.85)*t+pli*cos(a)+3.14*sin(8.47*t+u)*t
        z=-4.71-6.2*cos(a)-(42.8-4.9*abs(u))*t+frange+1.34*cos(16*u)*t
        return V((x,y,z))
    def poids(t):
        return (manteau,pan,np.clip(2*t-.65,0,1))
    # La crête d'un pli et le creux suivant n'ont pas le même reflet.
    f.grille(n,m,lambda i,j:f.sommet(drape(i,j),(i/n,j/m),ROUGE,soie,poids(j/m)))
    # Ourlet roulé, tresse dorée extrêmement fine et filet ton sur ton.
    for i in (0,n):
        f.filet([drape(i,j) for j in range(m+1)],.41,ROUGE,soie,poids,5)
        f.filet([drape(i,j)+V((0,.32,0)) for j in range(m+1)],.16,OR,orfin,poids,4)
    f.filet([drape(i,m) for i in range(n+1)],.37,ROUGE,soie,pan,5)
    f.zone=''


def cavalier():
    f=Pigments()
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
    f.zone="liste"
    # Liste, frontal, mors et muserolle.
    f.filet([(0,67,40),(0,64.4,44),(0,58,49),(0,54,51)],[1.5,1.23,.64,.22],'bda384',crin,tete,6)
    f.zone=""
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
    boucles(f,encolure,tete,queue)
    f.boule((0,56,-5),(9.6,3.72,13.9),CUIR,cuir,selle,12,5)
    f.fuseau([(54,11,9,0,-4),(62,8.26,7.23,0,-4),(66,8,6.53,0,-4),(76,10.6,7.9,0,-3),(82,10,6.85,0,-3),(85,4.89,4.8,0,-3)],BLEU,losange,buste,15)
    f.fuseau([(63,8.92,7.62,0,-4),(66,8.69,7.59,0,-4)],CUIR,cuir,buste)
    f.boule((0,64,3.44),(2,.96,.63),OR,orfin,buste)
    # Les deux basques de la tunique couvrent le haut des cuisses.
    for s in (-1,1):
        def basque(i,j):
            u=i/7; v=j/4
            return V((s*(7.28+10.14*v+.54*sin(11*u)),63.5-v*(13.3+3.17*sin(4*u)),1.17-12*u+v*(5-8*u)))
        f.grille(7,4,lambda i,j:f.sommet(basque(i,j),(i/7,j/4),BLEU,losange,selle))
        f.filet([basque(i,4) for i in range(8)],.39,OR,orfin,selle,5)
        f.filet([basque(0,j) for j in range(5)],.28,OR,orfin,selle,5)
    f.boule((0,85,-2),(4.13,4.3,4.3),CHAIR,peau,buste)
    visage(f,visagePaul,(0,91,-2),.88)
    coiffure(f,visagePaul)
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
    manteau_royal(f,manteau,pan)
    f.fuseau([(79,10.56,8.11,0,-3),(81,12.14,8.64,0,-3),(84,8.06,6.74,0,-3),(86,6.15,5.34,0,-3)],ROUGE,soie,buste,15,.04)
    f.boule((-7.4,80.4,3.62),(1.86,1.87,1.3),OR,orfin,buste)
    return f

if __name__=='__main__':cavalier().glb(SORTIE/'heros_paul.glb')
