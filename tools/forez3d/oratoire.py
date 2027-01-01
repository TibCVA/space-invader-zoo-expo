"""Notre-Dame des chemins. Les lauzes, le lierre et les ex-voto du dessin de carte."""
from math import sin, cos, pi
from pierres import finir
from lieux_petits import Ouvrage, croix_pierre, bougie, fougere, foyer

CRAIE, OMBRE, OR = 0xF0DBC0, 0x7A7774, 0xF9B252


def dame(o):
    # Socle à pans, robe godronnée. Le voile vient mourir sur le flanc de la robe.
    o.tournage([(.51, 0), (.51, .09), (.43, .13), (.42, .24), (.47, .26), (0, .26)], 'taille', CRAIE, 10)
    o.tournage([(.39, .26), (.31, .8), (.24, 1.21), (.31, 1.55), (.17, 1.78), (0, 1.79)],
               'uni', 0xE6C195, 16, eclat=.18)
    def plis(u, v):
        a = 2*pi*(u-.5)
        r = .24 + .13*v*v + .04*cos(13*a+2*v) + .03
        return r*sin(a), 1.51-1.24*v, r*cos(a)
    o.nappe(plis, 'uni', CRAIE, 62, 5, eclat=.21)
    o.tournage([(.06, 1.66), (.14, 1.75), (.18, 1.94), (.11, 2.08), (0, 2.12)],
               'uni', 0xCBA57A, 12, (0, 0, .075), eclat=.14)
    o.tube([(0, 1.94, .24), (0, 1.83, .27)], [.014, .032], 'uni', CRAIE, 6)
    for s in (-1, 1):
        o.tube([(.21*s, 1.54, 0), (.335*s, 1.21, .175), (.083*s, 1.4, .39)],
               [.174, .14, .105], 'uni', 0xF6D6A6, 9, eclat=.23)
        o.tube([(.086*s, 1.38, .39), (.038*s, 1.58, .41)], [.069, .031], 'uni', CRAIE, 7, eclat=.34)
    def voile(u, v):
        a = (.27+.64*v) + (2*pi-.54-1.28*v)*(1-u)
        r = (.22+.27*v+.036*cos(14*a))*min(1, .06+v*5)
        return r*sin(a), 2.22-v*(1.28-.24*cos(a)), .069+r*cos(a)
    o.nappe(voile, 'uni', 0xFFEBBE, 30, 10, ep=.032, eclat=.23)
    for u in [0, 1]:
        o.tube([voile(u, i/10) for i in range(11)], .024, 'or', OR, 5, eclat=.19)


