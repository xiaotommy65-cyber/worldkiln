// 衝擊波推雲。clouds.frag 與 clouds-real.frag 共用，要先有 UNI。
// 推雲的式子由球面爆震的數值模擬擬合而來（使用者的著色器實驗室）：雲被往外推、在前緣堆高，總量不變。
// 這裡只留用得到的部分，並改用真正的 sin，少一半算式。uWA.w 是前緣半徑，uWB.w 是前緣厚度，uWB.rgb 是這一波的光。8 就是 glsl.ts 的 NW（這個檔比它先載入，不能直接用）
vec3 bPull=vec3(0.),bTilt=vec3(0.),bFire=vec3(0.);float bMass=1.,bRim=0.,bSq=1.;
// bPull 雲從哪裡被推過來、bMass 變濃幾倍、bTilt 雲牆往哪邊斜、bFire 這一波的火光照在雲牆上、bRim 前緣、bSq 花紋被壓扁幾倍（查圖時要跟著取模糊一點，否則會變成一圈圈細線）
precision highp sampler3D;uniform sampler3D tN; // 雜訊小貼圖，一次讀到四份（說明在 lib-grain.glsl）
vec4 puffs(vec3 x){vec3 i=floor(x),f=fract(x);return textureLod(tN,(i+f*f*(3.-2.*f)+.5)/32.,0.);}
void shove(vec3 p){if(uAny.z<=0)return;vec4 n=puffs(p*11.),m=puffs(p*31.);float rag=(n.r-.5)*1.8+(m.r-.5)*1.1,lump=1.+(puffs(p*3.3).r-.5)*.30; // 前緣參差，才不會是一個完整的圓
 for(int i=0;i<8;i++){if(i>=uAny.z)break;if(uWB[i].w<=0.)continue;vec4 A=uWA[i],W=uWB[i];A.w*=lump;float I=min(length(W.rgb)*.72,1.),w=W.w,c=clamp(dot(p,A.xyz),-1.,1.),th=acos(c),x=(th-A.w)/w+rag;if(I<.01||x>3.6||th<.001)continue; // 還沒推到的地方不算
  float sn=sqrt(1.-c*c)+1e-4,ro=1./(A.w+w),qr=max(1.-th*ro,-2.),qh=sqrt(qr*qr+.0064),q=.5*(qr+qh),s=1./(1.+exp(-clamp(1.6*x+2.,-10.,10.))),f=s*s,df=3.2*f*(1.-s)/w;
  float g=clamp(1.-.071*A.w*A.w-3.36*min(w/max(A.w,.01),.5),.25,1.4)*I*(.636+.819*I)/(1.-.56*I),k=1./(1.-(.92-.338*I)*min(q,1.)),cav=exp(-g*q*(k+.4*q)),u=1.-(1.-f)*(1.-cav);
  float z=u+th*(df*(1.-cav)+(1.-f)*g*(k*k+.8*q)*cav*.5*(1.+qr/qh)*ro),J=sin(u*th)/sn*z,r=6.75*f*(1.-s)*I;vec3 e=(p*c-A.xyz)/sn;
  bPull+=e*th*(1.-u);bMass*=clamp(J,.02,2.4)*smoothstep(.3,.85,u);bSq=max(bSq,z);bTilt+=e*r*(2.-3.*s);bRim+=r;bFire+=W.rgb*W.rgb/(length(W.rgb)+.1)*r*(1.-s);}
 // 太薄的地方被熱氣蒸掉，火口上空才會真的清空；被掃過的雲打散成一團一團，不留一圈圈拉長的紋路
 bMass*=smoothstep(.05,.9,bMass)*mix(1.,smoothstep(.22,.72,n.g*.55+m.g*.45)*1.5,min(length(bPull)*9.,1.));}
// 天氣圖上被推過來的那一點：從 p 沿球面退回去
vec2 blown(vec3 p){float a=length(bPull);if(a<1e-4)return vec2(0.);vec2 d=uvAt(normalize(p*cos(a)-bPull*sin(a)/a))-uvAt(p);d.x-=floor(d.x+.5);return d;}
