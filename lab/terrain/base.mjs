import {eroder} from './erode_raw.ts';
import fs from 'node:fs';
const run=eroder();
for(const size of [128,256,512]){
 const w={id:'x',surface:0,seed:[12.3,34.5,7.8],v:.2,wear:{cut:1,soft:1,age:1,high:.3},size};
 const t=performance.now(),r=run(w);
 let m=0,land=0;for(let i=0;i<r.H.length;i++){if(r.H[i]>m)m=r.H[i];if(r.C[i]>0)land++}
 console.log(size,(performance.now()-t).toFixed(0),'ms maxH',m,'land',land/r.H.length);
 if(size===512){for(const k of ['H','C','A','U'])fs.writeFileSync(`b_${k}.f32`,Buffer.from(r[k].buffer));fs.writeFileSync('b_to.i32',Buffer.from(r.to.buffer));}
}