def oratoire():
    o=Ouvrage('temple', 540)
    o.fin=False
    g=o.hasard
    gris=[0xBDB6AA, 0xC4B6A1, 0xB4B0A0, 0x999897, 0xD5CBAF]
    for i in range(3):
        o.pave(3.06-i*.12, .34, 2.62-.13*i, 'moellon', gris[i], (0, .308*i, -.08), biseau=.07)
        for j in range(4):
            o.pave(.759-i*.04, .33, .44, 'roche', g.choice(gris), ((j-1.5)*(.76-i*.04), .307*i, 1.14-.09*i),
                   (0,g.uniform(-4,4),g.uniform(-2,2)), .049)
    o.pave(2.73, .125, 2.27, 'taille', CRAIE, (0,.92,-.12))
    o.prisme([(-1.37,1), (1.37,1), (1.37,3.48), (0,4.91), (-1.37,3.48)], .59, 'moellon', 0xCEC9BB, (0,0,-.84))
    o.prisme([(-.98,1),(.98,1)]+[(.98*cos(i*pi/16),3+sin(i*pi/16)) for i in range(17)], .048, 'uni', 0x46383D, (0,0,-.53))
    # Arc surbaissé au revers, assises en retour, chapiteaux à feuilles d'eau.
    for s in [-1, 1]:
        for k in range(6):
            o.pave(.49,.35,1.64,'moellon',g.choice(gris),(s*1.15,1+.34*k,-.26),biseau=.028)
        with o.repere((s*1.093,1.04,.773)):
            o.pave(.63,.25,.65,'roche',gris[1],biseau=.048)
            o.tournage([(.328,.2),(.31,.32),(.232,.39),(.263,.433),(.194,.51),(.214,1.45),(.25,1.51),(.216,1.57),
                        (.299,1.81),(.35,1.85),(.346,1.94),(0,1.94)],'taille',CRAIE,12)
            for j in range(8):
                a=pi*j/4
                o.tube([(.2*sin(a),1.56,.2*cos(a)),(.29*sin(a),1.727,.29*cos(a)),(.296*sin(a),1.8,.296*cos(a))],
                       [.008,.065,.025], 'taille', CRAIE, 5)
        o.tube([(s*1.41,.14,-.9),(s*1.423,1.89,-.92),(s*1.18,3.48,-1.06),(s*.2,4.8,-1.13)],.12,'roche',gris[1],7)
    def arc(r,a): return (r*cos(a),2.98+1.12*r*sin(a))
    for i in range(15):
        a,b=i*pi/15+.004,(i+1)*pi/15-.004
        o.prisme([arc(.893,a),arc(1.433,a),arc(1.433,b),arc(.893,b)],2.04,'taille',g.choice(gris),(0,0,.016))
    for r,ep,z in [(.92,.076,1.028),(1.17,.114,1.04),(1.35,.052,1.05),(1.015,.081,-1.176)]:
        o.tube([(*arc(r,i*pi/28),z) for i in range(29)],ep,'taille',CRAIE,8)
    # Deux pans débordants. Décaler les joints et casser un peu les rives.
    for s in (-1,1):
        with o.repere((0,4.83,0),(0,0,-s*40)):
            o.pave(2.26,.18,2.37,'roche',OMBRE,(1.1*s,-.16,0),biseau=.035)
            for rang in range(4):
                for i in range(4):
                    o.pave(.773,.221,.694,'roche',g.choice(gris),
                           (s*(.26+.55*rang),.021-.02*rang,(i-1.5)*.656+.04*sin(i+rang)),
                           (0,g.uniform(-5,5),s*g.uniform(5,11)),.065)
    for i in range(6):
        o.pave(.44,.22,.51,'roche',gris[i%5],(0,5.017,(i-2.5)*.439),biseau=.085)
    croix_pierre(o,.735,(0,5.045,.68),e=.166,teinte=CRAIE)
    with o.repere((0,1.042,.21)): dame(o)
    for s in (-1,1):
        x=s*.566
        o.tube([(x,3.82,.458),(x,3.29,.458),(x,2.65,.458)],.023,'uni',0xAA2113,5)
        o.prisme([(0,-.21),(.154,.006),(.153,.105),(.087,.151),(0,.084),(-.087,.151),(-.153,.105),(-.154,.006)],
                 .078,'or',OR,(x,3.155+.072*s,.487),eclat=.22)
        o.tournage([(.008,0),(.123,.133),(.011,.263)],'or',OR,6,(x,2.46,.458),eclat=.13)
    for x,h in [(-.71,.62),(-.42,.22),(.689,.29)]:
        o.cylindre(.122,.113,'or',OR,n=9,at=(x,1.036,.858))
        bougie(o,(x,1.14,.858),h,.081)
    foyer(o,(0,1.55,.7))
    for i in range(13):
        x,z=.426+.19*sin(i*5),.65+.17*cos(i*3)
        o.tube([(.442,1.08,.708),(x,1.41+.02*i,z)],.017,'uni',0x68802A,4)
        o.feuillage(.078,.096,.077,5,.131,[0xFFFBBC,0xE74729][i%2],1,(x,1.42+.02*i,z))
    for i in range(27):
        a=pi*2*i/27
        o.roche(g.uniform(.45,.85),g.uniform(.31,.98),.66,i,1,g.choice(gris),(1.56*sin(a),.018,1.342*cos(a)),tour=i*52)
    for j in range(20):
        x,y,z=-1.47+.125*sin(j),.24*j,.956+.14*sin(j*2)
        if y>3.58: x+=1.13*(y-3.58)
        o.feuillage(.183,.2,.21,13,.25,g.choice([0x729239,0xA6A837,0x4E732C]),0,(x,y,z))
    for x,z in [(1.44,1.11),(-1.44,1.29),(1.47,-.72),(-1.62,.14)]:
        fougere(o,(x,.28,z),.736,0x9D9B36)
    finir(o,mousse=.58,crasse=.35,ao=.87,rayons=52,decoupe=1.7)

if __name__=='__main__': oratoire()
