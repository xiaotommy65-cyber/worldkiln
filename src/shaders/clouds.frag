precision highp float;${UNI}varying vec2 vUv;varying vec3 vP;${NOISE}${RAMP}${TRI}
// 低空立體雲（只有精緻畫質會編進來，uVol 是 0 時走原本那一層）。雲是殼裡的一塊塊凸起：底平、頂鼓，厚度跟著雲量走。
// 沿視線分 VOL 段，每段用兩端的深淺直接積分，所以段數少也沒有分層條紋，不必撒雜點
#ifdef VOL
uniform float uVol;uniform sampler2D tPuff;float lc;vec2 du;
vec4 tx2(sampler2D s,vec2 u){return uVol>0.?textureLod(s,u,max(lc+${GFX.map>2048?'10.4':'9.4'},0.)):texture2D(s,u);}
vec2 puff(vec3 p,float f){vec3 w=p*p;w*=w;w*=w;w/=w.x+w.y+w.z;w=max(w-.05,0.);w/=w.x+w.y+w.z;p=p*f+vec3(uTime*.0025,0.,uTime*.0014);float l=max(lc+log2(f)+9.,0.);vec2 a=vec2(0.);
 if(w.x>0.)a+=textureLod(tPuff,p.yz,l).rg*w.x;if(w.y>0.)a+=textureLod(tPuff,p.zx+.37,l).rg*w.y;if(w.z>0.)a+=textureLod(tPuff,p.xy+.71,l).rg*w.z;return a;}
