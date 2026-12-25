precision highp float;${UNI}uniform float uFade;varying vec3 vP;
#ifdef FAR
flat varying vec3 uSunW,vCm;
#define CAM vCm
#else
uniform vec3 uSunW;
#define CAM uCam
#endif
${NOISE}
void main(){float r=length(vP),x=(r-1.34)/.91;float fw=fwidth(r),b=.5*mix(vn(vec3(r*26.,1.,2.)),.5,smoothstep(.25,.9,fw*26.))+.35*mix(vn(vec3(r*90.,4.,2.)),.5,smoothstep(.25,.9,fw*90.))+.25*mix(vn(vec3(r*300.,4.,9.)),.5,smoothstep(.25,.9,fw*300.));float gap=smoothstep(.0,.03,abs(x-.56)-.022);
 float a=smoothstep(0.,.06,x)*smoothstep(1.,.86,x)*gap*smoothstep(.22,.75,b);a*=.9+.1*vn(vec3(atan(vP.z,vP.x)*40.,r*8.,1.));if(a*uFade<.03)discard;
 float t=dot(vP,uSunW);float sh=t<0.?smoothstep(.96,1.05,length(vP-uSunW*t)):1.;
 vec3 V=normalize(CAM-vP);float fs=pow(max(-dot(V,uSunW),0.),6.),gl=step(.985,h31(floor(vec3(vP.xz*340.,1.))))*smoothstep(3.2,1.6,length(CAM-vP)); // 逆光時冰塵會透亮，靠近看得到一粒一粒的冰
 gl_FragColor=vec4(mix(vec3(.40,.64,.80),vec3(.92,.83,.70),smoothstep(.30,.72,b))*uSunC*(.02+sh*(.44+1.5*fs+1.4*gl)),a*.66*uFade);}