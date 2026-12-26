"""Image détourée -> voxels texturés TRELLIS.2, par étages et par lots, sur CPU AMX.
usage: gen.py sortie image[=nom] ... ; reprend là où il s'est arrêté."""
import os, sys, time, json, gc
os.environ['SPARSE_CONV_BACKEND']='cpu'; os.environ['ATTN_BACKEND']='sdpa'
S=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[S+'/stubs',S+'/T2']
import numpy as np, torch, torch.nn.functional as F
from PIL import Image
torch.set_grad_enabled(False); torch.set_num_threads(4)
from trellis2.models import from_pretrained
from trellis2.modules.sparse import SparseTensor
P=json.load(open(S+'/w/pipeline.json'))['args']; B16=torch.bfloat16
for k in ('sparse_structure_sampler','shape_slat_sampler','tex_slat_sampler'): P[k]['params']['steps']=int(os.environ.get('PAS_STRUCTURE','12') if k[0:6]=='sparse' else os.environ.get('PAS','12'))
def norm(k): return torch.tensor(P[k]['mean'])[None],torch.tensor(P[k]['std'])[None]
def load(n):
    t=time.time(); m=None
    import torch.nn.init as I
    for f in ('xavier_uniform_','kaiming_uniform_','normal_','uniform_','trunc_normal_','constant_','zeros_'): setattr(I,f,lambda t,*a,**k:t)
    m=from_pretrained(S+'/w/ckpts/'+n).eval(); print(f'[{n}] charge {time.time()-t:.0f}s',flush=True); return m
def demi(d):
    d.blocks.to(B16); d.dtype=B16
    for m in d.modules():
        if 'Norm' in type(m).__name__: m.float()
    return d
def prep(path):
    im=Image.open(path).convert('RGBA'); a=np.array(im)[...,3]; ys,xs=np.where(a>204)
    x0,x1,y0,y1=xs.min(),xs.max(),ys.min(),ys.max(); cx,cy=(x0+x1)/2,(y0+y1)/2; s=max(x1-x0,y1-y0)*1.04
    im=im.crop((int(cx-s/2),int(cy-s/2),int(cx+s/2),int(cy+s/2)))
    o=np.array(im).astype(np.float32)/255; return Image.fromarray((o[...,:3]*o[...,3:]*255).astype(np.uint8))
def euler(model,noise,cond,p,tag,suivi=None,**kw):
    """Euler à guidage par intervalle, identique à FlowEulerGuidanceIntervalSampler."""
    n=p['steps']; r=p['rescale_t']; ts=np.linspace(1,0,n+1); ts=r*ts/(1+(r-1)*ts); g=p['guidance_strength']; gr=p['guidance_rescale']; lo,hi=p['guidance_interval']; sm=1e-5
    x=noise; sparse=isinstance(x,SparseTensor); get=(lambda y:y.feats) if sparse else (lambda y:y)
    neg=torch.zeros_like(cond); t0=time.time()
    for a,b in zip(ts[:-1],ts[1:]):
        t=torch.tensor([1000*a],dtype=torch.float32); v=get(model(x,t,cond,**kw)).float()
        if g!=1 and lo<=a<=hi:
            vn=get(model(x,t,neg,**kw)).float(); c=v; v=g*c+(1-g)*vn
            if gr>0:
                X=get(x); f=lambda q:(1-sm)*X-(sm+(1-sm)*a)*q; xp,xc=f(c),f(v)
                if sparse: sp,sc=xp.std(),xc.std()
                else:
                    d=list(range(1,X.ndim)); sp,sc=xp.std(d,keepdim=True),xc.std(d,keepdim=True)
                x0=gr*xc*(sp/sc)+(1-gr)*xc; v=((1-sm)*X-x0)/(sm+(1-sm)*a)
        if suivi and suivi(b,(1-sm)*get(x)-(sm+(1-sm)*a)*v): print(f'  {tag} abandon à t={b:.2f} {time.time()-t0:.0f}s',flush=True); return None
        nx=get(x)-(a-b)*v; x=x.replace(nx) if sparse else nx
    print(f'  {tag} {time.time()-t0:.0f}s',flush=True); return x
