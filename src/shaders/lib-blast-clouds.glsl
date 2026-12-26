// 衝擊波推雲。clouds.frag 與 clouds-real.frag 共用，要先有 UNI。推多遠、堆多高由 blow.frag 每幀先算好
// bPull 雲從哪裡被推過來、bTilt 雲牆往哪邊斜、bFire 這一波的火光照在雲牆上、bMass 變濃幾倍、bRim 前緣、bSq 花紋被壓扁幾倍（查圖時要跟著取模糊一點，否則會變成一圈圈細線）
vec3 bPull=vec3(0.),bTilt=vec3(0.),bFire=vec3(0.);float bMass=1.,bRim=0.,bSq=1.;
precision highp sampler3D;uniform sampler3D tN;uniform sampler2D tBlow; // tN：雜訊小貼圖，一次讀到四份（說明在 lib-grain.glsl）
vec4 puffs(vec3 x){vec3 i=floor(x),f=fract(x);return textureLod(tN,(i+f*f*(3.-2.*f)+.5)/32.,0.);}
void shove(vec3 p){if(uAny.z<=0)return;vec4 n=puffs(p*11.),m=puffs(p*31.);float rag=(n.r-.5)*1.8+(m.r-.5)*1.1,lump=1.+(.5-puffs(p*3.3).r)*.30; // 前緣參差，才不會是一個完整的圓。8 就是 glsl.ts 的 NW（這個檔比它先載入，不能直接用）
 for(int i=0;i<8;i++){if(i>=uAny.z)break;if(uWB[i].w<=0.)continue;vec4 W=uWB[i];float c=clamp(dot(p,uWA[i].xyz),-1.,1.),th=acos(c),x=(th*lump+rag*W.w)/(uWA[i].w+4.*W.w);if(x>=1.)continue; // 還沒推到的地方不算
  vec4 k=textureLod(tBlow,vec2((max(x,0.)*255.+.5)/256.,(float(i)+.5)/8.),0.);float r=6.75*k.b*k.b*(1.-k.b)*min(length(W.rgb)*.72,1.);vec3 e=(p*c-uWA[i].xyz)/(sqrt(1.-c*c)+1e-4);
  bPull+=e*th*(1.-k.r);bMass*=k.g;bSq=max(bSq,k.a);bTilt+=e*r*(2.-3.*k.b);bRim+=r;bFire+=W.rgb*W.rgb/(length(W.rgb)+.1)*r*(1.-k.b);}
 // 被掃過的雲打散成一團一團，不留一圈圈拉長的紋路
 bMass*=smoothstep(.05,.9,bMass)*mix(1.,smoothstep(.22,.72,n.g*.55+m.g*.45)*1.5,min(length(bPull)*9.,1.));}
// 天氣圖上被推過來的那一點：從 p 沿球面退回去
vec2 blown(vec3 p){float a=length(bPull);if(a<1e-4)return vec2(0.);vec2 d=uvAt(normalize(p*cos(a)-bPull*sin(a)/a))-uvAt(p);d.x-=floor(d.x+.5);return d;}
