"""Volumes du Forez. Axes Three, centimètres d'atelier, Y haut, Z avant.
Écrit directement le sous-ensemble glTF 2 nécessaire aux trois squelettes.
Les tons sont des encres sRGB, le format les transporte en lumière linéaire.
"""
import json, struct
from scipy.spatial import cKDTree
from math import pi, sin, cos
from pathlib import Path
import numpy as np

RACINE = Path(__file__).resolve().parents[2]
SORTIE = RACINE/'apps/client/public/modeles/refonte'
TAU = 2*pi
V = lambda a: np.asarray(a, dtype=float)
def unit(a):
    return a/max(np.linalg.norm(a),1e-9)
def rgb(c):
    return V(list(bytes.fromhex(c))) if isinstance(c,str) else V(c)
def ton(c,f):
    return rgb(c)*f

# carreau de l'atlas, rugosité, fraction métallique, livrée, lueur
laine=(0,.91,0,0,0)
cuir=(1,.57,.02,0,0)
acier=(2,.33,.64,0,0)
orfin=(3,.39,.57,0,0)
ecaille=(4,.46,.47,0,0)
fer=(5,.44,.48,0,0)
bois=(6,.74,0,0,0)
peau=(7,.73,0,0,0)
pelage=(8,.97,0,0,0)
crin=(9,.78,.03,0,0)
soie=(10,.85,0,1,0)
brode=(11,.85,0,0,0)
losange=(12,.53,.08,0,0)
oeil=(13,.28,.03,0,.35)
barbe=(14,.93,0,0,0)
cotte=(15,.43,.53,0,0)