vec2 uvAt(vec3 n){return vec2(atan(n.z,-n.x)*.15915494,.5+asin(clamp(n.y,-1.,1.))*.31830989);}
// 這個位置在雲裡多深（以雲殼厚度為單位），負的就是在雲外
float deep(vec3 q){float R=length(q),h=(R-(1.0175-.0075*uVol))/(.022*uVol);q/=R;vec4 t=textureLod(tC,uvAt(q)+du,max(lc+${GFX.map>2048?'10.4':'9.4'},0.));float c=t.r*(.62+.6*t.g),k=0.;if(c>.012){float x=puff(q+h*.003,7.).r;k=smoothstep(.30,1.05,c*.85+x*min(.52,c*9.-.108))*(.3+.8*x);}h-=.2;return k*.85-(h>0.?h:-h*3.)-.04;}
#else
#define tx2 texture2D
#endif
void main(){vec3 p=normalize(vP);vec2 vu=vUv;
#ifdef VOL
 float va=0.,vh=0.,lit=1.;vec3 vr=normalize(vP-uCam);if(uVol>0.){vec3 dx=dFdx(vP),dy=dFdy(vP);lc=.25*log2(max(dot(dx,dx)*dot(dy,dy),1e-24));du=vUv-uvAt(p);du.x-=floor(du.x+.5);vec2 dr=du;du.x+=uCloudRot;
  float b=dot(uCam,vr),c=b*b-dot(uCam,uCam),Rt=1.0175+.0145*uVol,Rb=1.0175-.0075*uVol,q=c+Rt*Rt;if(q<=0.)discard;q=sqrt(q);float a=max(-b-q,0.),e=c+Rb*Rb,z=e>0.?-b-sqrt(e):-b+q,ds=(z-a)/float(VOL),s0=deep(uCam+vr*a),T=1.,w=0.,m=0.;
  for(int i=1;i<=VOL;i++){float x=a+ds*float(i),s1=deep(uCam+vr*x),u=max(s0,0.),v=max(s1,0.),g=s0*s1<0.?(u+v)*(u+v)*.5/abs(s0-s1):(u+v)*.5,o=1.-exp(-g*ds*620.);
   float e0=s0<0.&&s1>0.?s0/(s0-s1):0.,e1=s1<0.&&s0>0.?s0/(s0-s1):1.,at=x-ds+ds*mix(e0,e1,.5-.28*o);m+=T*o*at;w+=T*o;T*=1.-o;s0=s1;if(T<.02)break;}
  va=w;vec3 P=uCam+vr*(w>.001?m/w:a);float R=length(P);vh=clamp((R-Rb)/(Rt-Rb),0.,1.);p=P/R;
  if(w>.01){lit=exp(-4.*max(deep(P+uSun*.005),0.)-3.*max(deep(P+uSun*.014),0.));}
  vu=uvAt(p)+dr;}
#endif
 vec2 cu=vu+vec2(uCloudRot,0.);vec4 t=tx2(tC,cu);float keep=1.-smoothstep(uHeal-.01,uHeal+.01,p.y);
 vec3 d=tx2(tD,fy(vu)).rgb*keep;float h=tx2(tH,fy(vu)).r*keep;
 // 沒有雲也沒有落塵的地方（通常是半顆星球）完全透明，不必算。以 2×2 像素為單位一起跳，後面自動算模糊層級才不會出錯
 float on=t.r*uCloud>0.||d.b>.2?1.:0.;
#ifdef VOL
 if(va>0.)on=1.; // 立體雲是沿視線累積的，腳下這一點沒有雲也可能看得到雲
#endif
 on+=abs(dFdx(on));on+=abs(dFdy(on));if(on<=0.){gl_FragColor=vec4(0.);return;}
 float s=max(sqrt(1.-p.y*p.y),.03);vec3 E=vec3(p.z,0.,-p.x)/s,No=cross(p,E);float cov=t.r*(.62+.6*t.g),nr=uLook.z*smoothstep(2.7,1.5,length(uCam));float tx=.5;if(nr>.01){
#ifdef VOL
 if(uVol>0.){if(va>.01)tx=puff(p,7.).r*.5+puff(p.zxy,31.).r*.5;}else
#endif
 {float m;vec3 q=p+vec3(uTime*.00022,0.,uTime*.00012);float a=tri(p,q,16.,m).w,b=tri(p.zxy,q.zxy,58.,m).w;tx=a*.58+b*.42;}cov*=mix(1.,smoothstep(.24,.60,tx*.80+cov*.42),nr);}
#ifdef VOL
 cov=mix(cov,va*1.08,uVol);
#endif
 for(int i=0;i<8;i++){if(i>=uAny.x)break;vec4 o=uBore[i];if(o.w<=0.)continue;float c=dot(p,o.xyz);if(uBoreD[i].x>=1.)c=abs(c);cov*=smoothstep(o.w*1.4,o.w*4.,acos(clamp(c,-1.,1.))+(t.g-.5)*.03);}cov*=1.-.8*smoothstep(.15,.8,d.b);
 float ash=smoothstep(.45,.75,t.g+.15*vn(p*9.+uTime*.05))*smoothstep(.2,.9,d.b)*.55*(1.-smoothstep(.05,.35,h));
 float push=0.;for(int i=0;i<${NW};i++){if(i>=uAny.z)break;if(uWB[i].w<=0.)continue;float x=(acos(clamp(dot(p,uWA[i].xyz),-1.,1.))-uWA[i].w)/uWB[i].w,I=min(length(uWB[i].rgb),1.),o=1.-I*smoothstep(1.,-1.,x);cov*=o;
#ifdef VOL
 if(uVol>0.)cov*=mix(1.,o*o,uVol); // 立體雲比較濃，要吹得更乾淨
#endif
 push+=I*exp(-x*x);}
 cov*=1.-smoothstep(.02,.25,h);
 float sd=dot(p,uSun);float dif=smoothstep(-.12,.5,sd)*clamp(.86+1.7*(t.r-tx2(tC,cu+vec2(dot(uSun,E)/(6.2831853*s),dot(uSun,No)/3.14159265)*.016).r),.32,1.25);
 vec3 sc=mix(vec3(1.1,.52,.3),vec3(1.3,1.28,1.25),smoothstep(-.05,.3,sd))*uSunC;
 vec3 base=mix(mix(vec3(.72,.73,.75),vec3(.30,.22,.2),uLava),vec3(.09,.08,.08),ash/(ash+cov*uCloud+.001));
 dif*=1.+nr*((tx-.45)*1.5-.22);
#ifdef VOL
 if(uVol>0.){float mu=dot(vr,uSun),hg=.5775*pow(1.4225-1.3*mu,-1.5)*.7+.96*pow(1.04+.4*mu,-1.5)*.3;dif=mix(dif,smoothstep(-.12,.4,sd)*(.2+.8*lit)*(.45+.6*vh)*(.55+.8*tx)+smoothstep(-.1,.2,sd)*hg*.25*lit*(1.25-va),uVol);}
#endif
 vec3 c=base*(sc*max(dif,0.)+vec3(.008,.012,.02)*(1.+nr*2.));
 for(int i=0;i<${NL};i++){if(i>=uAny.w)break;vec3 L=uLA[i].xyz-vP;c+=base*uLB[i]*.2/(1.+dot(L,L)*uLA[i].w*2.2);}
 float al=clamp(cov*uCloud+ash,0.,.94)*(1.-uCrit);vec3 V=normalize(uCam-vP);float ed=smoothstep(.0,.22,dot(p,V));
#ifdef VOL
 ed=mix(ed,1.,uVol);
#endif
 al*=ed;
 gl_FragColor=vec4(c+push*vec3(.35,.3,.26),al);}