if __name__=='__main__':
    hi='--hi' in sys.argv; av=[a for a in sys.argv[1:] if a!='--hi']
    out=av[0]; os.makedirs(out,exist_ok=True); items=[]
    for a in av[1:]:
        p,_,n=a.partition('='); items.append((n or os.path.splitext(os.path.basename(p))[0],p))
    res=1024 if hi else 512
    f=lambda n,e:f'{out}/{n}.{e}'; ex=os.path.exists
    todo=[i for i in items if not ex(f(i[0],'vox.npz'))]; print(len(todo),'à faire',flush=True)
    if not todo: sys.exit()
    # 1. conditionnement DINOv3
    need=[i for i in todo if not ex(f(i[0],'cond.pt'))]
    if need:
        import timm; from safetensors.torch import load_file
        d=timm.create_model('vit_large_patch16_dinov3',pretrained=False,num_classes=0,dynamic_img_size=True); r=d.load_state_dict(load_file(S+'/w/dinov3.safetensors'),strict=False); print('dino',r,flush=True); d.eval()
        mu=torch.tensor([.485,.456,.406])[None,:,None,None]; sd=torch.tensor([.229,.224,.225])[None,:,None,None]
        for n,p in need:
            im=prep(p); im.save(f(n,'prep.png')); c={}
            for R in ([512,1024] if hi else [512]):
                x=(torch.from_numpy(np.array(im.resize((R,R),Image.LANCZOS))).permute(2,0,1)[None].float()/255-mu)/sd
                h,rope=d._pos_embed(d.patch_embed(x)); h=d.norm_pre(h)
                for b in d.blocks: h=b(h,rope=rope)
                c[R]=F.layer_norm(h,h.shape[-1:])
            torch.save(c,f(n,'cond.pt'))
        del d; gc.collect()
    # 2. structure
    need=[i for i in todo if not ex(f(i[0],'co.pt'))]
    if need:
        m=load('ss_flow_img_dit_1_3B_64_bf16'); dec=load('ss_dec_conv3d_16l8_fp16'); dec.float(); dec.dtype=torch.float32
        from sil import note
        voxels=lambda z:torch.argwhere(F.max_pool3d((dec(z.float())>0).float(),2,2)>.5)[:,[0,2,3,4]].int()
        for n,p in need:
            c=torch.load(f(n,'cond.pt'))[512]; mieux=(0,None)
            for g in (42,7,3):
                torch.manual_seed(g); tr=[]; top=[0,None]
                def suivi(t,x0):
                    # la forme est souvent juste à mi-parcours puis s'aplatit : on retient la meilleure étape
                    if t>.93: return False
                    co=voxels(x0); k=note(co,f(n,'prep.png'))[0] if len(co)>50 else 0; tr.append((round(float(t),2),k,len(co)))
                    if k>=top[0]: top[:]=[k,co]
                    return (t<.8 and k<top[0]-.07) or (t<.72 and top[0]<.6)
                z=euler(m,torch.randn(1,8,16,16,16),c,P['sparse_structure_sampler']['params'],f'{n} structure g{g}',suivi)
                if z is not None:
                    co=voxels(z); k=note(co,f(n,'prep.png'))[0]; tr.append((0,k,len(co)))
                    if k>=top[0]-.03: top[:]=[k,co]
                print('   ',n,'g',g,'retenu',top[0],0 if top[1] is None else len(top[1]),tr,flush=True)
                if top[0]>mieux[0]: mieux=tuple(top)
                if mieux[0]>=.69: break
            if mieux[0]>=.66: torch.save(mieux[1],f(n,'co.pt'))
            else: print('   REJET',n,mieux[0],flush=True)
        del m,dec; gc.collect()
    todo=[i for i in todo if ex(f(i[0],'co.pt'))]
    if not todo: sys.exit()
    mu,sd=norm('shape_slat_normalization'); tm,ts=norm('tex_slat_normalization')
    need=[i for i in todo if not ex(f(i[0],'sh.pt'))]
    if need:
        m=load('slat_flow_img2shape_dit_1_3B_512_bf16')
        for n,p in need:
            torch.manual_seed(42); co=torch.load(f(n,'co.pt')); c=torch.load(f(n,'cond.pt'))[512]
            z=euler(m,SparseTensor(feats=torch.randn(len(co),32),coords=co),c,P['shape_slat_sampler']['params'],n+' forme'); torch.save((co,z.feats),f(n,'sh.pt'))
        del m; gc.collect()
    if hi:
        need=[i for i in todo if not ex(f(i[0],'sh1024.pt'))]
        if need:
            dec=load('shape_dec_next_dc_f16c32_fp16'); demi(dec); cs={}
            for n,p in need:
                co,z=torch.load(f(n,'sh.pt')); h=dec.upsample(SparseTensor(feats=z*sd+mu,coords=co),upsample_times=4)
                q=torch.cat([h[:,:1],((h[:,1:]+.5)/512*64).int()],1).unique(dim=0); cs[n]=q; print('   jetons 1024',n,len(q),flush=True)
            del dec; gc.collect(); m=load('slat_flow_img2shape_dit_1_3B_1024_bf16')
            for n,p in need:
                torch.manual_seed(42); co=cs[n]; c=torch.load(f(n,'cond.pt'))[1024]
                z=euler(m,SparseTensor(feats=torch.randn(len(co),32),coords=co),c,P['shape_slat_sampler']['params'],n+' forme 1024'); torch.save((co,z.feats),f(n,'sh1024.pt'))
            del m; gc.collect()
    sh='sh1024.pt' if hi else 'sh.pt'; tx='tx1024.pt' if hi else 'tx.pt'
    need=[i for i in todo if not ex(f(i[0],tx))]
    if need:
        m=load(f'slat_flow_imgshape2tex_dit_1_3B_{res}_bf16')
        for n,p in need:
            torch.manual_seed(42); co,z=torch.load(f(n,sh)); c=torch.load(f(n,'cond.pt'))[res]; s=SparseTensor(feats=z,coords=co)
            t=euler(m,s.replace(torch.randn(len(co),32)),c,P['tex_slat_sampler']['params'],n+' texture',concat_cond=s); torch.save(t.feats,f(n,tx))
        del m; gc.collect()
    dg=load('shape_dec_next_dc_f16c32_fp16'); dt=load('tex_dec_next_dc_f16c32_fp16')
    demi(dg); demi(dt)
    dg.set_resolution(res)
    for n,p in todo:
        t0=time.time(); co,z=torch.load(f(n,sh)); t=torch.load(f(n,tx))
        mesh,subs=dg(SparseTensor(feats=z*sd+mu,coords=co),return_subs=True); v,fc=mesh[0].vertices,mesh[0].faces
        a=dt(SparseTensor(feats=t*ts+tm,coords=co),guide_subs=subs); at=(a.feats.float()*.5+.5).clamp(0,1)
        np.savez(f(n,'vox.npz'),v=v.float().numpy(),f=fc.int().numpy(),c=a.coords[:,1:].short().numpy(),a=(at*255).byte().numpy(),res=res)
        print(f'  {n} décodé {time.time()-t0:.0f}s sommets {len(v)} faces {len(fc)}',flush=True)
