precision highp float;varying vec2 q;uniform vec3 uC;uniform float uI,uCo,uTime,uNr;uniform int uK;${NOISE}void main(){float r=length(q);if(r>1.)discard;float a=atan(q.y,q.x),hh=r/uCo-1.,pr=0.;
 if(uK==1){ // 紅巨星：沒有清楚的邊，外層大氣一路稀薄出去，偶爾有一團被吹走的塵埃
  vec2 u=q/max(r,1e-4);float n=fbm(vec3(u*1.7,uTime*.006),4),z=rdg(vec3(u*3.2,hh*1.6-uTime*.008),4),e=max(hh,0.),ex=smoothstep(.0,.05,hh);vec3 c=vec3(1.,.17,.045)*(exp(-e*(26.-14.*n))*.55+exp(-e*(5.2-2.6*n))*.20*(.35+1.1*z)*ex)+vec3(.8,.26,.10)*exp(-e*1.7)*.055;
  gl_FragColor=vec4(mix(vec3(1.)*smoothstep(uCo*1.25,uCo*.8,r)*4.*uC+uC*exp(-max(r-uCo,0.)*9.)*.8,c,uNr)*smoothstep(1.,.45,r)*uI*1.2,1.);return;}
 if(uNr>0.&&uK==0&&hh>-.05){vec2 u=q/r;float n=fbm(vec3(u*3.2,uTime*.012),4),l=.03+.34*smoothstep(.5,.72,n),z=rdg(vec3(u*5.5,hh*4.5-uTime*.03),4);pr=pow(z,2.4)*smoothstep(l,l*.2,hh)*smoothstep(-.03,.005,hh)*smoothstep(.47,.56,n)*uNr;}
 float e=max(r-uCo,0.),g=uCo*uCo/(r*r+uCo*uCo*.6);vec3 rim=uK==0?vec3(1.4,.3,.1):vec3(1.);
 gl_FragColor=vec4((vec3(1.)*smoothstep(uCo*1.25,uCo*.8,r)*6.*(1.-uNr)+pow(uC,vec3(3.))*vec3(3.4,.92,.26)*pr*2.4+rim*uC*exp(-max(hh,0.)*60.)*uNr*.5+mix((mix(vec3(1.),uC,.35)*(exp(-e*26.)*2.2+g*.9)+uC*exp(-e*7.)*.16+vec3(.35,.62,1.)*(exp(-abs(q.y)*110.)*exp(-abs(q.x)*2.6)*.9+exp(-e*3.2)*.035)),uC*exp(-e*15.)*.42+uC*uC*uC*exp(-e*4.5)*.09,uNr))*smoothstep(1.,.35,r)*uI,1.);}
