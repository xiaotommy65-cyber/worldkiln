precision highp float;varying vec2 vUv;uniform vec3 uPos;uniform mat3 uW;${NOISE}
#ifndef PLATE
${NEB}
#endif
vec3 dirOf(vec2 u){float t=3.14159265*(1.-u.y),p=u.x*6.2831853;return vec3(-cos(p)*sin(t),cos(t),sin(p)*sin(t));}
#ifdef PLATE
uniform vec3 uX,uY,uZ;
#define dirOf(u) normalize(uZ+uX*(u.x*2.-1.)+uY*(u.y*2.-1.))
#endif
void main(){vec3 w=dirOf(vUv),d=uW*w,o=uPos;const float H=2.8;float iy=1./(abs(d.y)<1e-4?1e-4:d.y),ta=(-H-o.y)*iy,tb=(H-o.y)*iy,t0=max(min(ta,tb),0.),t1=max(ta,tb);
 float A=dot(d.xz,d.xz)+1e-9,B=dot(o.xz,d.xz),C=dot(o.xz,o.xz)-3364.,Q=B*B-A*C;vec3 c=vec3(0.),T=vec3(1.);
 if(Q>0.){Q=sqrt(Q);t0=max(t0,(-B-Q)/A);t1=min(t1,(-B+Q)/A);if(t1>t0){bool ins=t0<.001;float jt=h31(vec3(gl_FragCoord.xy,3.)),Ln=log(t1/.03+1.);
  for(int i=0;i<${GFX.sky<1000?26:52};i++){float f=(float(i)+jt)/${GFX.sky<1000?'26.':'52.'},t=ins?.03*(exp(f*Ln)-1.):mix(t0,t1,f),dt=(ins?.03*exp(f*Ln)*Ln:t1-t0)/${GFX.sky<1000?'26.':'52.'};vec3 p=o+d*t;float r=length(p.xz),h=abs(p.y),a=atan(p.z,p.x)-log(max(r,.6)/4.)/.2236;
   float a1=pow(.5+.5*cos(2.*a),3.),a2=pow(.5+.5*cos(4.*a+1.3),4.),fl=exp(-r/9.5)*smoothstep(58.,42.,r),n=fbm(p*vec3(.75,2.2,.75)+5.,4);
   float disk=fl*exp(-h/(.3+.008*r))*(.22+.95*a1+.45*a2)*(.35+1.3*n),bul=exp(-(r*r+h*h*2.4)/6.5);
   float du=fl*exp(-h/.11)*(.3+pow(.5+.5*cos(2.*a+.75),2.))*smoothstep(.42,.72,fbm(p*vec3(1.4,5.,1.4)+31.,4))*22.;
   /* 塵埃先吃掉藍光，所以裂縫邊緣偏紅褐 */vec3 e=disk*mix(vec3(1.,.74,.5),vec3(.52,.72,1.),clamp(a1*1.1+.15,0.,1.))+vec3(1.25,.3,.42)*fl*a1*exp(-h/.12)*smoothstep(.62,.8,n)*.9+bul*vec3(1.,.72,.44)*.55;c+=T*e*dt;T*=exp(-du*dt*vec3(.86,1.,1.16));}}}
 c*=.5;c=c/(1.+c*.55);c*=.86+.28*vn(w*230.);c+=vec3(.012,.05,.058)*pow(fbm(w*1.7+20.,4),4.)+vec3(.0012,.0018,.0028);c=max(mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.3),0.);float a=0.;
#if ${GFX.real}
 c=max(mix(vec3(dot(c,vec3(.3,.5,.2))),c,.85),0.);c*=.68+.64*fbm(w*46.,5);
 // 極致畫質：空的地方就是黑的，銀河的旋臂與塵埃裂縫留得住。用亮度算倍率再乘回去，顏色比例不變；直接對三色取次方會把外臂壓不見
 {float l=dot(c,vec3(.3,.5,.2));c*=smoothstep(.02,.26,l)*(.25+.95/(1.+1.6*l));}
#else
 c=pow(c,vec3(1.32))*.95;
#endif
#ifndef PLATE
 if(uNn>0)nebulae(d,.3+.4*h31(vec3(gl_FragCoord.xy,7.)),c,a);
#endif
 gl_FragColor=vec4(c,a);}
