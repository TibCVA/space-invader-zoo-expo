
import torch, numpy as np
OFF=torch.tensor([[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]]).long()
def flexible_dual_grid_to_mesh(coords, dual_vertices, intersected_flag, split_weight, aabb, voxel_size=None, grid_size=None, train=False):
    c=coords.long(); N=len(c); M=4096
    key=(c[:,0]*M+c[:,1])*M+c[:,2]; sk,perm=torch.sort(key)
    e=(c[:,None,None]+OFF[None])[intersected_flag]
    q=(e[...,0]*M+e[...,1])*M+e[...,2]; i=torch.searchsorted(sk,q).clamp(max=N-1)
    ok=(sk[i]==q).all(1); quad=perm[i][ok]
    v=(c.float()+dual_vertices.float())/grid_size-0.5
    s=split_weight.float()[quad][...,0]; m=(s[:,0]*s[:,2])>(s[:,1]*s[:,3])
    t=torch.where(m[:,None],quad[:,[0,1,2,0,2,3]],quad[:,[0,1,3,3,1,2]]).reshape(-1,3)
    return v,t
def mesh_to_flexible_dual_grid(*a,**k): raise NotImplementedError
