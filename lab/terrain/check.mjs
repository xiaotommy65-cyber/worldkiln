import {make,d0} from './site.mjs';
const P=[[150,290],[230,200],[166,286],[300,260]].slice(...(process.argv[3]||'0,2').split(',').map(Number)),W=process.argv[2];
const DX=[1,0,-1,0,1,-1,-1,1],DY=[0,1,0,-1,1,1,-1,-1],DS=[1,1,1,1,1.4142,1.4142,1.4142,1.4142];
if(W==='o'){// 順序無關
 const a=make(),b=make(),L=[];for(const [x,y] of P)for(let i=0;i<1500;i++)L.push([3,Math.round(x*512+Math.random()*300),Math.round(y*512+Math.random()*300)],[2,Math.round(x*64+Math.random()*300),Math.round(y*64+Math.random()*300)]);
 const va=L.map(p=>{const o=a.at(...p);return[o.h,o.a,o.c]});let bad=0;const idx=L.map((_,i)=>i).sort(()=>Math.random()-.5);for(const i of idx){const o=b.at(...L[i]);if(o.h!==va[i][0]||o.a!==va[i][1]||o.c!==va[i][2])bad++}
 console.log('不同走訪順序，',L.length,'點中不同的',bad)}
const z=make();
if(W!=='o')for(const k of [+W]){let flat=0,n=0,pit=0,end=0,drop=0,sea=0,dev=0,rel=0,bias=0,m=0,kink=[0,0],kn=[0,0];
 for(const [x,y] of P){const S=300,i0=Math.round(x*8**k)-150,j0=Math.round(y*8**k)-150,H=new Float32Array(S*S),A=new Float32Array(S*S),C=new Float32Array(S*S);
  for(let j=0;j<S;j++)for(let i=0;i<S;i++){const o=z.at(k,i0+i,j0+j);H[i+j*S]=o.h;A[i+j*S]=o.a;C[i+j*S]=o.c}
  const th=Math.max(4*z.spac(k)**2,2500)*4;
  for(let j=1;j<S-1;j++)for(let i=1;i<S-1;i++){const o=i+j*S;
   if(A[o]>=th&&C[o]>0){n++;let c=o,ok=0;for(let s=0;s<3000;s++){const X=c%S,Y=(c/S)|0;if(X<1||Y<1||X>S-2||Y>S-2){ok=1;break}if(C[c]<=0){ok=2;break}let b=0,t=-1;for(let e=0;e<8;e++){const q=c+DX[e]+DY[e]*S,v=(H[c]-H[q])/DS[e];if(v>b){b=v;t=q}}if(t<0){/* 平的水面：允許越過 2 公分的起伏 */const Q=[c],seen=new Set(Q);for(let h=0;h<Q.length&&h<400&&t<0;h++)for(let e=0;e<8;e++){const r=Q[h]+DX[e]+DY[e]*S;if(seen.has(r)||r<0||r>=S*S)continue;seen.add(r);if(H[r]<H[c]-1e-6){t=r;break}if(H[r]<=H[c]+.02)Q.push(r)}flat+=t>=0;}if(t<0)break;c=t}if(!ok)pit++;}
   const e=Math.abs(H[o-1]+H[o+1]-2*H[o]),u=((i0+i)%96+96)%96,g=u===8||u===24?1:0;kink[g]+=e;kn[g]++;
   if((i0+i)%8===0&&(j0+j)%8===0){const hh=H[o],p=z.at(k-1,(i0+i)/8,(j0+j)/8).h;dev+=(hh-p)**2;bias+=hh-p;m++;}}
 }
 console.log('層',k,'河格',n,'流不出去的',(pit/n*100).toFixed(2)+'%','與上一層高度差 RMS',Math.sqrt(dev/m).toFixed(2),'m 平均偏',(bias/m).toFixed(2),'m；上一層格距',z.spac(k-1).toFixed(1),'m；接縫處粗糙/其他',((kink[1]/kn[1])/(kink[0]/kn[0])).toFixed(3))}
if(W!=='o')console.log('每塊平均',(z.stats.ms/z.stats.solve).toFixed(1),'ms');
