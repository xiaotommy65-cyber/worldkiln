import fs from 'node:fs';import {zoomer} from './zoom.js';
export const RAD=116000,n=512,F=2;
const rd=k=>{const b=fs.readFileSync(`b_${k}.f32`);return new Float32Array(b.buffer,b.byteOffset,b.length/4).slice(F*n*n,(F+1)*n*n)};
export const base={n,H:rd('H').map(v=>v*.0102*RAD),C:rd('C'),A:rd('A').map(v=>v*RAD*RAD)};
{// 第 0 層：沖刷最後那次磨圓會留下小窪地，先補到流得出去
 const {H,C}=base,q=[];const st=new Uint8Array(n*n),LV=1<<15,hd=new Int32Array(LV).fill(-1),nx=new Int32Array(n*n);const sc=(LV-2)/2600;const put=(c,l)=>{st[c]=1;nx[c]=hd[l];hd[l]=c};
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=i+j*n;if(C[o]<=0||!i||!j||i===n-1||j===n-1)put(o,H[o]*sc|0)}
 for(let l=0;l<LV;l++)for(let c=hd[l];c>=0;c=hd[l]){hd[l]=nx[c];const i=c%n,j=(c/n)|0;for(let y=-1;y<2;y++)for(let x=-1;x<2;x++){const X=i+x,Y=j+y;if(X<0||Y<0||X>=n||Y>=n)continue;const b=X+Y*n;if(st[b])continue;if(H[b]<H[c]+.05)H[b]=H[c]+.05;const v=H[b]*sc|0;put(b,v>l?v:l)}}}
export const d0=Math.PI/2/n*RAD*.9;
export const make=(o={})=>zoomer(base,{d0,river:4,head:2500,coast:.006,K:.16,umax:.5,talus:.62,plain:5,rounds:[0,14,12,8],soft:[0,.06,.12,.3],rough:[0,.05,.10,.16],...o});
