/* ───────────── 破壞場：兩張獨立動態 Canvas ─────────────
   scar（2048×1024）R=焦化 G=深度 B=停電；heat（1024×512）R=熱度 G=反物質熱度
   以球面角距離寫入像素，極區不變形；人口與完整度由同一批像素的變化量結算。 */
const DW=2048,DH=1024,HW=1024,HH=512;
class ScarField{
 constructor(){
  const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true}),im=x.createImageData(w,h);
   for(let i=3;i<im.data.length;i+=4)im.data[i]=255;const t=new THREE.CanvasTexture(c);t.wrapS=THREE.RepeatWrapping;t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;return{c,x,im,d:im.data,t}};
  this.scar=mk(DW,DH);this.heat=mk(HW,HH);
  this.H=new Float32Array(HW*HH);this.X=new Float32Array(HW*HH);this.hotRow=new Uint8Array(HH);this.acc=0;
  const trig=(n,f)=>[Float32Array.from({length:n},(_,i)=>Math.cos((i+.5)/n*f)),Float32Array.from({length:n},(_,i)=>Math.sin((i+.5)/n*f))];
  this.gD={w:DW,h:DH,r:trig(DH,PI),c:trig(DW,TAU)};this.gH={w:HW,h:HH,r:trig(HH,PI),c:trig(HW,TAU)};
  this.wSum=0;for(let j=0;j<DH;j++)this.wSum+=this.gD.r[1][j]*DW;
  this.pop=new Float32Array(DW*DH);this.nA=new Uint8Array(DW*DH);this.nB=new Uint8Array(DW*DH);this.clear();
 }
 // 讀回 GPU 烘焙的雜訊與人口密度（分條帶，避免一次卡住）
 loadStrip(p,s,n){const h=DH/n,y=s*h;if(!this.rb){this.rb=mapRT(DW,DH,false);this.buf=new Uint8Array(DW*h*4)}bake(this.rb,p,3,s,n);const b=this.buf;renderer.readRenderTargetPixels(this.rb,0,y,DW,h,b);let sum=0;
  for(let r=0;r<h;r++){const j=DH-1-(y+r),wt=this.gD.r[1][j];for(let i=0;i<DW;i++){const k=(r*DW+i)*4,o=j*DW+i;this.nA[o]=b[k];this.nB[o]=b[k+1];sum+=this.pop[o]=b[k+2]*wt}}return sum}
 // 離開星球時存半解析度快照；星球本體可由種子重建，只需記住差異
 _tmp(){if(!this.tc){const c=document.createElement('canvas');c.width=DW/2;c.height=DH/2;this.tc=c.getContext('2d',{willReadFrequently:true})}return this.tc}
 snapshot(){this.scar.x.putImageData(this.scar.im,0,0);const x=this._tmp();x.drawImage(this.scar.c,0,0,DW/2,DH/2);return x.getImageData(0,0,DW/2,DH/2)}
 restore(im){const x=this._tmp();x.putImageData(im,0,0);this.scar.x.drawImage(x.canvas,0,0,DW,DH);this.scar.d.set(this.scar.x.getImageData(0,0,DW,DH).data);this.scar.t.needsUpdate=true}
 clear(){for(const L of[this.scar,this.heat]){const d=L.d;for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=0;L.x.putImageData(L.im,0,0);L.t.needsUpdate=true}
  this.H.fill(0);this.X.fill(0);this.hotRow.fill(0);this.d0=DH;this.d1=-1;this.stamps=0}
 _each(g,n,R,fn){ // 走訪球冠內所有像素
  const th=Math.acos(clamp(n.y,-1,1)),u=((Math.atan2(n.z,-n.x)/TAU)+1)%1,ci=Math.round(u*g.w),s0=Math.sin(th),cR=Math.cos(Math.min(R,PI));
  const j0=Math.max(0,Math.floor((th-R)/PI*g.h)),j1=Math.min(g.h-1,Math.ceil((th+R)/PI*g.h)),[ct,st]=g.r,[cp,sp]=g.c;
  for(let j=j0;j<=j1;j++){const y=ct[j],s=st[j],den=s*s0;let c=den<1e-6?-1:(cR-y*n.y)/den;if(c>=1)continue;
   const hw=c<=-1?g.w/2:Math.min(g.w/2,Math.acos(c)/TAU*g.w+1)|0,full=hw>=g.w/2;
   for(let i=-hw;i<(full?hw:hw+1);i++){const x=(ci+i+g.w)%g.w;fn(j*g.w+x,j,-cp[x]*s-n.x,y-n.y,sp[x]*s-n.z,x)}}
  return[j0,j1]}
 stamp(n,o){
  const{r,depth=.6,scorch=1,heat=1,exo=0,jag=.5,rays=0,rayLen=0,dark=1.8,axis=null,k=1}=o,{nA,nB,pop,popK}=this,S=this.scar.d,wt=this.gD.r[1];
  let e1,e2,tab;if(rays){e1=axis||tangent(n);e2=new V3().crossVectors(n,e1);tab=Float32Array.from({length:128},()=>0);
   for(let i=0;i<rays;i++){const c=(i+rnd(-.35,.35))/rays*128,w=rnd(1.2,3.4),a=rnd(.4,1)*rayLen;for(let q=-9;q<=9;q++){const z=(Math.round(c+q)+256)%128;tab[z]=Math.max(tab[z],a*Math.exp(-q*q/(w*w)))}}}
  const dist=(x,y,z,nz)=>{let d=x*x+y*y+z*z;if(axis){const a=x*axis.x+y*axis.y+z*axis.z;d=d-a*a+a*a/(k*k)}
   d=Math.sqrt(d)/r*(1+jag*(nz/255-.5)*1.7);if(rays){const u=x*e1.x+y*e1.y+z*e1.z,v=x*e2.x+y*e2.y+z*e2.z,p=u/(Math.abs(u)+Math.abs(v)+1e-9),a=(v<0?3+p:1-p)*32,i=a|0,f=a-i;if(d>.35)d/=1+lerp(tab[i&127],tab[(i+1)&127],f)*(d>1?1:sstep(.35,1,d))}return d};
  let sS=0,sD=0,kill=0;const reach=Math.min(PI*.98,r*Math.max(dark,1.4*(1+rayLen))*k*(1+jag*.22));
  const[a,b]=this._each(this.gD,n,reach,(i,j,x,y,z)=>{const d=dist(x,y,z,nA[i]);if(d>dark&&d>1.45)return;const q=i*4,w=wt[j];
   const s=scorch*sstep(1.42,.8,d+(nB[i]/255-.4)*.35)*255,o0=S[q];if(s>o0){S[q]=s;sS+=(S[q]-o0)*w}
   const g=depth*sstep(1.02,.25,d)*255;if(g>0){const g0=S[q+1];S[q+1]=Math.min(255,g0+g);sD+=(S[q+1]-g0)*w}
   const l=sstep(dark,dark*.62,d)*255,b0=S[q+2];if(l>b0){S[q+2]=l;kill+=(S[q+2]-b0)/255*pop[i]*popK}});
  this.d0=Math.min(this.d0,a);this.d1=Math.max(this.d1,b);
  if(heat>0){const{H,X,hotRow}=this;this._each(this.gH,n,Math.min(reach,r*1.3*(1+rayLen)*k*(1+jag*.5)),(i,j,x,y,z,cx)=>{const d=dist(x,y,z,nA[j*2*DW+cx*2]);if(d>1.12)return;
   const h=heat*sstep(1.12,.5,d);if(h>H[i])H[i]=h;if(exo){const e=exo*sstep(1.12,.4,d);if(e>X[i])X[i]=e}hotRow[j]=1})}
  this.stamps++;const N=this.wSum*255;return{area:sS/N,deep:sD/N,kill}}
 // 冷卻：指數衰減 + 線性收尾；30 Hz 更新，只處理還有熱度的列
 cool(dt){this.acc+=dt;if(this.acc>=1/30){const kH=Math.exp(-this.acc*.30),kX=Math.exp(-this.acc*.55),s=this.acc*.04,{H,X,hotRow}=this,d=this.heat.d;this.acc=0;let a=HH,b=-1;
   for(let j=0;j<HH;j++){if(!hotRow[j])continue;let m=0;for(let i=j*HW,e=i+HW,q=i*4;i<e;i++,q+=4){let h=H[i];if(h>0){h=h*kH-s;if(h<0)h=0;H[i]=h;d[q]=h*255;if(h>m)m=h;let x=X[i];if(x>0){x=x*kX-s;if(x<0)x=0;X[i]=x;d[q+1]=x*255}}else if(d[q])d[q]=d[q+1]=0}
    if(m===0)hotRow[j]=0;if(j<a)a=j;b=j}
   if(b>=0){this.heat.x.putImageData(this.heat.im,0,0,0,a,HW,b-a+1);this.heat.t.needsUpdate=true}
   else if(this.d1>=0)this.flush();
   this.odd=!this.odd;if(this.odd)this.flush()}}
 flush(){if(this.d1<0)return;this.scar.x.putImageData(this.scar.im,0,0,0,this.d0,DW,this.d1-this.d0+1);this.scar.t.needsUpdate=true;this.d0=DH;this.d1=-1}
 heatAt(n){const u=((Math.atan2(n.z,-n.x)/TAU)+1)%1,j=Math.min(HH-1,Math.acos(clamp(n.y,-1,1))/PI*HH|0);return this.H[j*HW+(u*HW|0)]}
 scarAt(n){const u=((Math.atan2(n.z,-n.x)/TAU)+1)%1,j=Math.min(DH-1,Math.acos(clamp(n.y,-1,1))/PI*DH|0),q=(j*DW+(u*DW|0))*4;return[...this.scar.d.slice(q,q+3)]}
}

