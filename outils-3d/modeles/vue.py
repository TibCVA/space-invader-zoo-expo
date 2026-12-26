"""Contrôle rapide d'un .vox.npz : quatre vues ombrées, par lancer de rayons."""
import sys, numpy as np, trimesh
from scipy.spatial import cKDTree
from PIL import Image
from trimesh.ray.ray_pyembree import RayMeshIntersector
def rendu(v,f,col,azs=(0,90,180,270),el=25,R=420):
    m=trimesh.Trimesh(v,f,process=False); I=RayMeshIntersector(m); out=[]
    c=(v.min(0)+v.max(0))/2; r=np.linalg.norm(v.max(0)-v.min(0))/2*1.02
    for az in azs:
        a,e=np.radians(az),np.radians(el); d=np.array([np.cos(e)*np.sin(a),-np.cos(e)*np.cos(a),np.sin(e)])
        rt=np.cross([0,0,1],d); rt/=np.linalg.norm(rt); up=np.cross(d,rt)
        g=np.linspace(-1,1,R)*r; X,Y=np.meshgrid(g,-g); o=c+d*3+X[...,None]*rt+Y[...,None]*up; o=o.reshape(-1,3); D=np.tile(-d,(len(o),1))
        loc,ri,ti=I.intersects_location(o,D,multiple_hits=False); n=m.face_normals[ti]; n=n*np.sign((n@d))[:,None]
        L=np.array([.4,-.5,.75]); L/=np.linalg.norm(L); sh=.45+.65*np.clip(n@L,0,1)
        im=np.full((R*R,3),70.); im[ri]=np.clip(col(loc,ti)*sh[:,None],0,255); out.append(im.reshape(R,R,3))
    return np.concatenate(out,1).astype(np.uint8)
if __name__=='__main__':
    for p in sys.argv[1:]:
        z=np.load(p); v,f=z['v'],z['f']; T=cKDTree((z['c']+.5)/int(z['res'])-.5); A=z['a'].astype(float)
        col=lambda q,t:A[T.query(q,k=1,workers=4)[1],:3]
        Image.fromarray(rendu(v,f,col)).save(p.replace('.vox.npz','.vue.png'))
