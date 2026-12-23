precision highp float;varying float vM,vH;varying vec3 vO,vW,vQ;uniform vec3 uSunW,uSunC,uFill,uFd;uniform float uTime;${NOISE}
void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),V=-normalize(vW);if(dot(n,V)<0.)n=-n;float k=h31(floor(vO*vec3(140.,140.,90.))),w=vn(vO*70.);
 vec3 al=vec3(.40,.085,.050)*(.70+.45*k);float gl=.5;al=mix(al,vec3(.17,.15,.14),smoothstep(.62,.70,w)*.8);         // 氧化紅漆，磨損處露出鋼底
 if(vM>.5&&vM<1.5){al=vec3(.085,.088,.095)*(.7+.6*k);gl=1.6;}if(vM>3.5&&vM<4.5){al=vec3(.60,.52,.36)*(.8+.25*k);gl=.7;}
 al=mix(al,vec3(.62,.80,.92)*(.8+.4*w),vQ.y*.85);gl+=vQ.y*2.;al*=1.-.55*vQ.z*smoothstep(.35,.65,w);
 float d=max(dot(n,uSunW),0.),f=pow(1.-max(dot(n,V),0.),3.);vec3 h=normalize(uSunW+V),c=al*(uSunC*d*2.2+uFill*(max(dot(n,uFd),0.)+.12)+vec3(.060,.058,.062))+uSunC*pow(max(dot(n,h),0.),36.)*gl*d;
 c+=mix(vec3(.55,.26,.16),vec3(.35,.8,1.1),vQ.y)*f*.55;
 if(vM>1.5&&vM<2.5)c=vec3(2.6,1.05,.30)*(1.-vQ.y*.85);if(vM>2.5&&vM<3.5)c=mix(vec3(1.7,1.25,.45),vec3(4.2,1.3,.35)*(1.2+.5*sin(uTime*40.)),vQ.x)*(1.-vQ.y*.8);
 c+=vec3(1.6,.40,.06)*vQ.z*smoothstep(.60,.80,w)*(.6+.4*sin(uTime*9.+vO.z*50.));c=mix(c,vec3(2.6,2.3,2.),vH*.75);gl_FragColor=vec4(c,1.);}
