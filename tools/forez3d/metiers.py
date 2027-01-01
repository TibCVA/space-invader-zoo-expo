"""Les sauniers et les passementiers du Forez. Volumes originaux, matières de la carte."""
from math import cos, pi, sin

from sculpture import finir, ouvrage

PIERRE = (0xC3BBAB, 0xB7B0A3, 0xA6A6A1, 0xD2C3A6, 0xBBBDB8)
IVOIRE, CHENE, NOYER = 0xE8D6B9, 0xEDC78C, 0xBC8F65
FER, LAITON, OR = 0x6D7075, 0xDCA053, 0xFFC04D
SEL = 0xFFF8E6
COTES = (-1, 1)


def barre(o, a, b, r=.068, ton=CHENE, mat='bois'):
    o.tube([a, b], r, mat, ton, 5)


def couverture(o, x0, x1, haut, bas, long, rangs, colonnes, ton):
    """De longues pentes creuses aux rives relevées. Chaque assise couvre celle du dessous."""
    g = o.hasard
    rive = 0xA6C7EE if o.nom == 'halle-sel' else NOYER
    for s in COTES:
        def pan(u, v):
            courbe = v * (1-v)
            x = s * (x0+(x1-x0)*v)
            z = s * (.5-u) * (long+.16*v)
            y = haut+(bas-haut)*v-.42*courbe + .19*(2*u-1)**2
            return x, y, z

        o.nappe(pan, 'bois_sombre', rive, 8, 5, ep=.115, lu=long, lv=x1-x0)
        for i in range(rangs):
            # La lèvre de chaque lauze, légèrement ébréchée, dessine la ligne d'encre.
            bords = [0] + [(j - .47*(i % 2))/colonnes for j in range(1, colonnes+i % 2)] + [1]
            for a, b in zip(bords, bords[1:]):
                recouvrement = g.uniform(.09, .2)
                e = g.uniform(.075, .108)
                def lauze(u, v):
                    x, y, z = pan(a+.001+(b-a-.002)*u, (i+v*(1+recouvrement))/rangs)
                    return x, y+.027+e*v, z
                o.nappe(lauze, 'ardoise', ton*g.uniform(.72,1.17), 1, 1, ep=e,
                        lu=(b-a)*long, lv=.52)
        for u in (0, 1):
            o.tube([pan(u, j/8) for j in range(9)], .1, 'bois', rive, 6)
        o.tube([pan(j/8, 0) for j in range(9)], .09, 'bois', rive, 6)
    if not x0:
        for i in range(colonnes):
            a, b = i/colonnes, (i+1)/colonnes
            o.tube([pan(a, 0), pan(b, 0)], .157, 'bois', rive, 7)
            if o.nom != 'halle-sel' and not i % 2:
                o.tube([pan(a, 0), pan(a+.021, 0)], .168, 'or', LAITON, 8)


def seuil(o, l, h, z):
    """Porte charretière à deux battants. La clef d'arc est plus saillante que ses voisins."""
    o.portes.append([0, 0, z, l, h, 0])
    r, y = l/2, h-l*.275
    def arc(a, e):
        return (r+e)*cos(a), y+(l*.275+e)*sin(a)

    o.prisme([(-r, 0), (r, 0)] + [arc(pi*j/16, 0) for j in range(17)],
             .106, 'planche', 0xE4B578, (0, 0, z-.052))
    for i in range(11):
        a, b = pi*i/11+.005, pi*(i+1)/11-.005
        e = .31 if i == 5 else .23
        o.prisme([arc(a, 0), arc(a, e), arc(b, e), arc(b, 0)], e+.081,
                 'taille', o.hasard.choice(PIERRE), (0, 0, z-.015))
    o.pave(.032, h-.015, .034, 'uni', 0x38232A, (0, 0, z), biseau=0)
    for s in COTES:
        for j in range(4):
            o.pave(.226, .25*y, .36, 'taille', o.hasard.choice(PIERRE),
                   (s*(r+.115), j*.25*y, z-.02), biseau=.022)
        for t in (.27, .83):
            o.pave(.84*r, .096, .063, 'fer', FER, (s*r*.54, y*t, z+.03), biseau=.012)
            for i in range(3):
                o.cylindre(.033, .039, 'or', LAITON, n=6, at=(s*r*(.24+.29*i), y*t+.049, z+.058),
                           tour=(90, 0, 0))
        o.tournage([(.075,0),(.108,0),(.108,.035),(.075,.035),(.075,0)], 'or', LAITON, 12,
                   (s*r*.28, y*.56, z+.055), (90,0,0))


