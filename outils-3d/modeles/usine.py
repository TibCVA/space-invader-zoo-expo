"""Fait tourner la chaîne par petits lots, dans l'ordre de liste.txt (relue à chaque lot)."""
import os,subprocess,sys,time
S=os.path.dirname(os.path.abspath(__file__)); os.chdir(S); os.makedirs('glb',exist_ok=True); py='venv/bin/python'
rate={}
while True:
    L=[l.split('|') for l in open('liste.txt').read().split('\n') if l]
    f=[l for l in L if not os.path.exists(f'glb/{l[0]}.glb') and rate.get(l[0],0)<2]
    if not f: break
    lot=f[:4]; t=time.time()
    q=[l for l in lot if not os.path.exists(f'out/{l[0]}.vox.npz')]
    if q: subprocess.run(['nice','-n','12',py,'gen.py','out']+[f'{l[1]}={l[0]}' for l in q],env={**os.environ,'PAS':'8','PAS_STRUCTURE':'12'},stdout=open('usine-gen.log','a'),stderr=subprocess.STDOUT)
    for l in lot:
        n=l[0]
        if os.path.exists(f'out/{n}.vox.npz'):
            subprocess.run(['nice','-n','12',py,'fini.py',f'out/{n}.vox.npz',f'glb/{n}.glb','--tri',l[2],'--tex',l[3]]+l[4].split(),stdout=open('usine-fini.log','a'),stderr=subprocess.STDOUT)
        if not os.path.exists(f'glb/{n}.glb'): rate[n]=rate.get(n,0)+1; print('ECHEC',n,flush=True)
    print(time.strftime('%H:%M'),[l[0] for l in lot],f'{time.time()-t:.0f}s reste {len(f)-len(lot)}',flush=True)
print('FINI',rate)
