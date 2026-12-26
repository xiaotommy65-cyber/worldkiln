// 地面看出去的天空：天色、太陽、兩層雲；沒有空氣的星球直接看到星空。ENV 是給機甲反射用的小張全景
varying vec2 vUv;uniform mat4 uInv;uniform sampler2D tS0;uniform mat3 uTo;uniform vec3 uSunC,uEarth;uniform float uAirK,uCl;
void main(){
#ifdef ENV
 float t=3.14159265*(1.-vUv.y),q=vUv.x*6.2831853;vec3 d=vec3(-cos(q)*sin(t),cos(t),sin(q)*sin(t));
#else
 vec4 w=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(w.xyz/w.w-cameraPosition);
#endif
 vec3 c=airCol(d);float s=max(dot(d,uSun),0.),up=max(d.y,0.);
 if(uAirK<1.){vec3 r=uTo*d;c+=min(textureLod(tS0,vec2(fract(atan(r.z,-r.x)/6.2831853),1.-acos(clamp(r.y,-1.,1.))/3.14159265),0.).rgb,vec3(3.))*(1.-uAirK)*smoothstep(-.02,.05,d.y);
#ifndef ENV
  // 貼圖裡的星星太細，另外撒一層亮星
  vec2 g=r.xz/(1.+abs(r.y))*170.,i=floor(g),h=hs(ivec2(i),r.y>0.?9:31),o=g-i-.25-.5*h.yx;float b=step(.93,h.x)*pow(h.y,5.);c+=mix(vec3(1.,.82,.66),vec3(.72,.85,1.),fract(h.x*97.))*b*3.*exp(-dot(o,o)*60.)*(1.-uAirK)*smoothstep(0.,.08,d.y);
#endif
 }
 if(uCl>0.&&d.y>.012){float k=1./(d.y+.07);vec2 p=d.xz*k*.13+uT*vec2(.0009,.0004);float a=textureLod(tN,p,1.).a*.62+textureLod(tN,p*2.7+.4,1.).a*.27+textureLod(tN,p*7.1,0.).a*.11,a2=textureLod(tN,p+uSun.xz*.022,2.).a*.7+.15,
  m=smoothstep(.64-.26*uCl,.80-.16*uCl,a)*smoothstep(.012,.12,d.y),li=clamp(.62+(a2-a)*-1.8+.3*(1.-m),.25,1.2);
  c=mix(c,uSunC*(.24*li+pow(s,9.)*.5*(1.-m*.6))+uZn*.45+uHz*.12,m*.88);}
#ifdef ENV
 if(d.y<0.)c=mix(uHz,uEarth,smoothstep(0.,-.12,d.y));c+=uSunC*pow(s,300.)*1.2;gl_FragColor=vec4(c*.62,1.);
#else
 c+=uSunC*(smoothstep(.99990,.99995,s)*22.+pow(s,1400.)*1.6);gl_FragColor=vec4(c,1.);
#endif
}
