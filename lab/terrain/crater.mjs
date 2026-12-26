import fs from 'node:fs';import {make,d0} from './site.mjs';
const cx=+process.argv[2],cy=+process.argv[3],r=+process.argv[4],dep=+process.argv[5];
const z=make(),k=2,S=300;
// 貼到最近的大河上
let b=[0];const I=Math.round(cx*64),J=Math.round(cy*64);for(let j=-40;j<=40;j++)for(let i=-40;i<=40;i++){const o=z.at(k,I+i,J+j);if(o.a>b[0])b=[o.a,I+i,J+j]}
console.log('匯水面積',(b[0]/1e6).toFixed(1),'km²');const i0=b[1]-S/2,j0=b[2]-S/2;
const grab=f=>{const B=new Float32Array(S*S*5);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const o=z.at(k,i0+i,j0+j),q=(i+j*S)*5;B[q]=o.h;B[q+1]=o.c;B[q+2]=o.a;B[q+3]=o.w;B[q+4]=o.l||0}fs.writeFileSync(f,Buffer.from(B.buffer))};
const T=process.argv[6]||'c';grab(T+'0.f32');const d=z.spac(k);const L=[];
L.push(z.dent(b[1]*d,b[2]*d,r,dep));grab(T+'1.f32');
for(let i=0;i<8;i++){const y=make.y;const t=z.dent(b[1]*d+(i+1)*2600,b[2]*d,r,dep);L.push(t)}
console.log(L[0],'九次平均',(L.slice(1).reduce((a,l)=>a+l.ms,0)/8).toFixed(1),'ms；每次',L.map(l=>l.ms.toFixed(0)).join(' '));
