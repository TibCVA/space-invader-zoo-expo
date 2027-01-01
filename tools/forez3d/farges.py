"""Arbalétrier des Farges, construit par sections et pièces d'armure.
Les bras partagent le pivot de l'arbrier. La corde et le carreau ont leurs propres os.
"""
from volume import Forme, SORTIE, V, TAU, cos, sin, ton, acier, orfin, laine, cuir, bois, peau, brode, fer, ecaille, losange, barbe, oeil, cotte
import numpy as np
import sys

BLEU='596274'
FER='adbac0'
OR='d3a461'
ENCRE='32222a'
CUIR='79503b'
SOMBRE='4d3228'
VERT='777946'
CHAIR='d99466'

def visage(f,o,p,taille=1,cheveux=False):
    """Pommettes, arcades, nez, yeux et capillarité ont chacun un volume."""
    def pt(q):return V(p)+V(q)*taille
    def rond(q,r,c,m=peau,n=8,l=4):
        f.boule(pt(q),V(r)*taille,c,m,o,n,l)
    def tige(lst,r,c,m=peau,n=5):
        f.filet([pt(q) for q in lst],V(r)*taille,c,m,o,n)
    t=taille
    f.fuseau([(y*t+p[1],rx*t,rz*t,p[0],z*t+p[2],k) for y,rx,rz,z,k in [
        (-7.5,.1,.1,3,.55),(-6.6,3.1,3,2,.7),(-4.6,4.5,4.3,1,.86),(-2.2,5.05,5.25,.4,.97),
        (-.6,5.3,5.3,.35,1.08),(.65,5.15,5.15,.1,.88),(2.4,5.3,5.5,.2,1),(4.6,4.8,5.2,0,1.03),
        (6.7,3.3,3.4,0,.78),(7.6,0,0,0,.71)]],CHAIR,peau,o,16)
    for s in [-1,1]:
        rond((s*4.96,-.3,.3),(1,1.8,.94),'ae6146')
        rond((s*2.03,.28,5.05),(1.58,.65,.42),'562f28')
        rond((s*2.03,.14,5.32),(1.05,.26,.32),'edc49e')
        rond((s*1.89,.14,5.64),(.34,.35,.14),'2c2322',oeil,6,3)
        rond((s*1.75,.3,5.78),(.105,.104,.09),'fff1c7',oeil,5,3)
        tige([(s*.45,.78,5.79),(s*1.8,1.22,5.67),(s*3,1.39,5),(s*4.13,1.03,3.8)],[.22,.47,.41,.12],'462924',barbe)
        tige([(s*1.08,-1.07,5.55),(s*2.9,-.77,4.84),(s*4.15,-1.08,3.65)],[.07,.29,.08],'f2b27b')
        tige([(0,-2.97,6),(s*1.14,-3.1,5.9),(s*2.7,-4.13,5)],[.32,.66,.15],SOMBRE,barbe)
        if cheveux:
            tige([(s*4.43,3,2.16),(s*5.01,1.4,1.65),(s*4.8,-1.1,1.28)],[1.14,1,.3],'593928',barbe)
    tige([(0,1.5,5.02),(0,-.31,5.57),(0,-1.9,6.71),(0,-2.48,5.37)],[.45,.68,1.02,.88],'efa475',peau,8)
    for s in [-1,1]:rond((s*.78,-2.12,6.06),(.61,.38,.48),'b35c40')
    rond((0,-3.89,5.57),(2.14,.28,.33),ENCRE)
    rond((0,-4.23,5.48),(1.48,.29,.49),'c67e5b')
    for i in range(11):
        a=(i-5)*.27
        tige([(4.38*sin(a),-4.6+abs(a)*1.5,4.31*cos(a)+1.1),
              (3.94*sin(a),-5.36+abs(a)*.96,4.1*cos(a)+1.45),
              (2.5*sin(a),(-7.3 if cheveux else -8.14)+abs(a)*1.42,3.55*cos(a)+1.4)],
             [.7,1.03,.12],ton('593529',.86+.2*sin(i*4)),barbe)
    if cheveux:
        for i in range(15):
            a=i*TAU/15
            tige([(1,6.3,1),(4.2*cos(a),6.2,4.1*sin(a)),(5.32*cos(a),1.85+sin(a)*1.3,5.43*sin(a))],[1.5,1.85,.4],ton('6b442e',1+.22*sin(i*5)),barbe)

