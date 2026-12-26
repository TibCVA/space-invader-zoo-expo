"""vox.npz -> GLB de jeu : coque visible, décimation, dépliage, cuisson couleur/normale/ORM.
usage: fini.py nom entree.vox.npz sortie.glb --tri 8000 --tex 1024 [--lueur] [--sol]"""
import sys, argparse, io, time, json
import numpy as np, trimesh, xatlas, fast_simplification, numba as nb
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image, ImageFilter
from trimesh.ray.ray_pyembree import RayMeshIntersector
import pygltflib as G

def sphere(n,seed=0):
    i=np.arange(n)+.5; ph=np.arccos(1-2*i/n); th=np.pi*(1+5**.5)*i
    return np.stack([np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)],1)
def visibles(v,f,nd=80,R=420,bas=-.55):
    I=RayMeshIntersector(trimesh.Trimesh(v,f,process=False)); c=(v.min(0)+v.max(0))/2; r=np.linalg.norm(v-c,axis=1).max()*1.01
    vu=np.zeros(len(f),bool); g=(np.arange(R)+.5)/R*2-1; X,Y=np.meshgrid(g,g); k=(X**2+Y**2)<1; X,Y=X[k]*r,Y[k]*r
    for d in sphere(nd):
        if d[2]<bas: continue
        a=np.cross(d,[0,0,1] if abs(d[2])<.9 else [1,0,0]); a/=np.linalg.norm(a); b=np.cross(d,a)
        t=I.intersects_first(c+d*r*2+X[:,None]*a+Y[:,None]*b,np.tile(-d,(len(X),1))); vu[t[t>=0]]=True
    return vu
def compose(v,f):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]]]); n,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),len(v))),directed=False); return n,l
def compacte(v,f):
    u,i=np.unique(f,return_inverse=True); return v[u],i.reshape(-1,3)
def normales(v,f):
    n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); o=np.zeros_like(v)
    for k in range(3): np.add.at(o,f[:,k],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-12)
@nb.njit(cache=True)
def raster(uv,f,T):
    tri=np.full((T,T),-1,np.int32); bar=np.zeros((T,T,3),np.float32)
    for t in range(len(f)):
        a=uv[f[t,0]]*T; b=uv[f[t,1]]*T; c=uv[f[t,2]]*T
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-12: continue
        x0=max(0,int(min(a[0],b[0],c[0])-1)); x1=min(T-1,int(max(a[0],b[0],c[0])+1)); y0=max(0,int(min(a[1],b[1],c[1])-1)); y1=min(T-1,int(max(a[1],b[1],c[1])+1))
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                px=x+.5; py=y+.5
                w1=((px-a[0])*(c[1]-a[1])-(c[0]-a[0])*(py-a[1]))/d; w2=((b[0]-a[0])*(py-a[1])-(px-a[0])*(b[1]-a[1]))/d; w0=1-w1-w2
                m=-.02 if tri[y,x]>=0 else -.35
                if tri[y,x]>=0 and not (w0>=0 and w1>=0 and w2>=0): continue
                if w0>=m and w1>=m and w2>=m: tri[y,x]=t; bar[y,x,0]=w0; bar[y,x,1]=w1; bar[y,x,2]=w2
    return tri,bar
def bouche(im,m,it=10):
    im=im.copy(); m=m.copy()
    for _ in range(it):
        s=np.zeros_like(im); w=np.zeros(m.shape,np.float32)
        for dy,dx in ((0,1),(0,-1),(1,0),(-1,0),(1,1),(-1,-1),(1,-1),(-1,1)):
            r=np.roll(m,(dy,dx),(0,1)); s+=np.roll(im,(dy,dx),(0,1))*r[...,None]; w+=r
        n=(~m)&(w>0); im[n]=s[n]/w[n][:,None]; m|=n
    im[~m]=im[m].mean(0); return im
def charge(p):
    z=np.load(p); v=z['v'].astype(np.float64); f=z['f']; C=(z['c']+.5)/int(z['res'])-.5; return v,f,C,z['a'].astype(np.float32)
