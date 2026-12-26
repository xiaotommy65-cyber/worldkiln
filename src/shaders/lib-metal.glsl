// 機體共用的光照環境：反射星空、反射到腳下的星球與地平線空氣光、自己的影子。星艦、機甲、座艙外的手臂和敵機都用這一份
uniform sampler2D tS0,tS1,tSh;uniform float uSkyM,uShOn;uniform vec4 uC0;uniform vec3 uGnd,uGlow,uAirC;uniform mat3 uE;
vec3 starSky(vec3 d){vec2 u=vec2(atan(d.z,-d.x)/6.2831853,1.-acos(clamp(d.y,-1.,1.))/3.14159265);return mix(texture2D(tS0,u).rgb,texture2D(tS1,u).rgb,uSkyM);}
// R：反射方向；ro：粗糙度，越粗糙星球邊緣越糊
vec3 envLight(vec3 R,float ro){vec3 r=uE*R,s=uE*uSunW,c=min(starSky(r),vec3(1.5))*1.6;if(uC0.w>.5){float b=dot(uC0.xyz,r),q=dot(uC0.xyz,uC0.xyz),g=b*b-q+1.,w=.02+ro*.5;float hit=smoothstep(-w,w,g)*step(b,0.);
  vec3 p=normalize(uC0.xyz+r*(-b-sqrt(max(g,0.))));float day=smoothstep(-.12,.6,dot(p,s)),rim=exp(-max(sqrt(max(q-b*b,0.))-1.,0.)*(18.-12.*ro))*step(b,0.)*(1.-hit*.6);c=mix(c,(uGnd*(.03+1.25*day)*uSunC+uGlow),hit)+uAirC*uSunC*rim*(.03+.9*day);}
 return c;}
// 自陰影：3×3 取樣，但依照落在格子的哪裡給不同份量，影子的邊才是平順的，不會一格一格。面越斜，容許的誤差越大
float selfSh(vec3 v,float nl){if(uShOn<.5||max(max(abs(v.x),abs(v.y)),abs(v.z))>.98)return 1.;vec2 g=(v.xy*.5+.5)/.0021-1.,i=floor(g),f=g-i;float z=.5-v.z*.5+.0030+.0042*min(sqrt(max(1.-nl*nl,0.))/max(nl,.05),4.),s=0.;for(int y=0;y<3;y++)for(int x=0;x<3;x++)s+=(x==0?1.-f.x:x==1?1.:f.x)*(y==0?1.-f.y:y==1?1.:f.y)*smoothstep(-.0030,.0015,z-texture2D(tSh,(i+vec2(x,y)+.5)*.0021).r);return s*.25;}
float ggx(float nh,float a){float d=nh*nh*(a*a-1.)+1.;return a*a/(d*d);}
// ── 板子的邊 ──（資料由 facet.ts 準備）e：到最近銳邊的距離；px：一個像素在模型上有多寬，用來在遠處淡出細節
float edgeD(vec4 E){return min(min(E.x,E.y),min(E.z,E.w));}
// 倒圓：靠近銳邊時把法線彎向另一側，邊緣就會自己接到一道細反光
vec3 edgeN(vec3 a,vec3 b,float e,float px){float q=max(.0011,px*1.25);return normalize(mix(normalize(a),normalize(b),.92*smoothstep(q,0.,e)*min(1.,.0024/px)));}
// 磨損：只在邊上，斑駁不連續；遠看平均成一條淡淡的亮邊
float edgeW(float e,float px,float gr,float fi){return mix(smoothstep(0.,.10,gr*.62+fi*.55-.50-e*210.),smoothstep(.0024,0.,e)*.38,smoothstep(.0007,.0022,px));}
// 接縫：沿著板子的形狀往內縮一圈
float edgeL(float e,float px,float at){return (1.-smoothstep(0.,px*1.1,abs(e-at)-.00014))*(1.-smoothstep(.0008,.0022,px))*min(1.,.00055/px+.2);}
// 法線變化太快的地方改用較粗的高光，才不會一閃一閃
float specA(vec3 n,float ro){vec3 x=dFdx(n),y=dFdy(n);float a=max(ro*ro,.02);return sqrt(min(1.,a*a+min(.25*(dot(x,x)+dot(y,y)),.10)));}
// 金屬沒有漫反射，太空又很黑：補一點艙內燈光似的漸層，正面不會變成一塊黑
vec3 studio(vec3 R,vec3 V){float f=dot(R,V)*.5+.5;return vec3(.030,.034,.040)+vec3(.20,.21,.225)*f*f*f;}
