"""La seconde enceinte, sans les tours de la troisième. Tous les points de
contact viennent du tracé de la cité du Granit et des seuils du jeu."""
from math import pi, sin, cos, degrees, atan2
from pierres import finir
from lieux_cites import Ouvrage, TRACE, COINS, pan_de, torche, pave_rond, tour_carree, corps, OR, GRANIT

CHAINE, BLEU, NUIT, ROUX = 0xD6CBB9, 0x9097AA, 0x24242E, 0xC68A54


def pan(o, L):
    # Talus sombre, lit de blocage et cordon clair. Marcher à l'abri du parapet.
    o.pave(L+.29,1.95,.71,'moellon',0xA8A3A0,(0,-.22,0),biseau=.04)
    o.pave(L+.14,.72,1.01,'appareil',BLEU,(0,-.24,.025),biseau=0,evase=.78)
    o.pave(L+.26,.123,.898,'taille',CHAINE,(0,.41,.03),biseau=0)
    o.pave(L+.28,.12,.956,'taille',CHAINE,(0,1.597,.04),biseau=0)
    o.pave(L,.28,.27,'moellon',GRANIT,(0,1.7,.369),biseau=0)
    o.pave(L,.113,.55,'galet',0xD0B899,(0,1.658,-.073),biseau=0)
    n=max(2,round(L/1.045))
    for i in range(n):
        x=L*((i+.5)/n-.5)
        with o.repere((x,0,0)):
            o.pave(.568,.394,.36,'appareil',0xD0C3AF,(0,1.91,.342),biseau=.014)
            o.pave(.623,.096,.402,'taille',CHAINE,(0,2.292,.355),biseau=0,evase=.9)
            o.pave(.24,.435,.247,'taille',0xBBBABA,(0,1.201,.356),biseau=0,evase=1.37)
            o.pave(.19,.116,.098,'roche',BLEU,(0,1.18,.388),biseau=0)
            if i%2:
                o.pave(.116,.476,.034,'uni',NUIT,(0,.61,.359),biseau=0)
                o.pave(.317,.09,.032,'uni',NUIT,(0,.88,.361),biseau=0)
            else:
                o.pave(.374,.876,.23,'appareil',0xC6B9AE,(0,.494,.36),biseau=.015,evase=.73)
                o.pave(.526,.59,.283,'taille',BLEU,(0,-.14,.426),biseau=0,evase=.7)
        for s in [-1,1]:
            o.pave(.316,.184,.061,'taille',o.hasard.choice([0x9D998C,0x9F9DA3,0xC5B6A0]),
                   (x+s*.326,.62+(.41 if i%2 else .21)*(.5+s*.5),.347),biseau=0)


def porche(o):
    for s in (-1,1):
        tour_carree(o,1.45,2.75,(s*1.42,0,5),teinte=0xA8A4A4,nc=6,n=3)
        o.banniere(.56,1.5,(s*1.42,2.35,5.76))
        torche(o,(s*.8,1.15,5.52))
        with o.repere((s*1.42,0,5)):
            o.pave(1.57,.49,1.532,'appareil',BLEU,(0,-.158,0),biseau=.025)
            o.pave(1.494,.092,1.513,'taille',CHAINE,(0,.325,0),biseau=0)
            for t in (90*s,180):
                with o.repere(tour=t):
                    for j in [0,1]:
                        o.pave(.11,.524,.048,'uni',NUIT,(0,.63+j*1.046,.723-.035*j),biseau=0)
                        o.pave(.28,.091,.051,'uni',NUIT,(0,.926+j*1.046,.724-.035*j),biseau=0)
            for x in (-.45,0,.45):
                o.pave(.198,.364,.184,'taille',CHAINE,(x,2.265,.693),biseau=0,evase=1.33)
    corps(o,1.597,2.343,1.1,(0,0,4.9),teinte=BLEU)
    o.porte(1.15,1.7,(0,.05,5.46),teinte=ROUX)
    # La saignée de la herse suit exactement le cintre au-dessus des battants.
    for i in range(11):
        def arc(t,r): return (r*cos(t*pi/11),1.175+r*sin(t*pi/11))
        r=.808 if i!=5 else .93
        o.prisme([arc(i+.032,.572),arc(i+.032,r),arc(i+.968,r),arc(i+.968,.572)],
                 .272,'taille',CHAINE if i%2 else 0xBDAB9C,(0,0,5.534))
    for i in range(-3,4):
        x=.146*i
        y=1.621-.031*i*i
        o.prisme([(x-.034,y+.09),(x+.034,y+.09),(x+.034,y-.224),(x,y-.317),(x-.034,y-.224)],.073,'fer',NUIT,(0,0,5.578))
    o.pave(1.52,.11,1.132,'taille',CHAINE,(0,2.267,4.94),biseau=.018)
    for s in (-1,1):
        o.pave(.415,.39,.317,'appareil',CHAINE,(s*.41,2.343,5.333),biseau=.024)
        for j in [0,1]:
            o.pave(.412,.058,.052,'fer',0x40363B,(s*.275,.318+.55*j,5.58),biseau=0)
            for x in (.15,.4):
                o.cylindre(.029,.043,'or',OR,n=6,at=(s*x,.343+.55*j,5.59),tour=(90,0,0))
    o.prisme([(-.244,2.39),(.244,2.39),(.212,2.105),(0,1.923),(-.212,2.105)],.14,'or',OR,(0,0,5.626))
    o.prisme([(-.201,2.34),(.201,2.34),(.167,2.114),(0,1.978),(-.167,2.114)],.057,'etoffe',0xAA1F2B,(0,0,5.698))
    o.pave(.285,.054,.034,'or',OR,(0,2.165,5.74),biseau=0)
    o.pave(.058,.219,.034,'or',OR,(0,2.048,5.74),biseau=0)


def rempart():
    o=Ouvrage('granit-enceinte-2',82)
    pave_rond(o,5.3,.16,(.92,.88,.8))
    for a,b in zip(TRACE,TRACE[1:]):
        (x,z),t,L=pan_de(a,b)
        with o.repere((x,0,z),t): pan(o,L)
    for x,z in COINS:
        tour_carree(o,1.35,2.1,(x,0,z),nc=0,n=2,tour=degrees(atan2(x,z)),evase=.96)
    porche(o)
    finir(o,decoupe=4,mousse=.21,rayons=38)

if __name__=='__main__': rempart()