from scipy import ndimage as nd
from skimage.measure import marching_cubes
def enveloppe(C,R=256,sig=.75,niv=.3):
    """C : centres de voxels dans [-.5,.5] ; coque extérieure fermée, sans trou."""
    P=6; g=np.zeros((R+2*P,)*3,bool); i=np.floor((C+.5)*R).astype(int)+P; g[i[:,0],i[:,1],i[:,2]]=True
    r=max(2,R//64); loin=nd.distance_transform_edt(~g); lb=nd.label(loin>r)[0]; ext=lb==lb[0,0,0]
    # l'extérieur, rogné de r pour ne pas entrer par les fentes, est rendu à sa vraie frontière
    ext=(nd.distance_transform_edt(~ext)<=r+.9)&~g; plein=~ext
    s=nd.gaussian_filter(plein.astype(np.float32),sig); v,f,_,_=marching_cubes(s,niv); return (v-P+.5)/R-.5,f[:,::-1]
def nettoie(v,f,garde=.004):
    n,l=compose(v,f); q=np.bincount(l[f[:,0]],minlength=n); vs=[]
    ok=q>=max(60,garde*len(f)); return compacte(v,f[ok[l[f[:,0]]]])
def cuit(v,f,uv,vm,hv,hf,C,A,T,ao_n=40):
    """v/uv dépliés, f ; vm : normales lissées par sommet ; hv,hf : maillage fin."""
    tri,bar=raster(uv.astype(np.float64),f.astype(np.int64),T); M=tri>=0; t=tri[M]; b=bar[M][...,None]
    P=(v[f[t]]*b).sum(1); N=(vm[f[t]]*b).sum(1); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    hn=normales(hv,hf); hc=hv[hf].mean(1); hfn=np.cross(hv[hf[:,1]]-hv[hf[:,0]],hv[hf[:,2]]-hv[hf[:,0]]); hfn/=np.maximum(np.linalg.norm(hfn,axis=1,keepdims=True),1e-12)
    I=RayMeshIntersector(trimesh.Trimesh(hv,hf,process=False)); s=np.linalg.norm(hv.max(0)-hv.min(0))
    # accroche au maillage fin le long de la normale
    Q=P.copy(); H=np.full(len(P),-1); e=s*.012
    loc,ri,ti=I.intersects_location(P+N*e,-N,multiple_hits=False)
    d=np.linalg.norm(loc-(P+N*e)[ri],axis=1); k=d<2.4*e; Q[ri[k]]=loc[k]; H[ri[k]]=ti[k]
    miss=H<0
    if miss.any(): H[miss]=cKDTree(hc).query(P[miss],workers=4)[1]; Q[miss]=hc[H[miss]]
    w=cKDTree(C); d,i=w.query(Q,k=5,workers=4); W=1/(d+s*5e-4)**2; W/=W.sum(1,keepdims=True); a=(A[i]*W[...,None]).sum(1)
    hvn=hn[hf[H]]; tv=hv[hf[H]]; # normale lissée du maillage fin
    e0,e1,e2=tv[:,1]-tv[:,0],tv[:,2]-tv[:,0],Q-tv[:,0]; d00=(e0*e0).sum(1);d01=(e0*e1).sum(1);d11=(e1*e1).sum(1);d20=(e2*e0).sum(1);d21=(e2*e1).sum(1); de=np.maximum(d00*d11-d01*d01,1e-20)
    b1=np.clip((d11*d20-d01*d21)/de,0,1); b2=np.clip((d00*d21-d01*d20)/de,0,1); b0=np.clip(1-b1-b2,0,1); HN=hvn[:,0]*b0[:,None]+hvn[:,1]*b1[:,None]+hvn[:,2]*b2[:,None]; HN/=np.maximum(np.linalg.norm(HN,axis=1,keepdims=True),1e-9)
    HN*=np.where((HN*N).sum(1)<0,-1,1)[:,None]
    # AO
    D=sphere(ao_n); occ=np.zeros(len(P),np.float32); cnt=np.zeros(len(P),np.float32); og=Q+N*s*.004
    for d in D:
        dn=N@d; m=np.where(dn>.08)[0]; h=I.intersects_first(og[m],np.tile(d,(len(m),1)))>=0
        # sol virtuel : léger assombrissement vers le bas
        occ[m]+=h*dn[m]; cnt[m]+=dn[m]
    ao=1-occ/np.maximum(cnt,1e-6)
    # repère tangent : T=+U, B=-V (convention glTF sans tangentes)
    p0,p1,p2=v[f[t,0]],v[f[t,1]],v[f[t,2]]; u0,u1,u2=uv[f[t,0]],uv[f[t,1]],uv[f[t,2]]
    x1,x2=u1[:,0]-u0[:,0],u2[:,0]-u0[:,0]; y1,y2=u1[:,1]-u0[:,1],u2[:,1]-u0[:,1]; r=x1*y2-x2*y1; r=np.where(np.abs(r)<1e-14,1e-14,r)
    dU=((p1-p0)*y2[:,None]-(p2-p0)*y1[:,None])/r[:,None]; dV=((p2-p0)*x1[:,None]-(p1-p0)*x2[:,None])/r[:,None]
    Tn=dU-N*(dU*N).sum(1,keepdims=True); Tn/=np.maximum(np.linalg.norm(Tn,axis=1,keepdims=True),1e-9); Bn=-dV; Bn-=N*(Bn*N).sum(1,keepdims=True); Bn/=np.maximum(np.linalg.norm(Bn,axis=1,keepdims=True),1e-9)
    nt=np.stack([(HN*Tn).sum(1),(HN*Bn).sum(1),np.maximum((HN*N).sum(1),.15)],1); nt/=np.linalg.norm(nt,axis=1,keepdims=True)
    im=np.zeros((T,T,3),np.float32); col=im.copy(); col[M]=a[:,:3]; nor=im.copy(); nor[M]=nt*127.5+127.5; orm=im.copy(); orm[M]=np.stack([ao*255,a[:,4],a[:,3]],1)
    return bouche(col,M),bouche(nor,M),bouche(orm,M),M
def webp(a,q,gris=False):
    b=io.BytesIO(); Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(b,'WEBP',quality=q,method=6); return b.getvalue()
def glb(path,v,n,uv,f,imgs,extra=None):
    g=G.GLTF2(); buf=bytearray(); 
    def bv(data,target=None):
        while len(buf)%4: buf.append(0)
        o=len(buf); buf.extend(data); g.bufferViews.append(G.BufferView(buffer=0,byteOffset=o,byteLength=len(data),target=target)); return len(g.bufferViews)-1
    def acc(a,ct,ty,target,mm=False):
        i=bv(a.tobytes(),target); g.accessors.append(G.Accessor(bufferView=i,componentType=ct,count=len(a) if ty!='SCALAR' else a.size,type=ty,min=a.min(0).tolist() if mm else None,max=a.max(0).tolist() if mm else None)); return len(g.accessors)-1
    P=acc(v.astype(np.float32),5126,'VEC3',34962,True); N=acc(n.astype(np.float32),5126,'VEC3',34962); U=acc(uv.astype(np.float32),5126,'VEC2',34962); I=acc(f.astype(np.uint32 if len(v)>65535 else np.uint16).reshape(-1),5125 if len(v)>65535 else 5123,'SCALAR',34963)
    tx=[]
    for name,d in imgs:
        g.images.append(G.Image(bufferView=bv(d),mimeType='image/webp',name=name)); g.textures.append(G.Texture(source=None,sampler=0,extensions={'EXT_texture_webp':{'source':len(g.images)-1}})); tx.append(len(g.textures)-1)
    g.samplers.append(G.Sampler(magFilter=9729,minFilter=9987)); m=G.Material(name='m',pbrMetallicRoughness=G.PbrMetallicRoughness(baseColorTexture=G.TextureInfo(index=tx[0]),metallicRoughnessTexture=G.TextureInfo(index=tx[2]),metallicFactor=1,roughnessFactor=1),normalTexture=G.NormalMaterialTexture(index=tx[1]),occlusionTexture=G.OcclusionTextureInfo(index=tx[2]))
    if len(tx)>3: m.emissiveTexture=G.TextureInfo(index=tx[3]); m.emissiveFactor=[1,1,1]
    g.materials.append(m); g.meshes.append(G.Mesh(primitives=[G.Primitive(attributes=G.Attributes(POSITION=P,NORMAL=N,TEXCOORD_0=U),indices=I,material=0)])); g.nodes.append(G.Node(mesh=0,name='corps',extras=extra or {})); g.scenes.append(G.Scene(nodes=[0])); g.scene=0
    g.extensionsUsed=['EXT_texture_webp']; g.extensionsRequired=['EXT_texture_webp']; g.buffers.append(G.Buffer(byteLength=len(buf))); g.set_binary_blob(bytes(buf)); g.save_binary(path)
def fabrique(src,dst,tri=8000,tex=1024,lueur=False,rot=0,sol=False,q=82,res=256):
    t0=time.time(); v,f,C,A=charge(src); n0=len(f); v,f=nettoie(v,f,.0005)
    ev,ef=enveloppe(C,res); ev,ef=nettoie(ev,ef,.0015); n1=len(ef); ef=ef if np.einsum('ij,ij->i',np.cross(ev[ef[:,0]],ev[ef[:,1]]),ev[ef[:,2]]).sum()>0 else ef[:,::-1]; ev,ef=ev.astype(np.float32),ef.astype(np.int32)
    vu=visibles(ev.astype(float),ef,70,420,-.2)
    for _ in range(7): w_=np.zeros(len(ev),bool); w_[ef[vu]]=True; vu=w_[ef].any(1)
    for _ in range(3): w_=np.zeros(len(ev),bool); w_[ef[~vu]]=True; vu&=~w_[ef].any(1)
    ev,ef=compacte(ev,ef[vu]); ev,ef=nettoie(ev,ef,.0015); ef=ef.astype(np.int32); n2=len(ef)
    for ag in (4,6,8,9):
        if len(ef)>tri*1.05: ev,ef=fast_simplification.simplify(ev,ef,target_count=tri,agg=ag)
    m=trimesh.Trimesh(ev,ef,process=True); m.merge_vertices(); m.update_faces(m.nondegenerate_faces()); m.remove_unreferenced_vertices()
    lv,lf=np.asarray(m.vertices,dtype=np.float64),np.asarray(m.faces)
    base=lv[:,2].min()
    if sol:
        n_=np.cross(lv[lf[:,1]]-lv[lf[:,0]],lv[lf[:,2]]-lv[lf[:,0]]); ar=np.linalg.norm(n_,axis=1); up=n_[:,2]/np.maximum(ar,1e-12)>.82; hz=lv[lf][...,2].mean(1)-base; Hh=lv[:,2].max()-base; k_=up&(hz<.16*Hh)
        if k_.any() and ar[k_].sum()>.02*ar.sum():
            hh,bb=np.histogram(hz[k_],24,(0,.16*Hh),weights=ar[k_]); j=int(np.argmax(hh)); top=(bb[j]+bb[j+1])/2; base+=top; lf=lf[~(lv[lf][...,2]<base+.012*Hh).all(1)]; lv,lf=compacte(lv,lf); print('  socle retiré',round(top/Hh,3),flush=True)
    # orientation des faces vers l'extérieur d'après le maillage fin
    ch=xatlas.ChartOptions(); ch.max_iterations=2; pk=xatlas.PackOptions(); pk.padding=3; pk.resolution=tex; pk.bilinear=True
    at=xatlas.Atlas(); at.add_mesh(lv.astype(np.float32),lf.astype(np.uint32)); at.generate(ch,pk); vm,fi,uv=at[0]; uv=uv.astype(np.float64); 
    if uv.max()>1.001: uv/=uv.max()
    V=lv[vm]; ln=normales(lv,lf)[vm]; f2=fi.astype(np.int64)
    c,n,o,M=cuit(V,f2,uv,ln,v,f,C,A,tex)
    R=np.array([[1,0,0],[0,0,1],[0,-1,0]],float); a=np.radians(rot); Ry=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]); K=Ry@R
    V2=V@K.T; N2=ln@K.T; b0,b1=V2.min(0),V2.max(0); V2-=np.array([(b0[0]+b1[0])/2,base,(b0[2]+b1[2])/2])
    imgs=[('couleur',webp(c,q)),('normale',webp(n,86)),('orm',webp(o,78))]
    if lueur:
        r_,g_,b_=c[...,0],c[...,1],c[...,2]; k=np.clip((r_-150)/70,0,1)*np.clip((r_-b_-85)/50,0,1)*np.clip((g_-70)/50,0,1); k2=np.clip((g_-150)/60,0,1)*np.clip((b_-140)/60,0,1)*np.clip((np.minimum(g_,b_)-r_-60)/50,0,1); k=np.maximum(k,k2); imgs.append(('lueur',webp((c*k[...,None])[::2,::2],75)))
    glb(dst,V2,N2,uv,f2,imgs,{'taille':(b1-b0).round(4).tolist()})
    print(f'{dst}: {n0}->{n1}->{n2}->{len(f2)} faces, {len(V2)} sommets, {tex}px, couverture {M.mean():.2f}, {time.time()-t0:.0f}s',flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('src'); p.add_argument('dst'); p.add_argument('--tri',type=int,default=8000); p.add_argument('--tex',type=int,default=1024); p.add_argument('--lueur',action='store_true'); p.add_argument('--rot',type=float,default=0); p.add_argument('--res',type=int,default=256); p.add_argument('--sol',action='store_true'); a=p.parse_args(); fabrique(a.src,a.dst,a.tri,a.tex,a.lueur,a.rot,a.sol,res=a.res)