def tas(o, at, k):
    with o.repere(at, ech=k):
        o.roche(1.24,.5,.88,3,1,SEL,(0,0,0), matiere='uni', doux=.84, eclat=.162)
        for j in range(7):
            o.pave(.15, .2, .16, 'uni', SEL, (.35*sin(j*2),.205+.117*cos(j*3),.22*cos(j*3)),
                   (j*22, j*30, 40), biseau=.016, eclat=.11)


def charroi(o):
    """Le sel quitte le grenier sous le vent du pignon, à l'abri des deux brancards."""
    # Le stock placé par le jeu occupe la droite du parvis.
    with o.repere((-1.964,0,2.966), -12):
        o.pave(1.66,.135,.98,'bois',CHENE,(0,.44,0))
        for s in COTES:
            for j in range(2):
                o.pave(1.65,.174,.08,'planche',CHENE,(0,.57+j*.17,s*(.46+j*.025)),biseau=.017)
                o.pave(.074,.174,.94,'planche',CHENE,(s*.79,.57+j*.17,0),biseau=.015)
            for t in COTES:
                o.pave(.112,.53,.1,'fer',FER,(s*.675,.42,t*.515),biseau=.015)
            barre(o, (.69,.515,.32*s),(1.626,.105,.32*s),.065)
            with o.repere((-.19,.47,s*.613)):
                for r, e, mat, ton in [(.47,.025,'fer',FER),(.445,.085,'bois',CHENE)]:
                    o.tournage([(r-e,-.07),(r,-.07),(r,.07),(r-e,.07),(r-e,-.07)],
                               mat,ton,16,tour=(90,0,0))
                for i in range(8):
                    barre(o,(0,0,0),(.38*sin(i*pi/4),.38*cos(i*pi/4),0),.037)
                o.cylindre(.105,.24,'bois',CHENE,n=8,at=(0,0,-.12),tour=(90,0,0))
        tas(o,(0,.69,0),1.08)


