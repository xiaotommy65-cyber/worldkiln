precision highp float;uniform sampler2D tM,tG;uniform vec3 uSunC,uC0,uC1,uFill,uFd,uSd[14];uniform vec4 uHit[6];uniform float uHp,uDark,uHeat,uNear,uRel,uFade;
varying vec2 vUv;varying vec3 vO,vS,vV,vU,vP;varying float vI;${NOISE}${RAMP}
${TRI}
void main(){if(uFade<1.&&h31(floor(gl_FragCoord.xyx))>uFade)discard;vec3 p=normalize(vO),S=normalize(vS),V=normalize(vV);
 float far=mix(.38,1.,smoothstep(.25,1.5,length(vV)));if(vI>.004){ // 裂開後看得到的內部：越深越燙
  float n=fbm(p*7.+vI*3.,4),k=abs(vn(p*13.+vI*5.)-.5);gl_FragColor=vec4(uC1*(.35+n)*uSunC*(.10+.5*max(dot(p,S),0.))+hot((vI*.62-.10+(n-.5)*.5+.30*smoothstep(.10,.0,k)*vI)*uHeat*far),1.);return;}
 float s=max(sqrt(1.-p.y*p.y),.05);vec3 E=vec3(p.z,0.,-p.x)/s,No=cross(p,E);vec4 m=texture2D(tM,vUv);
 float a1=vn(p*2.1+uC0*9.),a2=vn(p*5.3+4.),sea=smoothstep(.46,.62,a1*.7+a2*.3); // 暗色的熔岩平原與亮色高地
 vec2 g=(m.rg-.5)*2.;vec3 N=p-(E*g.x+No*g.y)*(1.-.35*sea);
 float al=mix(1.,.56,sea)*(.62+.76*m.b);vec3 c=mix(uC0,uC1,clamp(a2*1.5-.35,0.,1.));
 if(uNear>.01){float mm,m2;vec4 t=tri(p,p,3.1,mm),t2=tri(p.zxy,p.zxy,17.,m2);vec3 b=t.xyz*.05+t2.xyz.yzx*.035;N-=(b-p*dot(b,p))*uNear;al*=1.+uNear*((mm-.5)*.5+(m2-.5)*.7);}
 N=normalize(N);float sd=dot(p,S),nl=max(dot(N,S),0.),nv=max(dot(N,V),0.);
 nl=nl*mix(1.,1.75/(1.+nv/max(nl,.06)),.55)*smoothstep(-.03,.10,sd); // 月壤：滿月時邊緣幾乎和中央一樣亮
 float sc=0.,ht=0.;for(int i=0;i<6;i++){vec4 h=uHit[i];if(h.w<=0.)continue;float x=distance(p,h.xyz)+(a2-.5)*.10+(vn(p*17.)-.5)*.05;sc=max(sc,smoothstep(.34,.10,x));ht=max(ht,smoothstep(.17*min(h.w,1.)+.02,0.,x)*h.w*.8);}
 al*=1.-.78*sc;vec3 col=c*al*(uSunC*nl*1.55*mix(vec3(.05,.014,.008),vec3(1.),uDark)+uFill*max(dot(N,uFd),0.)+vec3(.013,.017,.024));
 if(uHp>.01){ // 裂紋：沿著之後真的會裂開的邊界長出來
  vec3 q=normalize(p+.09*sin(p.yzx*9.+vec3(1.,2.,3.))+.05*sin(p.zxy*21.));float d1=-2.,d2=-2.;for(int i=0;i<14;i++){float d=dot(q,uSd[i]);if(d>d1){d2=d1;d1=d;}else if(d>d2)d2=d;}
  float k=smoothstep(1.02,.5,vn(p*2.7+7.)+(1.-uHp)*1.1)*uHp,e=(d1-d2)/(.007+.02*k*uHp);col*=1.-.75*k*smoothstep(4.,.6,e);ht=max(ht,smoothstep(1.,0.,e)*k*.74*uHeat);}
 float en=max(dot(N,vU),0.);en*=en*smoothstep(1.75,1.05,length(vP)); // 衝進大氣：迎風面燒起來
 gl_FragColor=vec4(col+hot(max(ht,en*(.25+.55*a2+.25*vn(p*9.)))*far),1.);}