def main(f,o,p,s=1):
    x,y,z=p
    f.boule(p,(2.6,2.76,3.18),CHAIR,peau,o,9,5)
    for i in range(4):
        w=z+(i-1.5)*1.36
        f.filet([(x-s*1.16,y-1.18,w),(x-s*2.18,y+.53,w),(x-s*2.02,y+2.27-.21*i,w),(x-s*.69,y+2.64-.22*i,w)],
                [.76,.79,.74,.49],ton(CHAIR,1.11-i*.042),peau,o,6)
    f.filet([(x+s*1.98,y-.9,z-1.27),(x+s*2.41,y+1.92,z-1.9),(x+s*.48,y+3.22,z-.22)],[1.41,1.11,.79],'e3a16e',peau,o,7)

def arbaletrier(detail=True):
    from broder import Patron, finir
    f=Patron() if detail else Forme()
    bassin=f.lier('bassin',(0,49,0))
    torse=f.lier('torse',(0,55,0),bassin)
    tete=f.lier('tete',(0,82,1),torse)
    affut=f.lier('affut',(-4,79,1),torse)
    f.lier('corde',(-3,80.4,43),affut)
    f.lier('carreau',(-3,80.8,19),affut)
    for i,s in enumerate([-1,1],1):
        j=f.lier('cuisse'+str(i),(6*s,49,0),bassin)
        k=f.lier('jambe'+str(i),(10*s,28,9*s+4),j)
        pied=f.lier('pied'+str(i),(12*s,5,18*s),k)
        # Braies et grèves lacées. Les volumes se recouvrent au genou et à la cheville.
        f.fuseau([(23,3.6,4.5,10*s,10*s+4,.6),(26,6,5.9,10*s,9*s+4,.83),
                  (27.7,6.4,6.7,10*s,9*s+4,1.2),(29,6.2,6.3,10*s,9*s+4,.76),
                  (34,7.2,7.7,9*s,7*s+3,1.07),(43,8,8.65,7*s,3*s,.83),(51,6.5,7.2,6*s,0,.68)],
                 VERT,laine,j,14,.067)
        f.fuseau([(4,3.5,3.8,s*12,s*18),(8,3.92,4,11.6*s,16.5*s+1),(15,4.45,5,11*s,14*s+2),
                  (22,5.07,5.4,10.5*s,s*11+3),(27,5.5,5.57,s*10,s*9+4)],
                 CUIR,cuir,k,12,.048)
        f.fuseau([(0,4.15,7.6,s*12,s*18+2,.54),(1,4.46,7.94,s*12,s*18+2,.78),(2.44,4.39,7.85,s*12,s*18+2,1.02),
                  (4,4.02,7.3,s*12,s*18+2,1.16),(6.3,3.8,4.62,s*12,s*18,.84),(8,3.5,3.8,s*12,s*18,.77)],
                 '76452c',cuir,pied,12)
        f.boule((s*12,1,s*18+2),(4.21,.97,7.5),ENCRE,cuir,pied,10,3)
        if detail:
            for a in range(7):
                y=6+a*2.5; x=s*(12-a*.21); z=s*(18-a*.95)+.5*a
                r=4.1+.203*a
                f.filet([(x+r*sin(b),y+.85*cos(b+1.1*a),z+(r+.31)*cos(b)) for b in np.linspace(0,TAU,11)],
                        .42,OR if a in (1,6) else SOMBRE,cuir,k,4)
            f.fuseau([(18,5.2,5.5,10.8*s,13*s+2.5),(24,6.27,6.4,10.2*s,10*s+3.8)],BLEU,fer,k,12)
            f.fuseau([(23.5,6.39,6.6,10.2*s,10*s+3.8),(24.5,6.32,6.4,10.2*s,10*s+3.8)],OR,orfin,k,12)
    f.fuseau([(47,11,9,0,0),(56,10.7,8.6,0,0),(62,11.1,9,0,0),(73,14,10,0,1,1.11),
              (77,15,9.4,0,0,1.06),(80,11,7.6,0,0,.74),(84,6,6,0,0,.6)],'876040',losange,torse,20)
    # Basques indépendantes, galons et pointes à l'ancienne.
    for i in range(8):
        a=TAU*i/8
        pan=f.lier('pan'+str(i),(10*sin(a),57,8*cos(a)),bassin)
        def point(u,v):
            q=a+.42*u
            r=(11.4+7.5*v)*(1+.05*cos(5*u+v*3))
            return V((r*sin(q),57-v*(22+4*cos(a)-4*abs(u)+2*cos(3*a)),(r+3*v-2)*cos(q)))
        def sommet(t,j):
            u=t/3-1; v=j/4
            return f.sommet(point(u,v),((u+1)/2,v),ton(BLEU if i%2 else '465973',(.67+.55*v)*(1+.1*cos(5*u+v*3))),brode if i%2 else ecaille,pan)
        f.grille(6,4,sommet)
        if detail:
            for u in [-1,1]:f.filet([point(u,v) for v in np.linspace(0,1,4)],.34,OR,orfin,pan,4)
            f.filet([point(u,1) for u in np.linspace(-1,1,7)],.47,OR,orfin,pan,4)
    f.fuseau([(54,12.1,10.57,0,0),(58,11.7,10.1,0,0)],SOMBRE,cuir,torse,16)
    if detail:
        for x in (-1,1):
            f.filet([(x*11,78,5),(x*7,73,9.86),(0,67,10.2),(-x*6,61,8.6),(-x*10,57,5.7)],1.48,CUIR,cuir,torse,6,aplati=.4,axe=(1,-x,0))
        f.filet([(-3,54,10.7),(3,54,10.7),(3,58,10.7),(-3,58,10.7),(-3,54,10.7)],.58,OR,orfin,torse,5)
        # Rivets de ceinture et motif en losange du tabard.
        for u in np.linspace(0,TAU,19,endpoint=False):
            f.boule((12.16*sin(u),56,10.6*cos(u)),(.41,.41,.41),OR,orfin,torse,5,3)
        for i in range(8):
            a=i*TAU/8
            for j in range(-2,3):
                q=a+j*.139
                r=18.9*(1+.05*cos(j*1.67+3))
                y=57-(22+4*cos(a)-abs(j)*1.33+2*cos(3*a))
                f.filet([(r*sin(q),y+.4,(r+1)*cos(q)),((r+.47)*sin(q),y-1.8+.5*sin(j*5),(r+1.5)*cos(q))],
                        [.68,.04],OR,laine,'pan'+str(i),4)
        f.filet([(0,44,16.3),(-2.3,41,17.6),(0,37,19.25),(2.3,41,17.6),(0,44,16.3)],.49,OR,orfin,'pan0',5)
        f.boule((-11,54,5),(3.8,4.5,4.2),CUIR,cuir,torse)
        f.boule((-12,55,7.8),(1,.85,.74),OR,orfin,torse,6,3)
    f.fuseau([(76,11,10,0,0),(80,12,11,0,0),(83,9.6,9,0,1),(86,6.5,7,0,1)],'49563b',laine,torse,18,.07)
    if detail:visage(f,tete,(0,89,6.36),1.13)
    else:f.boule((0,89,3),(5.4,7.8,5.5),CHAIR,peau,tete)
    def cap(a,v):
        w=((1+cos(a))/2)**1.53
        return V(((9.44-.94*v)*sin(a),79+v*15+w*16.3*(1-v),1+(9.5+.31*v+2.61*w*(1-v))*cos(a)))
    f.grille(24,6,lambda i,j:f.sommet(cap(i*TAU/24,j/6),(i/24,1-j/6),BLEU,ecaille,tete),True)
    f.fuseau([(94,8.56,9.87,0,1),(96,7.61,8.47,0,1.47),(99,4.33,5.71,0,1.5),(100,.01,.01,0,1.5)],BLEU,ecaille,tete,22)
    f.filet([cap(a,.06) for a in np.linspace(0,TAU,29)],.58,ENCRE,cuir,tete,5)
    f.filet([cap(a,0) for a in np.linspace(0,TAU,29)],.75,OR,orfin,tete,6)
    if detail:
        # Bavolet lamellé. Chaque écaille chevauche le rang suivant.
        for rang in range(4):
            for j in range(14):
                az=(j+.5*(rang%2))*TAU/14
                def tuile(i,k):
                    u=i-1; a=az+u*.249
                    h=(.03,.41,.63,.82)[rang]+.29*k-.079*(1-abs(u))*(1-k)
                    p=cap(a,h)
                    p+=V((sin(a),0,cos(a)))*(.4+.21*k)
                    return f.sommet(p,(i/2,1-k),FER,cotte,tete)
                f.grille(2,1,tuile)
        for a in np.linspace(-1.35,1.35,16):
            f.boule(cap(a,0)+V((sin(a),-.01,cos(a)))*.73,(.197,.186,.194),ENCRE,cuir,tete,5,3)
        # La calotte est également couverte de petites lames rabattues.
        for j in range(2):
            for d in range(12):
                def calotte(i,k):
                    u=i-1
                    a=(d+.516*j+u*.543)*TAU/12
                    t=(.02+j*.44)+k*.474-.065*(1-abs(u))*(1-k)
                    p=V((8.81*sin(a)*cos(t*1.42),94.38+5.71*sin(t*1.39),1.09+10.1*cos(a)*cos(t*1.42)))
                    return f.sommet(p,(i/2,1-k),FER,cotte,tete)
                f.grille(2,1,calotte)
    for s in [-1,1]:
        # Bras en appui sur la crosse et sous l'arbrier.
        ep=V((s*13,75,0)); coude=V((-23,68,7) if s<0 else (13,63,15))
        mainp=V((-5,76,13) if s<0 else (-2,74.5,32))
        f.filet([ep,coude*.64+ep*.36,coude,mainp*.24+coude*.76],[6.38,6.99,5.7,4.3],VERT,laine,affut,12)
        f.boule(coude,(5.6,5.68,5.6),VERT,laine,affut,10,5)
        a=coude*.91+mainp*.09;b=coude*.16+mainp*.84
        f.trait(a,mainp,[4.83,2.53],CUIR,losange,affut,12)
        if detail:
            for u in (.03,.84):
                f.trait(a*(1-u)+b*u,a*(.92-u)+b*(u+.08),5.1-1.87*u,OR,orfin,affut,10)
            main(f,affut,mainp,s)
        else:f.boule(mainp,(3,3,3),CHAIR,peau,affut)
        f.fuseau([(72,7.4,10.5,14*s,0),(77,7.14,10,13*s,0),(81,5.22,8,12*s,0),(83,1.1,2,11*s,0)],BLEU,fer,affut,14)
        f.fuseau([(72,7.59,10.75,14*s,0),(73,7.58,10.61,14*s,0)],OR,orfin,affut,14)
    f.filet([(-4,77,0),(-4,77.8,4),(-3,78,16),(-3,78,42),(-3,78,45)],[2.1,2.47,1.86,1.91,1.61],
            '75432a',bois,affut,8,1.13)
    for s in [-1,1]:
        f.filet([(-3,78,43),(-3+s*10,78,42),(-3+s*17,78,38),(-3+s*23,78,32)],
                [1.49,1.26,.96,.41],FER,acier,affut,7,aplati=.55,axe=(0,1,0))
        f.filet([(-3+s*23,78,32),(-3,80.5,17)],[.24,.19],'d8bf92',cuir,
                lambda v:'corde' if v else affut,5)
    f.trait((-3,80.8,16),(-3,80.8,52),.37,'e4b66a',bois,'carreau')
    f.trait((-3,80.8,49),(-3,80.8,54),[1.12,.01],FER,acier,'carreau',4)
    if detail:
        for z in [5,10,23,39,43]:
            f.trait((-3,78,z),(-3,78,z+.72),2.32,OR if z in (5,39) else FER,acier,affut,8)
        f.filet([(-3,78,43),(-7,78,46),(-6,78,49),(-1,78,49),(1,78,46),(-3,78,43)],.44,FER,acier,affut)
        f.trait((-3,78,3),(-3,78,44),.72,'362824',bois,affut)
        # Fer de l'arc et embouts, rainure et clous de crosse.
        f.trait((-3,80.21,7),(-3,80.21,43),.28,ENCRE,acier,affut,5)
        for s in (-1,1):
            f.boule((-3+23*s,78,32),(.74,.74,.74),OR,orfin,affut,7,4)
            for z in (7,11,21,26,36,41):
                f.boule((-3+1.96*s,78,z),(.32,.32,.32),FER,acier,affut,5,3)
            f.filet([(14*s+7.66*sin(a),72.96,10.7*cos(a)) for a in np.linspace(0,TAU,15)],.39,ENCRE,cuir,affut,5)
            for a in np.linspace(0,TAU,13):
                f.boule((14*s+7.45*sin(a),74.16,10.49*cos(a)),(.44,.44,.44),OR,orfin,affut,5,3)
        # Rang de lames d'épaulière et sangles pendantes du baudrier.
        for s in [-1,1]:
            for rang in range(2):
                for i in range(8):
                    a=(i-.38+rang*.48)*TAU/13
                    def lame(k,j):
                        q=a+.254*(k-1)
                        y=74+.6*abs(k-1)+rang*2.64+3.13*j
                        r=8.72-.35*rang-.85*j
                        return f.sommet((s*(13.52+r*sin(q)),y,(r+2.45)*cos(q)), (k/2,1-j),FER,cotte,affut)
                    f.grille(2,1,lame)
            for i in range(3):
                a=.36+i*.486
                pt=lambda r,y:V((s*r*sin(a),y,(r-1.94)*cos(a)))
                f.filet([pt(12,57),pt(13.1,53),pt(15,49),pt(16.66,43+i)],[.95,1.76,1.56,.11],CUIR,cuir,torse,6,aplati=.44,axe=(cos(a),0,-s*sin(a)))
                f.boule(pt(13.88,54),(.62,.66,.64),OR,orfin,torse,6,3)
        # Rondache, clous, carquois et plumets.
        f.filet([(0,66,-17),(0,66,-16),(0,66,-13),(0,66,-12)],[1,6,14.5,14.5],BLEU,ecaille,torse,24)
        f.filet([(14.54*cos(a),66+14.54*sin(a),-12.68) for a in np.linspace(0,TAU,25)],.91,OR,orfin,torse,6)
        f.boule((0,66,-16.6),(4.11,4.11,2.1),OR,orfin,torse,12,5)
        for s in [-1,1]:
            f.filet([(s*8,60,-15),(s*7,72,-14.61),(s*3.5,70,-15.7),(s*3.5,74,-14.9),(0,71,-15.9)],.67,OR,orfin,torse,5)
        for a in np.linspace(0,TAU,12,endpoint=False):
            f.boule((12.67*cos(a),66+12.67*sin(a),-13.9),(.64,.64,.48),OR,orfin,torse,5,3)
        f.trait((-11,49,-4),(-14,61,-12),[2.55,3.41],CUIR,cuir,bassin,10)
        for i in range(5):
            x=-14+.85*(i-2)
            f.filet([(x,60,-11),(x-.66,66,-15),(x-1,68+2*cos(i),-17)],[.35,.61,.32],OR,bois,bassin,5)
        for i in range(9):
            f.filet([(0,96,-5),(2*cos(i),98,-8),(i-4,97+1.6*sin(i),-12),(i-4,91.5+3*cos(i),-15)],
                    [.75,1.12,.98,0],ton('aa6732',1+.3*sin(i)),barbe,tete,5)
    if detail: finir(f)
    return f

if __name__=='__main__':
    if len(sys.argv)>1: arbaletrier(False).glb(SORTIE / sys.argv[1])
    else: arbaletrier().glb(SORTIE/'granit_t3.glb')