class Forme:
    def __init__(self):
        self.os={}
        self.pts=[]; self.uv=[]; self.teintes=[]; self.fini=[]; self.faces=[]
        self.joints=[]; self.weights=[]; self.raccords=[]
        self.lier('racine',(0,0,0),None)
    def lier(self,nom,p,parent='racine'):
        self.os[nom]=(V(p),parent,len(self.os))
        return nom
    def sommet(self,p,uv,teinte,mat,os):
        self.pts.append(p)
        i,*fin=mat
        self.fini.append(fin)
        self.uv.append(((i%4+.02+.96*uv[0])/4,(i//4+.02+.96*uv[1])/4))
        self.teintes.append(rgb(teinte))
        if isinstance(os,str): os=(os,os,0)
        a,b,t=os
        self.joints.append((self.os[a][2],self.os[b][2],0,0))
        k=round(t*255)
        self.weights.append((255-k,k,0,0))
        return len(self.pts)-1
    def grille(self,n,m,sommet,boucle=False):
        """n × m carreaux. Les coutures UV partagent leurs normales."""
        for j in range(m+1):
            for i in range(n+1):
                a=sommet(i,j)
                if i and j:
                    b=a-n-1
                    self.faces.extend(((b-1,b,a),(b-1,a,a-1)))
            if boucle: self.raccords.append((a-n,a))
    def fuseau(self,anneaux,c,mat,os,n=12,plis=0,mod=None):
        """Sections horizontales successives (y, rayon X, rayon Z, centre X, centre Z [,lavis])."""
        def point(i,j):
            u=i/n; v=j/(len(anneaux)-1)
            y,rx,rz,x,z,*ombre=anneaux[j]
            a=TAU*(u-.5)
            pl=sin(7*a+v*1.6)*.62+sin(11*a-v*2.5)*.38
            k=1+plis*pl
            p=V((x+rx*sin(a)*k,y,z+rz*cos(a)*k))
            couleur=ton(c,(ombre[0] if ombre else 1)*(1+plis*pl*1.4))
            if mod: p,couleur=mod(p,a,v,couleur)
            return self.sommet(p,(u,1-v),couleur,mat,os(v) if callable(os) else os)
        self.grille(n,len(anneaux)-1,point,True)
    def boule(self,p,r,c,mat,os,n=9,m=6,mod=None):
        x,y,z=p; rx,ry,rz=r
        t=np.linspace(-pi/2,pi/2,m+1)
        self.fuseau([(y+ry*sin(a),rx*cos(a),rz*cos(a),x,z,.91+.09*sin(a)) for a in t],c,mat,os,n,mod=mod)
    def filet(self,pts,r,c,mat,os,n=6,aplati=1,axe=None):
        """Tube à sections elliptiques transportées le long de la ligne."""
        pts=V(pts)
        if np.isscalar(r): r=[r]*len(pts)
        rep=[]
        for i,p in enumerate(pts):
            d=unit(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)])
            if i==0:
                x=V(axe) if axe is not None else V((1,0,0) if abs(d[0])<.91 else (0,0,1))
            z=unit(np.cross(x,d)); x=unit(np.cross(d,z))
            rep.append((x,z))
        def point(i,j):
            u=i/n; v=j/(len(pts)-1)
            x,z=rep[j]; a=u*TAU
            p=pts[j]+r[j]*(x*sin(a)+z*cos(a)*aplati)
            return self.sommet(p,(u,1-v),ton(c,.94+.06*sin(a)),mat,os(v) if callable(os) else os)
        self.grille(n,len(pts)-1,point,True)
    def trait(self,a,b,r,c,mat,os,n=6,**kw):
        self.filet([a,b],r,c,mat,os,n,**kw)
    def ruban(self,points,c,mat,os):
        def point(i,j):
            v=j/(len(points)-1)
            return self.sommet(points[j][i],(i,v),c,mat,os(v) if callable(os) else os)
        self.grille(1,len(points)-1,point)
    def glb(self,nom):
        pts=V(self.pts)*.01
        faces=np.array(self.faces)
        normales=np.zeros_like(pts)
        a,b,c=pts[faces.T]
        N=np.cross(b-a,c-a)
        N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-11)
        for j in faces.T: np.add.at(normales,j,N)
        for i,j in self.raccords: normales[i]=normales[j]=normales[i]+normales[j]
        l=np.linalg.norm(normales,axis=1)
        normales[l<1e-8]=[0,1,0]
        normales/=np.linalg.norm(normales,axis=1,keepdims=True)
        assert len(pts)<65536 and np.isfinite(pts).all()
        data=bytearray(); vues=[]; acces=[]
        def segment(arr,t,genre,normalise=False,borne=False):
            while len(data)%4: data.append(0)
            d=np.asarray(arr, dtype={5121:'u1',5123:'<u2',5126:'<f4'}[t])
            vues.append(dict(buffer=0,byteOffset=len(data),byteLength=d.nbytes))
            data.extend(d.tobytes())
            q=dict(bufferView=len(vues)-1,count=len(d),componentType=t,type=genre)
            if normalise: q['normalized']=True
            if borne: q.update(min=d.min(axis=0).tolist(),max=d.max(axis=0).tolist())
            acces.append(q)
            return len(acces)-1
        # Occlusion courte des coutures dans la pose de repos. Approximation
        # par disques orientés, aire des triangles, atténuation à 7 cm.
        couleurs=V(self.teintes)/255
        if len(self.os)>1:
            centres=(a+b+c)/3
            aire=np.linalg.norm(np.cross(b-a,c-a),axis=1)*.5
            d,ii=cKDTree(centres).query(pts,k=64)
            liens=centres[ii]-pts[:,None,:]
            dir=liens/np.maximum(d[:,:,None],1e-5)
            cos1=np.maximum(0,(dir*normales[:,None,:]).sum(axis=2))
            cos2=np.maximum(.2,(-dir*N[ii]).sum(axis=2))
            q=aire[ii]/(aire[ii]+pi*d*d+.00004)
            occ=(cos1*cos2*q*np.exp(-d/.073)).sum(axis=1)
            w=(.52+.54*np.exp(-occ*2.9))[:,None]
            couleurs*=w*np.array([1.02,1,.985])+(1-w)*np.array([.03,.015,.06])
        col=np.clip(couleurs,0,1)
        rgba=np.column_stack((np.maximum(1,np.round((col**2.2)*255)),np.full(len(col),255)))
        attrs=dict(POSITION=segment(pts,5126,'VEC3',borne=True),NORMAL=segment(normales,5126,'VEC3'),
                   TEXCOORD_0=segment(np.round(V(self.uv)*65535),5123,'VEC2',True),
                   COLOR_0=segment(rgba,5121,'VEC4',True),_FINI=segment(np.round(V(self.fini)*255),5121,'VEC4',True),
                   JOINTS_0=segment(self.joints,5121,'VEC4'),WEIGHTS_0=segment(self.weights,5121,'VEC4',True))
        nodes=[]; inv=[]
        for name,(p,parent,i) in self.os.items():
            pos=p-(self.os[parent][0] if parent else 0)
            nodes.append(dict(name=name,translation=(pos*.01).tolist()))
            if parent: nodes[self.os[parent][2]].setdefault('children',[]).append(i)
            M=np.eye(4); M[3,:3]=-p*.01; inv.append(M)
        skin=dict(joints=list(range(len(nodes))),skeleton=0,inverseBindMatrices=segment(inv,5126,'MAT4'))
        nodes.append(dict(name=nom.stem,mesh=0,skin=0))
        primitive=dict(attributes=attrs,indices=segment(faces.ravel(),5123,'SCALAR'))
        while len(data)%4: data.append(0)
        doc=dict(asset=dict(version="2.0",generator="Forez · atelier"),scene=0,scenes=[dict(nodes=[0,len(nodes)-1])],
                 nodes=nodes,meshes=[dict(primitives=[primitive])],skins=[skin],accessors=acces,bufferViews=vues,buffers=[dict(byteLength=len(data))])
        h=json.dumps(doc,separators=(',',':')).encode()
        h+=b' '*(-len(h)%4)
        nom.write_bytes(struct.pack('<4s4I',b'glTF',2,len(h)+len(data)+28,len(h),0x4E4F534A)+h+struct.pack('<I4s',len(data),b'BIN\x00')+data)
        print(nom.name,len(faces),'triangles',len(self.os),'os',nom.stat().st_size,'octets',pts.min(0),pts.max(0))
