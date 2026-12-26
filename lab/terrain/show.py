import numpy as np,json,sys
from PIL import Image
d=json.load(open('z.json'));out=[]
for k in range(4):
    B=np.fromfile(f'z{k}.f32','f4').reshape(512,512,4);h=np.maximum(B[...,0],0);c=B[...,1];a=B[...,2]
    gy,gx=np.gradient(h,d[k]);l=np.sqrt(1+gx**2+gy**2);sh=np.clip((.72-gx*.6-gy*.6)/l*1.15,.05,1.35);sl=np.hypot(gx,gy)
    g=np.array([.30,.38,.20]);r=np.array([.42,.37,.32]);t=np.clip((sl-.35)/.35,0,1)[...,None]
    col=(g*(1-t)+r*t);s=np.clip((h-900)/300,0,1)[...,None]*(1-t*.6);col=col*(1-s)+np.array([.9,.92,.95])*s
    col=col*sh[...,None]
    w=.0055*np.sqrt(np.maximum(a,0));riv=((B[...,3]>.5)&(d[k]<50)&(k>1) | (a>(4e5 if k==1 else 4e7))&(k<2))&(c>0);col[riv]=[.13,.34,.55];col[c<=0]=[.04,.13,.24]
    out.append((np.clip(col,0,1)**.8*255).astype('u1'))
Image.fromarray(np.vstack([np.hstack(out[:2]),np.hstack(out[2:])])).save(sys.argv[1] if len(sys.argv)>1 else 'zoom.png')
