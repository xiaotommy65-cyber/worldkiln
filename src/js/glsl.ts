/* ───────────── GLSL 共用 ───────────── */
import LIB_AIR_GLSL from '../shaders/lib-air.glsl';
import LIB_BLAST_CLOUDS_GLSL from '../shaders/lib-blast-clouds.glsl';
import LIB_EMBER_GLSL from '../shaders/lib-ember.glsl';
import LIB_GRAIN_GLSL from '../shaders/lib-grain.glsl';
import LIB_HEAVEN_GLSL from '../shaders/lib-heaven.glsl';
import LIB_METAL_GLSL from '../shaders/lib-metal.glsl';
import LIB_NEBULA_GLSL from '../shaders/lib-nebula.glsl';
import LIB_NOISE_GLSL from '../shaders/lib-noise.glsl';
import LIB_PLASMA_GLSL from '../shaders/lib-plasma.glsl';
import LIB_RAMP_GLSL from '../shaders/lib-ramp.glsl';
import LIB_SKY_GLSL from '../shaders/lib-sky.glsl';
import LIB_VOLUME_GLSL from '../shaders/lib-volume.glsl';
import LIB_WORLDLIGHT_GLSL from '../shaders/lib-worldlight.glsl';
export { HUBS } from '../sim/city';
export const NOISE = LIB_NOISE_GLSL;
export const GRAIN = LIB_GRAIN_GLSL;
export const HEAVEN = LIB_HEAVEN_GLSL;
export const METAL = LIB_METAL_GLSL;
export const WORLDLIGHT = LIB_WORLDLIGHT_GLSL;
export const NEB = LIB_NEBULA_GLSL;
export const RAMP = LIB_RAMP_GLSL;
export const EMBER = LIB_EMBER_GLSL;
export const PLASMA = LIB_PLASMA_GLSL;
export const VOLUME = LIB_VOLUME_GLSL;
export const FSQ_V = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const AIR = LIB_AIR_GLSL;
export const SKY = LIB_SKY_GLSL;
// 星球材質的震波與光源各留幾格
export const NW = 8,
  NL = 6;
export const BLAST = LIB_BLAST_CLOUDS_GLSL;
// 星球各層共用的輸入。fy：破壞場貼圖的第 0 列是北極，取樣時上下對調。uvAt：球面上的方向換成貼圖座標。
// dent、glow：傷痕與熱度，沒被炸過的星球（uHurt 是 0）不必讀貼圖。這兩張沒有縮小層，指定第 0 層和自動挑的一樣
export const UNI = `uniform sampler2D tA,tB,tC,tD,tH,tG,tAir,tHalo;uniform vec3 uSun,uCam,uAtm,uCity,uSunC;uniform float uTime,uCloudRot,uFrac,uCrit,uHeal,uLava,uCloud,uIce,uAir,uRing,uHurt,uHot;uniform vec4 uLook;uniform ivec4 uAny;
uniform vec4 uWA[${NW}],uWB[${NW}],uLA[${NL}],uBH[3],uBore[8],uFz[6];uniform vec2 uBoreD[8];uniform vec3 uLB[${NL}];
vec2 fy(vec2 u){return vec2(u.x,1.-u.y);}
vec2 uvAt(vec3 n){return vec2(atan(n.z,-n.x)*.15915494,.5+asin(clamp(n.y,-1.,1.))*.31830989);}
vec3 dent(vec2 u){return uHurt>0.?textureLod(tD,fy(u),0.).rgb:vec3(0.);}
vec2 glow(vec2 u){return uHurt>0.?textureLod(tH,fy(u),0.).rg:vec2(0.);}`;
/* 把「只跑前 uAny 個」的迴圈攤開成一段一段，結果完全一樣。用變數當編號去讀 uniform 陣列，在 Intel 顯示卡上很慢：
   猛轟時震波、光源、坑洞同時有好幾個，攤開後地表與雲合計每格省約 2.7 毫秒（UHD 770）。
   continue 仍然有效，因為每一段都包成只跑一次的迴圈 */
export function unroll(s: string) {
  const re = /for\(int i=0;i<(\d+);i\+\+\)\{if\(i>=uAny\.([xyzw])\)break;/g;
  let out = '',
    p = 0;
  for (let m; (m = re.exec(s));) {
    const a = re.lastIndex;
    let j = a;
    for (let d = 1; d; j++) d += s[j] === '{' ? 1 : s[j] === '}' ? -1 : 0;
    const body = s.slice(a, j - 1);
    out += s.slice(p, m.index);
    out += `if(uAny.${m[2]}>0){`; // 一個都沒有時只問一次
    for (let k = 0; k < +m[1]; k++)
      out += `if(${k}<uAny.${m[2]})for(int once${k}=0;once${k}<1;once${k}++){${body.replaceAll('[i]', `[${k}]`).replaceAll('float(i)', k + '.')}}`;
    out += '}';
    p = re.lastIndex = j;
  }
  return out + s.slice(p);
}
// 三平面投影取細節貼圖：回傳高度與世界方向的坡度，沒有接縫也沒有極點。幾乎看不到的方向直接不取樣，平均只取一到兩次；
// 模糊層級自己算（長短軸取中間值），不靠昂貴的非等向取樣。
// 放在 if 裡的要用 trl：先在外面用 foot(p) 算好，轉過角度的座標算出來也一樣
export const TRI = `float foot(vec3 p){vec3 dx=dFdx(p),dy=dFdy(p);return .25*log2(max(dot(dx,dx)*dot(dy,dy),1e-24))+9.2;}
vec4 trl(vec3 p,vec3 q,float f,float ft,out float m){vec3 w=p*p;w*=w;w*=w;w/=w.x+w.y+w.z;w=max(w-.05,0.);w/=w.x+w.y+w.z;q*=f;float l=max(ft+log2(f),0.);vec4 a=vec4(.5),b=a,c=a;
 if(w.x>0.)a=textureLod(tG,q.yz,l);if(w.y>0.)b=textureLod(tG,q.zx+.37,l);if(w.z>0.)c=textureLod(tG,q.xy+.71,l);m=a.a*w.x+b.a*w.y+c.a*w.z;
 vec2 x=(a.gb-.5)*w.x,y=(b.gb-.5)*w.y,z=(c.gb-.5)*w.z;return vec4(vec3(y.y+z.x,x.x+z.y,x.y+y.x)*20.,a.r*w.x+b.r*w.y+c.r*w.z);}
vec4 tri(vec3 p,vec3 q,float f,out float m){return trl(p,q,f,foot(q),m);}`;
// 光行差與速度拖尾（恆星場）
export const AB = `uniform vec3 uV;uniform float uB;vec3 ab(vec3 n){float c=dot(n,uV),k=1.+uB*c;return normalize(uV*((c+uB)/k)+(n-uV*c)*(sqrt(1.-uB*uB)/k));}`;
export const STREAK = `vec4 P0=projectionMatrix*vec4(mat3(viewMatrix)*d0,1.),P1=projectionMatrix*vec4(mat3(viewMatrix)*d1,1.);if(P0.w<.05||P1.w<.05){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 a=P0.xy/P0.w*uRes,b=P1.xy/P1.w*uRes,dl=a-b;float L=length(dl);vec2 e=L>.5?dl/L:vec2(1.,0.);q=position.xy;vec2 s=mix(b,a,q.x*.5+.5)+e*q.x*sz+vec2(-e.y,e.x)*q.y*sz;gl_Position=vec4(s/uRes,.99999,1.);`;