def halle():
    """La nef de séchage a deux bas-côtés ouverts sur les réserves de sel."""
    o = ouvrage('halle-sel')
    g = o.hasard
    o.dalles(1.94,1.096,(0,-.006,2.32),nombre=17)
    o.pave(4.34,.376,3.9,'moellon',PIERRE[1],(0,-.198,-.13))
    o.pave(2.66,2.63,3.85,'moellon',PIERRE[2],(0,-.19,-.11))
    seuil(o,1.6,1.62,1.92)
    o.fenetre(.877,.738,(0,.687,-2.037),180,arche=False,cadre='bois',volets=CHENE)
    for x in (-.214,0,.214):
        o.pave(.059,.763,.062,'bois_sombre',NOYER,(x,.684,-2.097),biseau=.012)
    # Pignon de chêne et claires-voies du lanterneau.
    for s in COTES:
        with o.repere((0,0,-.12+s*1.927),90*(1-s)):
            o.prisme([(-2.12,1.8),(2.12,1.8),(.9,2.876),(.9,3.446),(0,4.12),
                      (-.9,3.446),(-.9,2.876)],.16,'planche',0xDAAF83)
            for x in (-.86,0,.86):
                o.pave(.136,1.432+.53*(x==0),.17,'bois_sombre',CHENE,(x,2.058,.107),biseau=.016)
            o.pave(3.952,.178,.214,'bois_sombre',CHENE,(0,1.905,.126))
            o.pave(2.27,.148,.236,'bois',CHENE,(0,2.76,.13))
            for t in COTES:
                barre(o,(t*.052,2.065,.12),(t*.87,2.754,.12),.089,NOYER)
                barre(o,(t*1.68,2.03,.12),(t*.87,2.754,.12),.083,NOYER)
                o.fenetre(.42,.47,(t*.42,2.916,.07),arche=False,cadre='bois_sombre',appui=False)
            # Un grand cristal blanc incrusté dans le poinçon.
            o.prisme([(0,2.116),(.26,2.465),(0,2.8),(-.26,2.465)],.09,'or',LAITON,(0,0,.237))
            o.prisme([(0,2.201),(.18,2.465),(0,2.716),(-.18,2.465)],.09,'uni',SEL,(0,0,.255),eclat=.26)
        # Les baies hautes et les croisillons qui portent la seconde charpente.
        with o.repere((s*.82,0,-.12),s*90):
            o.pave(3.88,.7,.18,'verre',0x6B6566,(0,2.8,0),eclat=.64)
            for i in range(-2,3):
                o.pave(.112,.75,.192,'bois',CHENE,(i*.923,2.754,.088),biseau=.021)
                if i < 2:
                    barre(o,(i*.923,2.84,.13),((i+1)*.923,3.47,.13),.072)
            o.pave(4.02,.12,.21,'bois',NOYER,(0,3.36,.09))
        with o.repere((s*1.756,0,-.12),90*s):
            for x in (-1.76,0,1.76):
                # Contreforts en assises décalées, talus plus prononcé au pied.
                for j in range(5):
                    o.pave(.774-.055*j,.411,.968-.066*j,'moellon',g.choice(PIERRE),
                           (x,j*.38-.095,.523-.042*j),biseau=.046,evase=.94)
                o.pave(.594,.157,.725,'taille',IVOIRE,(x,1.797,.345))
            for x in (-.88,.88):
                o.pave(1.455,.552,.108,'planche',CHENE,(x,.136,.478))
                tas(o,(x,.617,.152),1.228)
                o.pave(.125,.852,.129,'bois',CHENE,(x,.982,.248))
            o.pave(4.25,.154,.18,'bois_sombre',CHENE,(0,1.796,.294))
            o.pave(4.15,.112,.2,'bois_sombre',NOYER,(0,.58,.491))
        # Massifs de façade et lanternes au point d'attache historique.
        for j in range(5):
            o.pave(.974-.07*j,.432,.764-.051*j,'moellon',g.choice(PIERRE),
                   (s*1.54,.413*j-.1,1.871-j*.036),biseau=.055,evase=.92)
        barre(o,(s*1.49,1.768,2.096),(s*1.1,1.64,2.62),.049,FER,'fer')
        o.lanterne((s*1.1,1.64,2.62),1.31)
        o.foyers[-1][1] -= .39  # centre de la flamme sous le point de suspension
        for j in range(9):
            o.feuillage(.169,.185,.184,11,.219,g.choice([0x719538,0x8F9924,0xAAB536]),0,
                        (s*(2.38+.096*cos(2*j)),.216*j,1.992-.017*j))
        o.roche(.623,.243,.387,8,1,PIERRE[1],(s*1.48,.04,-2.171))
    with o.repere((0,0,-.115)):
        couverture(o,.84,2.72,2.848,1.84,4.35,5,10,1.09)
        couverture(o,0,1.205,3.958,3.37,4.274,3,10,1.08)
    for s in COTES:
        o.tournage([(.07,0),(.119,.084),(0,.265)],'or',OR,7,(0,4.225,-.115+s*2.1))
    charroi(o)
    for j,(x,z) in enumerate([(2.639,2.16),(2.97,1.714),(3.038,2.293)]):
        o.sac((x,0,z),.723,0xE8C49A,j*36)
    for x,z in [(-2.41,1.15),(-2.45,-1.14),(2.543,-1.344),(-1.25,-2.132),(1.241,-2.168)]:
        o.buisson((x,.022,z),.388)
    finir(o, mousse=.28, ao=.73)


def cuve(o, at, teinte):
    """Le bord inférieur du chaudron et ses deux anses de bronze."""
    with o.repere(at):
        o.tournage([(.334,.015),(.47,.106),(.49,.42),(.442,.611),(.356,.624)],
                   'planche',0xE5B97C,14)
        for h in (.12,.466,.586):
            r = .482 if h < .5 else .448
            o.tournage([(r-.03,h),(r+.026,h),(r+.026,h+.062),(r-.034,h+.062)],
                       'fer',FER,14)
        for s in COTES:
            o.tube([(s*.42,.4,0),(s*.54,.419,0),(s*.54,.59,0),(s*.42,.565,0)],.03,'or',LAITON,5)
        o.bassin(.421,(0,.598,0),teinte,n=18,eclat=.164)
        o.tournage([(.26,.606),(.302,.609),(.34,.606)],'uni',teinte,11,eclat=.325,arc=130)
        barre(o,(-.066,.563,-.198),(-.274,.892,-.316),.032,CHENE)


