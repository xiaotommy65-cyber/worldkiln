import {eroder} from './erode_raw.ts';import {analytic} from './analytic.js';import {zoomer} from './zoom.js';
export default function(){
 const RAD=116000,F=2,n=512,W=(age,size)=>({id:'x',surface:0,seed:[12.3,34.5,7.8],v:.2,wear:{cut:1,soft:1,age,high:.3},size}),run=eroder(),out={};
 const now=()=>performance.now(),med=(f,k=3)=>{f();const a=[];for(let i=0;i<k;i++){const t=now();f();a.push(now()-t)}return +a.sort((x,y)=>x-y)[k>>1].toFixed(1)};
 let t=now();const r=run(W(1,512));out.整顆512=now()-t|0;
 const s=run(W(1,128));out.沖刷128=+(med(()=>run(W(1,128)))-med(()=>run(W(0,128)))).toFixed(0);out.公式128=med(()=>analytic(s,{n:128,age:2.3,iters:8}));
 const M=n*n,cut=(a,f)=>a.slice(F*M,(F+1)*M).map(f),H=cut(r.H,v=>v*.0102*RAD),C=cut(r.C,v=>v),A=cut(r.A,v=>v*RAD*RAD);
 {const q=[],st=new Uint8Array(M),LV=1<<15,hd=new Int32Array(LV).fill(-1),nx=new Int32Array(M),sc=(LV-2)/2600,put=(c,l)=>{st[c]=1;nx[c]=hd[l];hd[l]=c};for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=i+j*n;if(C[o]<=0||!i||!j||i===n-1||j===n-1)put(o,H[o]*sc|0)}
 for(let l=0;l<LV;l++)for(let c=hd[l];c>=0;c=hd[l]){hd[l]=nx[c];const i=c%n,j=(c/n)|0;for(let y=-1;y<2;y++)for(let x=-1;x<2;x++){const X=i+x,Y=j+y;if(X<0||Y<0||X>=n||Y>=n)continue;const b=X+Y*n;if(st[b])continue;if(H[b]<H[c]+.05)H[b]=H[c]+.05;const v=H[b]*sc|0;put(b,v>l?v:l)}}}
 const d0=Math.PI/2/n*RAD*.9,mk=()=>zoomer({n,H,C,A},{d0,river:4,head:2500,coast:.006,K:.16,umax:.5,talus:.62,plain:5,rounds:[0,14,12,8],soft:[0,.06,.12,.3],rough:[0,.05,.10,.16]});
 const spots={山裡:[150,290],大河邊:[166.5,286.5]};
 for(const [nm,[cx,cy]] of Object.entries(spots)){const z=mk(),L=[];let first=now();for(let k=1;k<4;k++){const S=k===1?384:256,s0=z.stats.solve,m0=z.stats.ms,i0=Math.round(cx*8**k)-S/2,j0=Math.round(cy*8**k)-S/2;for(let j=0;j<S;j+=4)for(let i=0;i<S;i+=4)z.at(k,i0+i,j0+j);L.push(`${z.stats.solve-s0}塊×${((z.stats.ms-m0)/(z.stats.solve-s0)).toFixed(1)}ms`)}
  out[nm]=L.join('，')+`，合計${now()-first|0}ms`;const d=z.spac(2),D=[];for(let i=0;i<4;i++)D.push(z.dent((cx*64+i*300)*d,cy*64*d,130,75).ms);out[nm+'砸坑']=D.map(v=>v|0).join(' ')}
 let h=2166136261;const z=mk();for(let j=0;j<96;j++)for(let i=0;i<96;i++){z.at(3,150*512+i,290*512+j);h=Math.imul(h^Math.round(z.at(3,150*512+i,290*512+j).h*1e4),16777619)}out.指紋=h;
 return out}
