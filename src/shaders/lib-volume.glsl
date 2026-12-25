// 低空立體雲：沿視線走一趟雲殼。精緻（clouds.frag）與極致（clouds-real.frag）共用，要先有 UNI 與 fy()
#ifdef VOL
uniform float uVol;uniform sampler2D tPuff;float lc;vec2 du;
vec4 tx2(sampler2D s,vec2 u){return uVol>0.?textureLod(s,u,max(lc+${GFX.map>2048?'10.4':'9.4'},0.)):texture2D(s,u);}
vec2 puff(vec3 p,float f){vec3 w=p*p;w*=w;w*=w;w/=w.x+w.y+w.z;w=max(w-.05,0.);w/=w.x+w.y+w.z;p=p*f+vec3(uTime*.0025,0.,uTime*.0014);float l=max(lc+log2(f)+9.,0.);vec2 a=vec2(0.);
 if(w.x>0.)a+=textureLod(tPuff,p.yz,l).rg*w.x;if(w.y>0.)a+=textureLod(tPuff,p.zx+.37,l).rg*w.y;if(w.z>0.)a+=textureLod(tPuff,p.xy+.71,l).rg*w.z;return a;}
vec2 uvAt(vec3 n){return vec2(atan(n.z,-n.x)*.15915494,.5+asin(clamp(n.y,-1.,1.))*.31830989);}
// 這個位置在雲裡多深（以雲殼厚度為單位），負的就是在雲外
float deep(vec3 q){float R=length(q),h=(R-(1.0175-.0075*uVol))/(.022*uVol);q/=R;vec4 t=textureLod(tC,uvAt(q)+du,max(lc+${GFX.map>2048?'10.4':'9.4'},0.));float c=t.r*(.62+.6*t.g),k=0.;if(c>.012){float x=puff(q+h*.003,7.).r;k=smoothstep(.30,1.05,c*.85+x*min(.52,c*9.-.108))*(.3+.8*x);}h-=.2;return k*.85-(h>0.?h:-h*3.)-.04;}
// p、vu 換成雲裡看到的那一點；回傳濃度，vh 高度，lit 照到多少陽光
float march(inout vec3 p,inout vec2 vu,vec3 vr,out float vh,out float lit){float va=0.;vh=0.;lit=1.;
vec3 dx=dFdx(vP),dy=dFdy(vP);lc=.25*log2(max(dot(dx,dx)*dot(dy,dy),1e-24));du=vUv-uvAt(p);du.x-=floor(du.x+.5);vec2 dr=du;du.x+=uCloudRot;
  float b=dot(uCam,vr),c=b*b-dot(uCam,uCam),Rt=1.0175+.0145*uVol,Rb=1.0175-.0075*uVol,q=c+Rt*Rt;if(q<=0.)discard;q=sqrt(q);float a=max(-b-q,0.),e=c+Rb*Rb,z=e>0.?-b-sqrt(e):-b+q,ds=(z-a)/float(VOL),s0=deep(uCam+vr*a),T=1.,w=0.,m=0.;
  for(int i=1;i<=VOL;i++){float x=a+ds*float(i),s1=deep(uCam+vr*x),u=max(s0,0.),v=max(s1,0.),g=s0*s1<0.?(u+v)*(u+v)*.5/abs(s0-s1):(u+v)*.5,o=1.-exp(-g*ds*620.);
   float e0=s0<0.&&s1>0.?s0/(s0-s1):0.,e1=s1<0.&&s0>0.?s0/(s0-s1):1.,at=x-ds+ds*mix(e0,e1,.5-.28*o);m+=T*o*at;w+=T*o;T*=1.-o;s0=s1;if(T<.02)break;}
  va=w;vec3 P=uCam+vr*(w>.001?m/w:a);float R=length(P);vh=clamp((R-Rb)/(Rt-Rb),0.,1.);p=P/R;
  if(w>.01){lit=exp(-4.*max(deep(P+uSun*.005),0.)-3.*max(deep(P+uSun*.014),0.));}
  vu=uvAt(p)+dr;return va;}
#else
#define tx2 texture2D
#endif