def devidoir(o):
    """Grande roue à fuseaux. Les rayons se dédoublent en ogives et portent le fil enroulé."""
    with o.repere((1.772,1.643,1.395),12):
        for s in COTES:
            barre(o,(.71*s,-1.72,0),(0,.117,0),.122,NOYER)
            o.pave(.45,.243,.634,'taille',PIERRE[1],(.69*s,-1.676,0))
        o.tournage([(1.147,-.13),(1.277,-.13),(1.277,.13),(1.147,.13),(1.147,-.13)],
                   'bois_sombre',CHENE,32,tour=(90,0,0))
        for r in (1.115,1.267):
            o.tournage([(r,-.15),(r+.06,-.15),(r+.06,.158),(r,.158),(r,-.15)],
                       'or',OR,32,tour=(90,0,0),eclat=.14)
        for i in range(10):
            with o.repere(tour=(0,0,36*i)):
                o.tournage([(.093,.147),(.06,.342),(.093,.556),(.06,.764),(.071,1.177)],
                           'bois',CHENE,6,(0,.0,.089))
                for s in COTES:
                    o.tube([(0,.655,.129),(.135*s,.932,.129),(.376*s,1.087,.129)],
                           [.042,.029,.046],'or',OR,5,eclat=.185)
                o.cylindre(.062,.058,'or',LAITON,n=7,at=(0,1.21,.13),tour=(90,0,0))
        o.tournage([(0,-.366),(.173,-.364),(.16,.02),(.291,.053),(.285,.24),(.177,.314),
                    (.184,.372),(0,.46)],'or',OR,14,tour=(90,0,0),eclat=.145)
        o.tournage([(.23,.25),(.29,.22),(.294,.286),(.235,.286)],'fer',FER,14,tour=(90,0,0))


def sechoir(o):
    """Les écheveaux tournent sur une perche, resserrés à mi-hauteur par une torsade."""
    with o.repere((.038,0,2.376),-9):
        for s in COTES:
            x = s*1.087
            for t in COTES:
                barre(o,(x,.01,.387*t),(x,1.447,0),.067,NOYER)
            o.tournage([(.095,1.322),(.063,1.466),(.104,1.59),(0,1.758)],'or',OR,6,(x,0,0))
        barre(o,(-1.254,1.412,0),(1.254,1.412,0),.064)
        for j,ton in enumerate([0xF9A52C,0xFFDE65,0xFFC23D,0xFCAC35,0xFADD61]):
            h = .947+.134*sin(j*2.41)
            def echarpe(u,v):
                a = v*2*pi
                x = .398*(j-2)+.348*(u-.5)*(.902+.098*cos(4*a))+.055*sin(2*a+.67*j)
                z = (.153+.023*cos(12*u+2*a))*sin(a)
                y = 1.54-.5*h*(1-cos(a))-.072*sin(pi*u)*v*(1-v)
                return x,y,z
            o.nappe(echarpe,'etoffe',ton,6,12,lu=.31,lv=2*h,eclat=.164)
            for u in (0,1):
                o.tube([echarpe(u,i/12) for i in range(13)],.021,'or',OR,4,eclat=.16)


def fuseau(o):
    """L'escalier à vis du maître fileur et sa couverture à trois jupes."""
    with o.repere((-2,0,-.629)):
        o.tournage([(1.094,-.17),(1.105,.204),(.942,.327),(.922,2.219),(.993,2.442),
                    (1.055,2.79),(1.028,3.043)],'moellon',0xC1C0B6,12,tour=15,vif=10)
        for y,r in ((.156,1.08),(2.166,.961),(2.847,1.046)):
            o.tournage([(r-.06,y),(r+.047,y+.038),(r+.047,y+.164),(r-.052,y+.181)],
                       'taille',IVOIRE,12,tour=15,vif=13)
        o.porte(.85,1.5,(0,.13,.929),teinte=0xDCB373,teinte_cadre=IVOIRE,marches=1)
        for j in range(12):
            with o.repere(tour=j*30):
                o.pave(.171,.325,.22,'taille',PIERRE[j%5],(0,2.434,.975))
                if j%2:
                    o.pave(.171,.361,.093,'verre',0x6C6A76,(0,2.473,.985),eclat=.885)
                if j in (2,6,8):
                    o.fenetre(.313,.852,(0,.923,.943))
                if j in (1,4,7,10):
                    o.banniere(.375,.873,(0,2.317,1.022),teinte=0xB32D22,vent=.26)
        for j,(r,h,r2) in enumerate([(1.297,2.916,.763),(.948,3.393,.455),(.576,3.835,.05)]):
            o.tournage([(r-.35,h-.055),(r,h),(.744*r+.256*r2,h+.095),(r2,h+.59)],
                       'ardoise',.979,16,vif=20)
            o.tournage([(r-.081,h-.068),(r+.028,h-.036),(r,h+.034),(r-.09,h+.043)],
                       'or',LAITON,16)
        o.tournage([(.08,4.225),(.06,4.405),(.148,4.523),(.063,4.634),(0,4.969)],'or',OR,8,
                   eclat=.204)


