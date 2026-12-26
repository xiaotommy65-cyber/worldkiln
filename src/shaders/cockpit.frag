precision highp float;varying float vM;varying vec3 vO,vV;uniform vec3 uSunV,uSunC,uFill,uFd,uEmb;uniform float uCh,uTime,uWarn,uLit;varying vec2 vQ;uniform sampler2D t0,t1,t2;uniform float uV[3];${NOISE}
#ifdef PIKE
uniform vec2 uPl;${PLASMA}
#endif
// 錶面
vec3 dial(int k,vec2 q){vec2 p=q*2.-1.;float r=length(p);vec3 c=pow((k==0?texture2D(t0,q):k==1?texture2D(t1,q):texture2D(t2,q)).rgb,vec3(2.2));float a=atan(p.x,p.y),x=(a/3.14159265+.75)/1.5,on=step(x,uV[k])*step(0.,x)*step(.74,r)*step(r,.86);c+=vec3(1.25,.36,.06)*on;float g=smoothstep(.02,.0,abs(p.y-p.x*.5-.42)-.10)*.035*step(r,.95);return c*1.02+g;}
// 座艙內裝：磨損的石墨漆、橡膠、裸金屬。陽光從窗外斜射進來，窗外星球的顏色染在朝外的面上，儀表的小燈照亮附近
void main(){vec3 n=normalize(cross(dFdx(vV),dFdy(vV))),V=-normalize(vV);if(dot(n,V)<0.)n=-n;float id=floor(vM+.5);if(id>10.5){float k=vQ.x,y=abs(sin(vQ.y*6.2831853*2.));gl_FragColor=vec4(mix(vec3(.08,.34,.86),vec3(2.,.35,.06),uWarn*step(0.,sin(uTime*18.)))*uLit*exp(-pow((k-.62)*5.,2.))*(.25+.75*y*y)*.6,smoothstep(0.,1.,k));return;}if(id>9.5){gl_FragColor=vec4(mix(vec3(.40,.80,1.45),vec3(2.2,.5,.1),uWarn*step(0.,sin(uTime*18.)))*uLit,1.);return;}if(id>6.5){gl_FragColor=vec4(dial(int(id)-7,vQ),1.);return;}
 float w=fbm(vO*vec3(9.,9.,5.),4),s=vn(vO*vec3(160.,14.,90.)),chip=smoothstep(.74,.80,w*.72+s*.38)*(id<.5?.22:1.);vec3 al;float gl,m=0.;
 if(id<.5){al=mix(vec3(.066,.078,.083),vec3(.080,.092,.096),w)*(.86+.28*s);al=mix(al,vec3(.26,.27,.265),chip*.55);gl=.55+chip*.8;}
 else if(id<1.5){al=vec3(.014,.016,.017)*(.7+.6*w);gl=.18;}
 else if(id<2.5){al=vec3(.20,.21,.205)*(.7+.5*s);gl=1.5;}
 else if(id<3.5){al=mix(vec3(.60,.125,.016),vec3(.22,.21,.20),chip*.8)*(.8+.3*w);gl=.7;}
 else{al=vec3(.02);gl=.4;m=id<4.5?1.:id<5.5?2.:3.;}
 float d=max(dot(n,uSunV),0.),sh=smoothstep(-.25,.35,uSunV.z*-1.+.25)*.55+.45*smoothstep(.0,.6,n.y);
 vec3 c=al*(uSunC*d*1.9*sh+uFill*(max(dot(n,uFd),0.)*1.6+.25)+vec3(.050,.060,.066)*(.55+.45*n.y+.25*n.z));
 c+=uSunC*pow(max(dot(n,normalize(uSunV+V)),0.),38.)*gl*d*sh*.55;c+=(uFill*1.2+vec3(.03,.04,.045))*pow(1.-max(dot(n,V),0.),3.)*gl*.35;
 {float w=.5+.5*dot(n,uFd);c+=uEmb*(al*w*w*3.2+pow(1.-max(dot(n,V),0.),3.)*w*gl*.16);}                                  // 岩漿的紅光
 c+=al*vec3(3.4,1.5,.5)*uCh*max(dot(n,normalize(vec3(0.,-.25,-1.)-vO*.3)),0.)*1.6;                 // 開火的火光照進來
 if(m>.5&&m<1.5)c=vec3(1.9,1.2,.55)*(.55+.15*sin(uTime*2.+vO.x*90.))+vec3(2.6,.5,.1)*uWarn*step(0.,sin(uTime*18.)); // 琥珀小燈，被瞄準時閃紅
 if(m>1.5&&m<2.5)c=vec3(.85,1.05,1.)*.75;if(m>2.5)c=vec3(2.6,.62,.10);

#ifdef PIKE
 {float b=vn(vec3(vO.xy*22.,vO.z*16.+uTime*2.4)),f=1.-max(dot(n,V),0.),ht=clamp(uPl.x-1.,0.,2.);if(id==2.)c=plasma(min(.7+ht*.5,1.7))*(.4+.4*b)*uPl.y;c+=(plasma(.12+ht*.3)*f*f*.7+plasma(.8+ht*.45)*smoothstep(.5,.85,b)*.16)*uPl.y*min(uPl.x,1.);}
#endif
 gl_FragColor=vec4(c,1.);}
