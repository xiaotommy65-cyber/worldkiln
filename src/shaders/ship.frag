precision highp float;varying float vM,vB;varying vec3 vO,vW;uniform vec3 uSunW,uSunC,uFill,uFd;uniform float uCh,uTh,uTime;${NOISE}
void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),V=-normalize(vW);if(dot(n,V)<0.)n=-n;float k=h31(floor(vO*vec3(150.,150.,75.))),ln=step(.93,fract((vB>7.5?vO.y*.9:vO.z)*75.))*.35;
 vec3 al=vec3(.34,.345,.33)*(.72+.42*k)*(1.-ln);float gl=.35;if(vM>.5&&vM<1.5){al=vec3(.035,.17,.145)*(.8+.4*k);gl=1.5;}
 if(vM>4.5&&vM<5.5){al=vec3(.060,.066,.072)*(.7+.5*k);gl=1.8;}if(vM>5.5&&vM<6.5){al=vec3(.62,.13,.018)*(.85+.25*k)*(1.-ln);gl=.9;}if(vB>7.5&&vM<.5)al*=.86;
 float d=max(dot(n,uSunW),0.);vec3 h=normalize(uSunW+V);vec3 c=al*(uSunC*d*2.1+uFill*(max(dot(n,uFd),0.)+.10)+vec3(.020,.026,.034));c+=uSunC*pow(max(dot(n,h),0.),44.)*gl*d;
 c+=vec3(.25,.55,.5)*pow(1.-max(dot(n,V),0.),4.)*.10*gl;
 if(vM>1.5&&vM<2.5)c=vec3(1.9,.55,.09)*(.55+.25*sin(uTime*3.+vO.z*60.)+uCh*3.2);if(vM>2.5&&vM<3.5)c=vec3(.7,1.5,1.7)*(.5+uTh*2.6);if(vM>3.5&&vM<4.5)c=mix(vec3(.02,.03,.035),vec3(1.7,1.15,.6),step(.35,fract(vO.x*260.)));
 if(vM>6.5&&vM<7.5)c=vec3(2.9,.95,.16)*(1.+uCh);if(vM>7.5)c=mix(vec3(.55,2.6,2.2),vec3(3.2,4.2,4.),pow(max(dot(n,V),0.),1.5));
 gl_FragColor=vec4(c,1.);}