def verriere(o):
    """Serre vitrée en saillie sur la cour des teintures, petits bois et croisillons."""
    with o.repere((.932,0,.18)):
        o.pave(3.998,.474,.97,'moellon',PIERRE[4],(0,-.116,.406))
        o.pave(4.004,1.318,.92,'verre',0x6A777F,(0,.326,.414),eclat=.52)
        o.nappe(lambda u,v: ((u-.5)*4.022,2.39-.77*v,.91*v),'verre',0x91ABBA,8,2,
                lu=3.6,lv=1.54,eclat=.51)
        for j in range(8):
            x = (j-3.5)*.569
            o.pave(.081,1.461,.091,'bois',CHENE,(x,.259,.9),biseau=.013)
            barre(o,(x,1.61,.919),(x,2.4,0),.056,LAITON,'or')
        for y in (.336,.886,1.612):
            o.pave(4.11,.093,.124,'bois',CHENE,(0,y,.9),biseau=.015)


def filature():
    """La cour en équerre ouvre le passage entre le rouet et les cuves du teinturier."""
    o = ouvrage('granit-atelier-fildor')
    o.dalles(3.08,1.827,(0,0,.973),nombre=24)
    with o.repere((.532,0,-.944)):
        o.pave(4.866,.488,2.538,'moellon',PIERRE[2],(0,-.186,0))
        o.pave(4.786,2.456,2.33,'moellon',0xC7C5C0,(0,.193,0))
        o.pave(4.923,.174,2.438,'taille',IVOIRE,(0,2.172,0))
        for x in (-1.297,.063,1.421):
            o.fenetre(.546,1.149,(x,.725,-1.179),180)
        with o.repere(tour=90):
            couverture(o,0,1.446,3.992,2.313,4.593,5,11,1.023)
        # Pignon à redents sur le mur de la verrière.
        with o.repere((2.39,0,0),90):
            o.prisme([(-1.395,2.228),(1.395,2.228),(1.395,2.711),(0,4.446),(-1.395,2.711)],
                     .366,'moellon',0xCBC9BE)
            for s in COTES:
                for j in range(4):
                    x,y = s*(1.255-.356*j), 2.734+.474*j
                    o.pave(.358,.646,.397,'moellon',PIERRE[j],(x,y-.53,0),biseau=.032)
                    o.pave(.435,.126,.463,'taille',IVOIRE,(x,y+.105,0),biseau=.023)
                o.pave(.422,2.65,.514,'moellon',PIERRE[0],(s*1.197,-.064,.054),evase=.715)
                o.fenetre(.488,1.007,(s*.446,.831,.037))
                o.banniere(.473,1.266,(s*1.219,2.581,.333),teinte=0xB73724,vent=.182)
            o.fenetre(.6,1.035,(0,2.497,.193),teinte=IVOIRE)
            o.tournage([(.193,4.343),(.069,4.47),(.127,4.575),(0,4.924)],'or',OR,7)
    fuseau(o)
    verriere(o)
    devidoir(o)
    sechoir(o)
    for p,c in [((-3.012,0,1.124),0xC22330),((-2.46,0,2.273),0xFDB42A),((-1.763,0,1.409),0x3F6CA6)]:
        cuve(o,p,c)
    for x,z in [(-3.011,-1.528),(-2.273,-1.931),(2.705,-2.138),(3.348,-1.041),(3.237,.543)]:
        o.buisson((x,.021,z),.345)
    finir(o,mousse=.214,ao=.794)


if __name__ == '__main__':
    halle()
    filature()
