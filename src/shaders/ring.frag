precision highp float;${UNI}uniform float uFade;uniform vec3 uSunW;varying vec3 vP;${NOISE}
void main(){float r=length(vP),x=(r-1.34)/.91;float fw=fwidth(r),b=.5*mix(vn(vec3(r*26.,1.,2.)),.5,smoothstep(.25,.9,fw*26.))+.35*mix(vn(vec3(r*90.,4.,2.)),.5,smoothstep(.25,.9,fw*90.))+.25*mix(vn(vec3(r*300.,4.,9.)),.5,smoothstep(.25,.9,fw*300.));float gap=smoothstep(.0,.03,abs(x-.56)-.022);
 float a=smoothstep(0.,.06,x)*smoothstep(1.,.86,x)*gap*smoothstep(.22,.75,b);a*=.9+.1*vn(vec3(atan(vP.z,vP.x)*40.,r*8.,1.));if(a*uFade<.03)discard;
 float t=dot(vP,uSunW);float sh=t<0.?smoothstep(.96,1.05,length(vP-uSunW*t)):1.;
 gl_FragColor=vec4(mix(vec3(.42,.7,.86),vec3(.78,.74,.7),smoothstep(.35,.7,b))*uSunC*(.02+.42*sh),a*.62*uFade);}