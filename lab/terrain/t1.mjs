import fs from 'node:fs';import {make,d0} from './site.mjs';
const cx=+process.argv[2]||150,cy=+process.argv[3]||290;
const z=make();console.log('d0',d0);
const meta=[];
for(let k=0;k<4;k++){const S=512,f=8**k,i0=Math.round(cx*f)-S/2,j0=Math.round(cy*f)-S/2;const t=performance.now(),s0=z.stats.solve,m0=z.stats.ms;
 const B=new Float32Array(S*S*4);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const o=z.at(k,i0+i,j0+j),q=(i+j*S)*4;B[q]=o.h;B[q+1]=o.c;B[q+2]=o.a;B[q+3]=o.w}
 fs.writeFileSync(`z${k}.f32`,Buffer.from(B.buffer));console.log(k,'格距',z.spac(k).toFixed(2),'新算',z.stats.solve-s0,'塊 每塊',((z.stats.ms-m0)/(z.stats.solve-s0||1)).toFixed(1),'ms');meta.push(z.spac(k))}
fs.writeFileSync('z.json',JSON.stringify(meta));
