// 地面場景共用：格子的亂數、平滑取樣、天空與空氣。單位公尺，x 往東、z 往南、海面 y=0
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;precision highp sampler2DArray;
const float CELL=16.,RING=1024.,FC=160.,FN=512.;
uniform sampler2D tF,tR,tN;uniform vec3 uSun,uHz,uZn,uWarm;uniform vec2 uAt,uWin;uniform float uT,uFog;uniform vec4 uGr[2];
// uSun 是主光（白天太陽、夜裡月亮），uSol 才是太陽在哪；uNight 燈亮幾成、uStar 星星看得到幾成
uniform vec3 uSol,uSunD;uniform float uNight,uStar;
// 整數雜湊：每一家的顯示卡、和 CPU 上的 sim/ground.ts 算出來都一樣，撞得到的房子才會是看得到的那棟
vec2 hs(ivec2 c,int s){uvec2 q=uvec2(c+s)*uvec2(1597334673u,3812015801u);uint n=(q.x^q.y)*1597334673u;n^=n>>15u;uint m=n*2246822519u;m^=m>>13u;return vec2(n>>8u,m>>8u)/16777216.;}
vec4 bw(float f){float g=1.-f;return vec4(g*g*g,4.-6.*f*f+3.*f*f*f,4.-6.*g*g+3.*g*g*g,f*f*f)/6.;}
vec4 bd(float f){float g=1.-f;return vec4(-g*g,f*(3.*f-4.),g*(4.-3.*g),f*f)*.5;}
// 整片地區的底圖（x 高度 y 海 z 城市 w 焦黑），g 是坡度
vec4 field(vec2 p,out vec2 g){vec2 u=p/FC+FN*.5-.5,i=floor(u),f=u-i;vec4 a=bw(f.x),b=bw(f.y),da=bd(f.x),db=bd(f.y),s=vec4(0.);g=vec2(0.);
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec4 t=texelFetch(tF,ivec2(clamp(i+vec2(x,y)-1.,vec2(0.),vec2(FN-1.))),0);s+=t*a[x]*b[y];g+=t.x*vec2(da[x]*b[y],a[x]*db[y])/FC;}return s;}
// 腳下 16 公里的細高度圖：xy 相加是高度，z 粗糙度，w 城市。格子編號除以 1024 的餘數就是位置，所以邊走邊補、不必搬動
vec4 cellAt(ivec2 c){vec4 t=texelFetch(tR,c&1023,0);return vec4(t.x+t.y,t.zw,0.);}
vec3 fine(vec2 p){vec2 u=p/CELL-.5,i=floor(u),f=u-i;vec4 a=bw(f.x),b=bw(f.y);vec3 s=vec3(0.);ivec2 c=ivec2(i)-1;for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=cellAt(c+ivec2(x,y)).xyz*(a[x]*b[y]);return s;}
// 近處凹凸疊兩層
float bump(vec2 p,float l){float h=0.;for(int i=0;i<2;i++){vec4 G=uGr[i];h+=G.y*textureLod(tN,vec2(G.z*p.x-G.w*p.y,G.w*p.x+G.z*p.y)/G.x,l).r;}return h;}
// 離細高度圖的邊緣還有多遠：1 是裡面，0 是只剩底圖
float within(vec2 p){vec2 d=abs(p-uWin);return smoothstep(7600.,6800.,max(d.x,d.y));}
vec3 airCol(vec3 d){float m=max(d.y,0.),s=max(dot(d,uSol),0.);vec3 c=mix(uHz,uZn,1.-exp(-m*4.2));float a=s*s;a*=a;return c+uWarm*(a*.16+pow(s,40.)*.30)*exp(-m*mix(3.6,1.6,smoothstep(0.,.35,uSol.y)));}
// 空氣透視：越遠越接近天邊的顏色，低處比高處濃
vec3 haze(vec3 c,vec3 v,float y){float d=length(v),k=uFog*exp(-max(min(y,cameraPosition.y),0.)*.0011);return mix(airCol(normalize(vec3(v.x,max(v.y,0.)*.4+d*.02,v.z))),c,exp(-d*k));}
// 影子分兩層：機甲周圍 200 公尺一張細的（每幀畫），外面一公里半一張粗的（走遠了或太陽動了才重畫）
uniform sampler2DShadow tSh,tShB;uniform mat4 uShM,uShB;uniform float uShOn;
float tap4(sampler2DShadow t,vec3 q,float r){float s=0.;for(int i=0;i<4;i++)s+=texture(t,vec3(q.xy+(vec2(i&1,i>>1)-.5)*r,q.z));return s*.25;}
float shade(vec3 p,float bias){if(uShOn<.5)return 1.;vec3 q=(uShM*vec4(p,1.)).xyz,o=(uShB*vec4(p,1.)).xyz;vec2 e=abs(q.xy-.5),f=abs(o.xy-.5);float k=smoothstep(.40,.49,max(e.x,e.y)),j=smoothstep(.42,.495,max(f.x,f.y)),s=1.;
 if(k<1.)s=tap4(tSh,vec3(q.xy,q.z-bias),.0011);if(k>0.&&j<1.)s=mix(s,mix(tap4(tShB,vec3(o.xy,o.z-.0022),.0015),1.,j),k);return s;}
