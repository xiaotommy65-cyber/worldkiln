export function analytic(base,{n,age,iters}){
 const {C,U,g}=base,T=6*n*n,{S,D,E,slot,M}=g,LV=1<<14,sq=Math.sqrt;
 const step=(a,b,x)=>{x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x)};
 const h31=c=>{let q=Math.imul(c,374761393);q=Math.imul(q^q>>>13,1274126177);return((q^q>>>16)>>>0)/4294967296};
 const H=new Float32Array(T),up=new Float32Array(T),wet=new Uint8Array(T),Z0=new Float32Array(T);let land=0;
 for(let c=0;c<T;c++){const e=C[c];if(e<=0){wet[c]=1;continue}land++;const i=step(0,.2,e),r=step(.3,.72,U[c]);up[c]=(.03+.14*i+1.9*i*r)*(.7+.6*h31(c));Z0[c]=.05*i+.02*h31(c+9);H[c]=Z0[c]+up[c]*.02}
 const rec=new Int32Array(T),ds=new Float32Array(T),ord=new Int32Array(T),nx=new Int32Array(T),head=new Int32Array(LV),st=new Uint8Array(T),A=new Float32Array(T),tau=new Float64Array(T),I=new Float64Array(T),ptr=new Int32Array(T),change=[];let mean=0,max=0;
 const nb=(c,k)=>{const m=c%M,i=m%n,j=(m/n)|0;return i>0&&j>0&&i<n-1&&j<n-1?c+D[k]:E[slot((c/M)|0,i,j)*8+k]};
 for(let it=0;it<iters;it++){let hi=0,cnt=0;for(let c=0;c<T;c++)if(H[c]>hi)hi=H[c];const sc=(LV-2)/(hi||1);head.fill(-1);st.fill(0);const put=(c,l)=>{st[c]=1;nx[c]=head[l];head[l]=c};
  for(let c=0;c<T;c++)if(wet[c]){st[c]=2;rec[c]=c;tau[c]=0;I[c]=0}
  for(let c=0;c<T;c++){if(wet[c])continue;for(let k=0;k<8;k++){const b=nb(c,k);if(wet[b]){put(c,H[c]*sc|0);rec[c]=b;break}}}
  for(let l=0;l<LV;l++)for(let c=head[l];c>=0;c=head[l]){head[l]=nx[c];ord[cnt++]=c;st[c]=2;const s=S[c%M],h=H[c];let best=0,to=rec[c],dd=s;for(let k=0;k<8;k++){const b=nb(c,k);if(st[b]===0){rec[b]=c;const v=H[b]*sc|0;put(b,v>l?v:l)}else if(st[b]===2){const d=k<4?s:s*1.41421356,v=(h-H[b])/d;if(v>best){best=v;to=b;dd=d}}}rec[c]=to;ds[c]=dd}
  for(let c=0;c<T;c++)A[c]=S[c%M]**2;for(let i=cnt-1;i>=0;i--){const c=ord[i];if(!wet[rec[c]])A[rec[c]]+=A[c]}
  let ch=0;const al=it<2?1:.6;mean=0;max=0;
  for(let i=0;i<cnt;i++){const c=ord[i],r=rec[c],v=ds[c]/(9*sq(A[c]));tau[c]=tau[r]+v;I[c]=I[r]+up[c]*v;
   // 特徵線的起點：從這裡往下游退「年紀」那麼久的地方
   let z;if(tau[c]<=age)z=I[c];else{const goal=tau[c]-age;let a=c,q=0;while(!wet[a]&&tau[a]>goal&&q++<600)a=rec[a];z=Z0[a]+I[c]-I[a]}
   const o=H[c];z=o+(z-o)*al;ch+=Math.abs(z-o);H[c]=z;mean+=z;if(z>max)max=z}
  mean/=cnt;change.push(ch/cnt);
  if(it===iters-1)for(let q=0;q<2;q++)for(let i=0;i<cnt;i++){const c=ord[i];let s=0;for(let k=0;k<4;k++)s+=H[nb(c,k)];H[c]+=(s/4-H[c])*.12}}
 return{H,mean,max,change}}
