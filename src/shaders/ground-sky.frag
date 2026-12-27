// 地面看出去的天空：天色、太陽、月亮與鄰星、銀河、立體的雲（ground-cloud.frag 烤好的兩張全景圖輪流淡接）。ENV 是給機甲反射用的小張全景
varying vec2 vUv;uniform mat4 uInv;uniform sampler2D tS0,tCa,tCb;uniform mat3 uTo;uniform vec3 uSunC,uEarth,uAmb;uniform float uAirK,uCl,uCk;uniform vec4 uNear[3];uniform vec3 uNearC[3];
vec4 cloud(vec3 d){vec2 u=vec2(atan(d.x,d.z)/6.2831853+.5,sqrt(asin(clamp(d.y,0.,1.))/1.5707963));return mix(textureLod(tCa,u,0.),textureLod(tCb,u,0.),uCk);}
void main(){
#ifdef ENV
 float t=3.14159265*(1.-vUv.y),q=vUv.x*6.2831853;vec3 d=vec3(-cos(q)*sin(t),cos(t),sin(q)*sin(t));
#else
 vec4 w=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(w.xyz/w.w-cameraPosition);
#endif
 vec3 c=airCol(d);float s=max(dot(d,uSol),0.);
 if(uStar>0.){vec3 r=uTo*d;float k=uStar*smoothstep(-.02,.16*uAirK+.05,d.y);c+=min(textureLod(tS0,vec2(fract(atan(r.z,-r.x)/6.2831853),1.-acos(clamp(r.y,-1.,1.))/3.14159265),0.).rgb,vec3(3.))*k*mix(1.,2.2,uAirK);
#ifndef ENV
  // 貼圖裡的星星太細，另外撒一層亮星；有空氣的地方會閃
  vec2 g=r.xz/(1.+abs(r.y))*300.,i=floor(g),h=hs(ivec2(i),r.y>0.?9:31),o=g-i-.25-.5*h.yx;float b=step(.93,h.x)*pow(h.y,4.);c+=mix(vec3(1.,.82,.66),vec3(.72,.85,1.),fract(h.x*97.))*b*3.*exp(-dot(o,o)*50.)*k*(1.-uAirK*.4*(.5+.5*sin(uT*(3.+h.y*5.)+h.x*900.)));
#endif
 }
#ifndef ENV
 // 天上看得到的鄰星：真的在那個方向，大小放大過；第一顆當作夜裡的月亮
 for(int i=0;i<3;i++){vec4 m=uNear[i];float a=dot(d,m.xyz);if(m.w<=0.||a<cos(m.w*1.1))continue;vec3 x=normalize(cross(vec3(0.,1.,.01),m.xyz)),y=cross(m.xyz,x);vec2 p=vec2(dot(d,x),dot(d,y))/sin(m.w);float rr=dot(p,p);
  if(rr<1.05){vec3 n=x*p.x+y*p.y-m.xyz*sqrt(max(1.-rr,0.));vec2 f=p*.11+float(i)*.37;float cr=texture2D(tN,f).a*.6+texture2D(tN,f*3.1).r*.4,l=i==0?smoothstep(-.1,.5,dot(n,normalize(uSol*.6-m.xyz))):smoothstep(-.05,.25,dot(n,uSol));
   c=mix(c,c*.35*(1.-uStar)+uNearC[i]*(.35+1.1*cr)*(l+.012)*mix(.42,1.,uStar),smoothstep(1.03,.97,sqrt(rr)));}
  else c+=uNearC[i]*exp(-(sqrt(rr)-1.)*9.)*.02*uStar*uAirK;}
 c+=uSunD*(smoothstep(.99990,.99995,s)*22.+pow(s,1400.)*1.6)*smoothstep(-.03,.0,d.y);
#endif
 if(uCl>0.&&d.y>.0){vec4 k=cloud(d);
#ifndef ENV
  // 全景圖不夠細：邊緣再用小雜訊咬一次
  vec2 p=d.xz/(d.y+.12)*1.7+uT*.002;float e=textureLod(tN,p,0.).r*.6+textureLod(tN,p*2.7,0.).r*.4;float a0=k.a;k.a=clamp(k.a+(e-.42)*.55*k.a*(1.-k.a)*3.,0.,1.);k.rg*=k.a/max(a0,1e-3);
#endif
  float pk=dot(d,uSun),ph=.62+.5*pk*pk+1.5*pow(max(pk,0.),14.)*(1.-k.a*.55),fo=exp(-k.b*40000.*uFog*.62)*smoothstep(0.,.035,d.y);
  vec3 cc=(uSunC*.33*ph*k.r+(uZn*.75+uHz*.55+uAmb*.12)*k.g)/max(k.a,1e-3);c=mix(c,mix(c,cc,fo),k.a);}
#ifdef ENV
 if(d.y<0.)c=mix(uHz,uEarth,smoothstep(0.,-.12,d.y));c+=uSunC*pow(max(dot(d,uSun),0.),300.)*1.2;gl_FragColor=vec4(c*.62,1.);
#else
 gl_FragColor=vec4(c,1.);
#endif
}
