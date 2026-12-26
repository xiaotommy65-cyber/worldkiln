import numpy as np,sys
from PIL import Image
d=5.0;S=300;out=[]
t=sys.argv[1]
for f in (t+'0',t+'1'):
    B=np.fromfile(f+'.f32','f4').reshape(S,S,5);h=np.maximum(B[...,0],0)
    gy,gx=np.gradient(h,d);l=np.sqrt(1+gx**2+gy**2);sh=np.clip((.78-gx*.45-gy*.45)/l*1.1,.18,1.4);sl=np.hypot(gx,gy)
    tt=np.clip((sl-.45)/.3,0,1)[...,None];col=(np.array([.30,.40,.19])*(1-tt)+np.array([.47,.42,.36])*tt)*sh[...,None]
    w=B[...,3]>.5;col[w]=np.array([.13,.36,.58])*.95;lk=B[...,4]>0;col[lk]=[.10,.46,.62];col[B[...,1]<=0]=[.04,.13,.24]
    out.append(Image.fromarray((np.clip(col,0,1)**.8*255).astype('u1')).resize((720,720),Image.LANCZOS))
o=Image.new('RGB',(1448,720),'white');o.paste(out[0],(0,0));o.paste(out[1],(728,0));o.save(t+'.png')
