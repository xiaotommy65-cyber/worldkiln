/* 骨架續刻：第 k 層的地形 → 第 k+1 層（細 8 倍）。每一塊只看上一層的資料與座標雜湊，所以跟造訪順序無關。
   base: {n,H,C,A(公尺)} 第 0 層；單位公尺。世界座標＝第 0 層格子 (0,0) 為原點。 */
export function zoomer(base,opt={}){
 const R=8,N=128,ST=96,V=N+1,M=N/R,seed=opt.seed??7,d0=opt.d0;
 const DX=[1,0,-1,0,1,-1,-1,1],DY=[0,1,0,-1,1,1,-1,-1],DS=[1,1,1,1,Math.SQRT2,Math.SQRT2,Math.SQRT2,Math.SQRT2];
 const ih=(x,y,s)=>{let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(s+seed|0,1274126177)|0;n=Math.imul(n^n>>>13,1274126177);n=Math.imul(n^n>>>15,1103515245);return((n^n>>>16)>>>0)/4294967296};
 const vn=(x,y,s)=>{const i=Math.floor(x),j=Math.floor(y);x-=i;y-=j;x=x*x*x*(x*(x*6-15)+10);y=y*y*y*(y*(y*6-15)+10);const a=ih(i,j,s),b=ih(i+1,j,s),c=ih(i,j+1,s),d=ih(i+1,j+1,s);return a+(b-a)*x+(c+(d-c)*x-a-(b-a)*x)*y};
 const ramp=Float32Array.from({length:V},(_,i)=>{const e=Math.min(i,N-i),t=Math.min(1,Math.max(0,(e-8)/16));return t*t*(3-2*t)});
 const NP=256,rampP=Float32Array.from({length:NP+1},(_,i)=>{const e=Math.min(i,NP-i),t=Math.min(1,Math.max(0,(e-8)/16));return t*t*(3-2*t)});
 const spac=k=>d0/8**k, cache=new Map(), stats={solve:0,ms:0};
 const dents=[]; // 使用者砸出來的坑：世界座標 x,y、半徑、深
 const width=A=>.0055*Math.sqrt(A);
 // ── 讀第 k 層任一格：h 高度 c 離海 a 匯水量，合成四塊重疊的視窗
 const out={h:0,c:0,a:0,w:0};
 const at=(k,i,j)=>{
  if(k===0){const q=Math.min(base.n-1,Math.max(0,i))+Math.min(base.n-1,Math.max(0,j))*base.n;out.h=base.H[q];out.c=base.C[q];out.a=base.A[q];out.w=0;return out}
  const p=Math.floor((i-8)/ST),q=Math.floor((j-8)/ST);let h=0,c=0,a=0,wt=0,s=0;
  for(let y=q-1;y<=q;y++)for(let x=p-1;x<=p;x++){const u=i-x*ST,v=j-y*ST;if(u<=8||v<=8||u>=N-8||v>=N-8)continue;const w=ramp[u]*ramp[v];if(w<=0)continue;const t=tile(k,x,y),o=u+v*V;h+=w*t.h[o];c+=w*t.c[o];wt+=w*t.w[o];s+=w;if(t.a[o]>a)a=t.a[o]}
  out.h=h/s;out.c=c/s;out.a=a;out.w=wt/s;out.l=0;
  for(const e of dents){if(e.k!==k)continue;const u=i-e.ox,v=j-e.oy;if(u<=8||v<=8||u>=NP-8||v>=NP-8)continue;const w=rampP[u]*rampP[v],o=u+v*(NP+1);out.h+=(e.h[o]-out.h)*w;out.a=w>.5?e.a[o]:out.a;out.w=w>.5?e.w[o]:out.w;out.l=w>.5?e.l[o]:out.l}
  return out};
 const tile=(k,x,y)=>{const id=k+':'+x+':'+y;let t=cache.get(id);if(!t){t=solve(k,x,y);cache.set(id,t)}return t};
 // 重複使用的工作區
 const T=V*V,H=new Float32Array(T),Z=new Float32Array(T),C=new Float32Array(T),U=new Float32Array(T),A=new Float32Array(T),fix=new Float32Array(T),cap=new Float32Array(T),bank=new Float32Array(T),kind=new Uint8Array(T),wat=new Uint8Array(T),rec=new Int32Array(T),ds=new Float32Array(T),ord=new Int32Array(T),st=new Uint8Array(T),nx=new Int32Array(T),LV=4096,head=new Int32Array(LV);
 const Pn=M+7,PU=new Float64Array(Pn*Pn),UP=new Float32Array(T),PH=new Float64Array(Pn*Pn),PC=new Float64Array(Pn*Pn),PA=new Float64Array(Pn*Pn),PR=new Int32Array(Pn*Pn),PX=new Float64Array(Pn*Pn),PY=new Float64Array(Pn*Pn);
 const bs=[0,1,2,3,4,5,6,7].map(i=>{const t=i/8,u=1-t;return[u*u*u/6,(3*t*t*t-6*t*t+4)/6,(-3*t*t*t+3*t*t+3*t+1)/6,t*t*t/6]});
 // 由外往內淹一次：窪地補到剛好流得出去。鄰居用最低的那個當出口
 const fill=eps=>{const edge=(i,j)=>i===0||j===0||i===N||j===N;let hi=1,lo=1e9;for(let o=0;o<T;o++){if(H[o]>hi)hi=H[o];if(H[o]<lo)lo=H[o]}const sc=(LV-2)/(hi-lo||1);head.fill(-1);st.fill(0);const put=(c,l)=>{st[c]=1;nx[c]=head[l];head[l]=c};
  for(let j=0;j<V;j++)for(let i=0;i<V;i++){const o=i+j*V;if(kind[o]===2||edge(i,j)){st[o]=1;put(o,(H[o]-lo)*sc|0)}}
  for(let l=0;l<LV;l++)for(let c=head[l];c>=0;c=head[l]){head[l]=nx[c];const i=c%V,j=(c/V)|0;for(let e=0;e<8;e++){const X=i+DX[e],Y=j+DY[e];if(X<0||Y<0||X>N||Y>N)continue;const b=X+Y*V;if(st[b])continue;if(H[b]<H[c]+eps)H[b]=H[c]+eps;const v=(H[b]-lo)*sc|0;put(b,v>l?v:l)}}};
 function solve(k,tx,ty){
  // 先把上一層需要的塊準備好（會遞迴），再開始計時與使用工作區
  const px=tx*ST/R-3,py=ty*ST/R-3; // ST/R=12，整數
  for(let j=0;j<Pn;j+=Pn-1)for(let i=0;i<Pn;i+=Pn-1)at(k-1,px+i,py+j);
  for(let j=0;j<Pn;j+=5)for(let i=0;i<Pn;i+=5)at(k-1,px+i,py+j);
  for(let j=0;j<Pn;j++)for(let i=0;i<Pn;i++){const o=at(k-1,px+i,py+j),q=i+j*Pn;PH[q]=o.h;PC[q]=o.c;PA[q]=o.a}
  const t0=performance.now(),d=spac(k),D=d*R,ox=tx*ST,oy=ty*ST,Ac0=Math.max(opt.river*D*D,opt.head);
  // 上一層每一格往哪流（最陡的鄰居），以及河道中心擺在哪（座標雜湊決定，河才不會走成格子）
  for(let j=0;j<Pn;j++)for(let i=0;i<Pn;i++){const q=i+j*Pn;PX[q]=(i-3+(ih(px+i,py+j,k*9+1)-.5)*.62)*R;PY[q]=(j-3+(ih(px+i,py+j,k*9+2)-.5)*.62)*R;PR[q]=-1;
   if(i<1||j<1||i>=Pn-1||j>=Pn-1)continue;let b=0;for(let e=0;e<8;e++){const s=(PH[q]-PH[q+DX[e]+DY[e]*Pn])/DS[e];if(s>b){b=s;PR[q]=q+DX[e]+DY[e]*Pn}}
   if(PA[q]>=Ac0){let a=PA[q]*.5;for(let e=0;e<8;e++){const r=q+DX[e]+DY[e]*Pn;if(PH[r]<PH[q]&&PC[q]>0){const g=PC[r]<=0?1e30:PA[r];if(g>a){a=g;PR[q]=r}}}} // 河跟著水量大的走，不會流進自己的岸邊就斷掉

   if(PR[q]<0&&PC[q]>0){let a=PA[q];for(let e=0;e<8;e++){const r=q+DX[e]+DY[e]*Pn;if(PA[r]>a||PC[r]<=0&&a<1e30){a=PC[r]<=0?1e30:PA[r];PR[q]=r}}}} // 縫合處的小窪地：往水量大的鄰居
  for(let q=0;q<Pn*Pn;q++){const v=PR[q];PU[q]=0;if(v>=0&&PC[q]>0){const a=PA[q]||D*D,l=D*(((v-q)%Pn&&Math.abs(v-q)!==1)?1.4142:1);PU[q]=Math.min(opt.umax*d,opt.K*Math.sqrt(a)*(a/(a+opt.head))*Math.max(0,PH[q]-PH[v])/l)}}
  // 底稿：三次 B 樣條，平滑、不會過衝
  for(let j=0;j<V;j++){const J=(j>>3)+2,B=bs[j&7];for(let i=0;i<V;i++){const I=(i>>3)+2,E=bs[i&7],o=i+j*V;let h=0,c=0,uu=0;for(let b=0;b<4;b++){let hh=0,cc=0,u1=0;const r=(J+b)*Pn+I;for(let a=0;a<4;a++){hh+=E[a]*PH[r+a];cc+=E[a]*PC[r+a];u1+=E[a]*PU[r+a]}uu+=B[b]*u1;h+=B[b]*hh;c+=B[b]*cc}Z[o]=h;C[o]=c;UP[o]=uu}}
  // 海岸補細節：同一條雜訊往下接，只動離海面很近的地方
  const cg=opt.coast*D/ d0; // 一格上一層的典型起伏
  for(let j=0;j<V;j++)for(let i=0;i<V;i++){const o=i+j*V,x=(ox+i)/R,y=(oy+j)/R;C[o]+=cg*((vn(x*.9,y*.9,k*9+3)-.5)*.9+(vn(x*2.1,y*2.1,k*9+4)-.5)*.45+(vn(x*4.3,y*4.3,k*9+5)-.5)*.2)}
  {const L=[];for(let j=1;j<Pn-1;j++)for(let i=1;i<Pn-1;i++){const q=i+j*Pn;if(PA[q]>=Ac0&&PC[q]>0)L.push(q)}L.sort((a,b)=>PH[b]-PH[a]);for(let i=0;i<L.length;i++){const q=L[i],r=PR[q];if(r>=0&&PC[r]>0&&PA[r]<PA[q]){if(PA[r]<Ac0){L.push(r)}PA[r]=PA[q]}}}
  // 骨架：上一層的每一條河都要留著，只准長得更細
  kind.fill(0);wat.fill(0);fix.fill(1e9);bank.fill(1e9);cap.fill(1e9);A.fill(0);
  const Ac=Math.max(opt.river*D*D,opt.head);
  const plot=(x0,y0,z0,a0,x1,y1,z1,a1,x2,y2,z2,a2)=>{const n=Math.ceil((Math.hypot(x1-x0,y1-y0)+Math.hypot(x2-x1,y2-y1))*1.6)+1;
   for(let s=0;s<=n;s++){const t=s/n,u=1-t,x=u*u*x0+2*u*t*x1+t*t*x2,y=u*u*y0+2*u*t*y1+t*t*y2,z=u*u*z0+2*u*t*z1+t*t*z2,a=u*u*a0+2*u*t*a1+t*t*a2,w=width(a)/d/2,fl=w*opt.plain,rr=Math.ceil(Math.max(w,fl));
    const cx=Math.round(x),cy=Math.round(y);const rq=rr>4&&s%(rr>>2)&&s!==n?1:rr;for(let q=-rq;q<=rq;q++)for(let p=-rq;p<=rq;p++){const X=cx+p,Y=cy+q;if(X<0||Y<0||X>N||Y>N)continue;const l=Math.hypot(X-x,Y-y);const o=X+Y*V;if(l<fl){const zc=z+.15+Math.max(0,l-w)*d*.05;if(zc<cap[o])cap[o]=zc}if(l<=w||(p===0&&q===0&&w>.18))wat[o]=1;if(l>Math.max(w,.8))continue;if(p===0&&q===0){if(z<fix[o])fix[o]=z;if(a>A[o])A[o]=a}else{const zz=z+l*d*.008;if(zz<bank[o])bank[o]=zz}kind[o]=1}}};
  for(let j=2;j<Pn-2;j++)for(let i=2;i<Pn-2;i++){const v=i+j*Pn;if(PA[v]<Ac||PC[v]<=0)continue;const r=PR[v];if(r<0)continue;
   const zx=(PX[v]+PX[r])/2,zy=(PY[v]+PY[r])/2,zz=(PH[v]+PH[r])/2,za=(PA[v]+Math.max(PA[v],PC[r]<=0?0:PA[r]))/2;let any=0;
   for(let e=0;e<8;e++){const b=v+DX[e]+DY[e]*Pn;if(PR[b]===v&&PA[b]>=Ac&&PC[b]>0){any=1;plot((PX[b]+PX[v])/2,(PY[b]+PY[v])/2,(PH[b]+PH[v])/2,(PA[b]+PA[v])/2,PX[v],PY[v],PH[v],PA[v],zx,zy,zz,za)}}
   if(!any)plot(PX[v],PY[v],PH[v],PA[v],(PX[v]+zx)/2,(PY[v]+zy)/2,(PH[v]+zz)/2,PA[v],zx,zy,zz,za);
   if(PC[r]<=0)plot(zx,zy,zz,za,(zx+PX[r])/2,(zy+PY[r])/2,Math.max(0,PH[r])*.5+zz*.25,za,PX[r],PY[r],0,za)}
  // 坑：直接從底稿挖掉，河道也一起挖斷，之後讓水自己找路
  const rough=opt.rough[k]??0;
  for(let j=0;j<V;j++)for(let i=0;i<V;i++){const o=i+j*V;let z=Z[o];U[o]=0;
   if(k>=2){const x=(ox+i)/R,y=(oy+j)/R;z+=rough*D*((vn(x*.7,y*.7,k*9+6)-.5)+(vn(x*1.7,y*1.7,k*9+7)-.5)*.5)}
   else z+=rough*D*(vn((ox+i)*.31,(oy+j)*.31,k*9+6)-.5);
   if(kind[o])z=fix[o]<1e8?fix[o]:bank[o];
   Z[o]=z;H[o]=z;
   if(C[o]<=0){kind[o]=2;H[o]=0;A[o]=0}else if(H[o]<.02)H[o]=.02}
  // 邊框：高度跟著底稿，水可以從這裡出去（這一圈權重是 0，只是給水一個出口）
  const cell=d*d,K=opt.K,talus=opt.talus,rounds=opt.rounds[k]??8;
  let cnt=0;const W=U;
  const nbOK=(i,j,e)=>{const x=i+DX[e],y=j+DY[e];return x>=0&&y>=0&&x<V&&y<V};
  for(let q=0;q<rounds;q++){
   if(!(q&1)||q===rounds-1){let hi=1,lo=1e9;for(let o=0;o<T;o++){if(H[o]>hi)hi=H[o];if(H[o]<lo)lo=H[o]}const sc=(LV-2)/(hi-lo||1);head.fill(-1);st.fill(0);cnt=0;
   const put=(c,l)=>{st[c]=1;nx[c]=head[l];head[l]=c};
   for(let j=0;j<V;j++)for(let i=0;i<V;i++){const o=i+j*V;if(kind[o]===2||i===0||j===0||i===N||j===N){rec[o]=o;ds[o]=d;put(o,(H[o]-lo)*sc|0)}}
   for(let l=0;l<LV;l++)for(let c=head[l];c>=0;c=head[l]){head[l]=nx[c];ord[cnt++]=c;st[c]=2;const i=c%V,j=(c/V)|0,h=H[c],root=rec[c]===c;let best=0,to=rec[c],dd=ds[c];
     for(let e=0;e<8;e++){if(!nbOK(i,j,e))continue;const b=c+DX[e]+DY[e]*V;if(st[b]===0){rec[b]=c;ds[b]=d*DS[e];const v=(H[b]-lo)*sc|0;put(b,v>l?v:l)}else if(st[b]===2&&!root&&(kind[c]!==1||kind[b])){const v=(h-H[b])/DS[e];if(v>best){best=v;to=b;dd=d*DS[e]}}}
     rec[c]=to;ds[c]=dd}
   for(let o=0;o<T;o++)W[o]=kind[o]===1?A[o]:cell;
   for(let i=cnt-1;i>=0;i--){const c=ord[i],r=rec[c];if(r!==c&&kind[r]!==1&&kind[r]!==2)W[r]+=W[c]}}
   const last=q===rounds-1;
   for(let i=0;i<cnt;i++){const c=ord[i],r=rec[c];if(r===c)continue;if(kind[c]===1)continue; // 骨架的高度不動
     const b=H[r],f=K*Math.sqrt(W[c])*(W[c]/(W[c]+opt.head))/ds[c];let h=H[c]+UP[c];
     if(h>b)h=(h+f*b)/(1+f);else h=b+1e-3;
     const tp=b+talus*ds[c]*(.55+.8*vn((ox+c%V)*.06+k*31,(oy+((c/V)|0))*.06,5));if(h>tp&&!last)h=h+(tp-h)*.7;H[c]=h<cap[c]||b>=cap[c]?h:cap[c]}
   // 坡面慢慢變圓
   const so=opt.soft[k]??.1;for(let j=1;j<N;j++)for(let i=1;i<N;i++){const o=i+j*V;if(kind[o])continue;H[o]+=((H[o-1]+H[o+1]+H[o-V]+H[o+V])/4-H[o])*so}
  }
  fill(d*2e-4+5e-4);
  for(let o=0;o<T;o++)if(kind[o]!==1)A[o]=kind[o]===2?0:U[o];
  stats.solve++;stats.ms+=performance.now()-t0;
  const w=new Uint8Array(T);for(let o=0;o<T;o++)w[o]=kind[o]===1?wat[o]:0;
  return{w,h:H.slice(),c:C.slice(),a:A.slice()}}
 // 砸一個坑：以坑為中心開一塊視窗，從現在的地面開始，讓水重新找路。只算這一塊
 const pw={};const dent=(x,y,r,dep)=>{const N=NP,V=N+1,T=V*V,ramp=rampP;const {H,U,ord,st,nx,rec,ds}=pw.H?pw:Object.assign(pw,{H:new Float32Array(T),U:new Float32Array(T),ord:new Int32Array(T),st:new Uint8Array(T),nx:new Int32Array(T),rec:new Int32Array(T),ds:new Float32Array(T)});let k=1;while(r/spac(k)<5.6)k++;const d=spac(k),ox=Math.round(x/d)-N/2,oy=Math.round(y/d)-N/2,cell=d*d;
  const c0=new Float32Array(T),wet=new Uint8Array(T),a0=new Float32Array(T);
  for(let j=0;j<V;j++)for(let i=0;i<V;i++){const o=at(k,ox+i,oy+j),q=i+j*V;H[q]=o.h;c0[q]=o.c;a0[q]=o.a;wet[q]=o.c<=0?1:0}
  const t0=performance.now();
  const flood=()=>{let hi=1,lo=1e9,cnt=0;for(let o=0;o<T;o++){if(H[o]>hi)hi=H[o];if(H[o]<lo)lo=H[o]}const sc=(LV-2)/(hi-lo||1);head.fill(-1);st.fill(0);
   const put=(c,l)=>{st[c]=1;nx[c]=head[l];head[l]=c};
   for(let j=0;j<V;j++)for(let i=0;i<V;i++){const o=i+j*V;if(wet[o]||i===0||j===0||i===N||j===N){rec[o]=o;ds[o]=d;put(o,(H[o]-lo)*sc|0)}}
   for(let l=0;l<LV;l++)for(let c=head[l];c>=0;c=head[l]){head[l]=nx[c];ord[cnt++]=c;st[c]=2;const i=c%V,j=(c/V)|0,h=H[c],root=rec[c]===c;let best=0,to=rec[c],dd=ds[c];
    for(let e=0;e<8;e++){const X=i+DX[e],Y=j+DY[e];if(X<0||Y<0||X>N||Y>N)continue;const b=X+Y*V;if(st[b]===0){rec[b]=c;ds[b]=d*DS[e];const v=(H[b]-lo)*sc|0;put(b,v>l?v:l)}else if(st[b]===2&&!root){const v=(h-H[b])/DS[e];if(v>best){best=v;to=b;dd=d*DS[e]}}}
    rec[c]=to;ds[c]=dd}return cnt};
  let cnt=0;const gain=new Float32Array(T).fill(cell),sum=new Float32Array(T),src=[];
  // 水從哪裡來：上游四格內找不到同一條河的，就是源頭或從窗外流進來的
  for(let j=1;j<N;j++)for(let i=1;i<N;i++){const c=i+j*V;if(a0[c]<opt.head||wet[c])continue;let up=0;for(let q=-4;q<=4&&!up;q++)for(let p=-4;p<=4;p++){const X=i+p,Y=j+q;if(X<0||Y<0||X>N||Y>N)continue;const b=X+Y*V;if(a0[b]>=a0[c]*.5&&H[b]>H[c]){up=1;break}}if(!up&&src.every(([X,Y,a])=>Math.hypot(X-i,Y-j)>4+width(a)/d*1.5||a<a0[c]*.4)){gain[c]=a0[c];src.push([i,j,a0[c]])}}
  const route=W=>{cnt=flood();W.set(gain);for(let i=cnt-1;i>=0;i--){const c=ord[i];if(rec[c]!==c)W[rec[c]]+=W[c]}};
  route(sum);const exit0=new Map();for(let i=0;i<cnt;i++){const c=ord[i];if(rec[c]===c&&sum[c]>opt.head*20)exit0.set(c,sum[c])}
  // 挖坑，坑緣堆土
  for(let j=0;j<V;j++)for(let i=0;i<V;i++){const o=i+j*V,l=Math.hypot((ox+i)*d-x,(oy+j)*d-y)/r*(1+.12*(vn((ox+i)*.13,(oy+j)*.13,88)-.5));if(l<1)H[o]+=(l*l-1)*dep+dep*.25;else if(l<2.2)H[o]+=dep*.25*Math.pow((2.2-l)/1.2,3)}
  const W=U,rounds=12,near=new Uint8Array(T);for(let j=0;j<V;j++)for(let i=0;i<V;i++)if(Math.hypot((ox+i)*d-x,(oy+j)*d-y)<r*2.2)near[i+j*V]=1;
  for(let q=0;q<rounds;q++){route(W);
   if(q===rounds-1)break;
   for(let i=0;i<cnt;i++){const c=ord[i],r0=rec[c];if(r0===c)continue;const b=H[r0];let h=H[c];if(h<=b)continue;/* 在水面下，不切 */if(!near[c]&&Math.abs(W[c]-sum[c])<sum[c]*.2)continue;/* 水量沒變的地方不動 */
    const f=opt.K*.35*Math.sqrt(W[c])*(W[c]/(W[c]+opt.head*8))/ds[c];h=(h+f*b)/(1+f);const cap=b+opt.talus*1.15*ds[c];if(h>cap)h+=(cap-h)*.5;H[c]=h}}
  const L=Float32Array.from(H);for(let i=0;i<cnt;i++){const c=ord[i],r0=rec[c];if(r0!==c&&L[c]<L[r0])L[c]=L[r0]}
  const l=new Float32Array(T),w=new Uint8Array(T);let lakeCells=0;for(let o=0;o<T;o++)if(L[o]-H[o]>.5&&!wet[o]){l[o]=L[o];lakeCells++}
  for(let o=0;o<T;o++)if(W[o]>=opt.head*4&&!l[o]){const i=o%V,j=(o/V)|0,hw=width(W[o])/d/2,rr=Math.ceil(hw);for(let q=-rr;q<=rr;q++)for(let p=-rr;p<=rr;p++){const X=i+p,Y=j+q;if(X>=0&&Y>=0&&X<V&&Y<V&&Math.hypot(p,q)<=Math.max(.5,hw)&&H[X+Y*V]<H[o]+hw*d*.06+.6)w[X+Y*V]=1}}
  let moved=0;for(const [c,v] of exit0)if(Math.abs(W[c]-v)>v*.2)moved++;
  const ms=performance.now()-t0;
  dents.push({k,ox,oy,x,y,r,h:H.slice(),a:W.slice(),w,l});
  for(const id of [...cache.keys()]){const [q,a,b]=id.split(':').map(Number),e=spac(q);if(q<=k)continue;const x0=a*ST*e,y0=b*ST*e,z=N*e;if(x0<(ox+N+24)*d&&x0+z>(ox-24)*d&&y0<(oy+N+24)*d&&y0+z>(oy-24)*d)cache.delete(id)}
  return{k,ms,lakeCells,moved,exits:exit0.size}};
 return{at,tile,cache,stats,spac,dent,R,N,ST,V,width};
}
