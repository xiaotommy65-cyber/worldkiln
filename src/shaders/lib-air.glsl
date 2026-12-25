// 大氣共用：半徑 1 的星球外包一層厚度刻意誇大約 10 倍的空氣。tAir：RGB 多重散射、A 到太陽的光程
#define REAL ${GFX.real}
#if REAL
const float RT=1.07,H=.0105,SX=2.6; // 極致畫質：空氣更薄；SX 把斜射的光程放大，補回被誇大厚度吃掉的夕陽紅
#else
const float RT=1.1,H=.017;
#endif
vec2 airUV(float R,float c){return vec2(.5+.5*sign(c)*sqrt(abs(c)),sqrt(clamp((R-1.)/(RT-1.),0.,1.)))*vec2(63./64.,31./32.)+vec2(.5/64.,.5/32.);}
#if REAL
vec3 airB(){vec3 t=mix(uAtm,vec3(.55,.38,.26),uFrac*.55);return pow(t,vec3(1.4))*uAir*(abs(uLook.w-4.)<.5?.3:1.)*(.105+.12*uFrac)/H;}
vec3 sunT(float R,float c){return exp(-airB()*texture2D(tAir,airUV(R,c)).a*SX);} // 陽光走到這裡剩下什麼顏色
#else
vec3 airB(){vec3 t=mix(uAtm,vec3(.55,.38,.26),uFrac*.55);return t*t*uAir*(.085+.12*uFrac)/H;}
#endif
// 大氣表的大小，以及兩個方向：n 指向星球中心，s 是太陽偏向哪一邊
#if REAL
const float RG=1.002; // 算大氣時地面稍微墊高，山頂才不會漏出整條厚厚的大氣
#else
const float RG=1.;
#endif
const float SKW=256.,SKH=64.;
void skyAxis(out vec3 n,out vec3 s){n=uCam/-max(length(uCam),1e-6);s=uSun-n*dot(uSun,n);s=dot(s,s)>1e-6?normalize(s):normalize(cross(n,vec3(.31,.2,.93)));}
