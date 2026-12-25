// 光怎麼繞過黑洞已經在 sim/bend.ts 算成表：uPath 每列一條光線、存 1/r 與速度偏離切線的角度，uTurn 是總共繞過多少。這裡只查，不自己走
uniform sampler2D uPath,uTurn;const float FAR=15.,EDGE=2.5980762,WB=15.5264;
float row(float B){float d=B-EDGE;return .5+.5*sign(d)*pow(abs(d)/(d<0.?EDGE:WB-EDGE),.33333333);}
vec2 at(float s,float x){vec2 z=vec2(textureSize(uPath,0));return textureLod(uPath,(vec2(clamp(x,0.,1.),s)*(z-1.)+.5)/z,0.).rg;}
void main(){vec3 v=normalize(vR),p=uO;float b=dot(p,v),q=b*b-dot(p,p)+FAR*FAR;if(q<0.)discard;float en=-b-sqrt(q);bool ins=en<=0.;if(!ins)p+=v*en;else if(-b+sqrt(q)<0.)discard;
 float imp=length(uO-v*b),r=length(p),u=1./r,B=inversesqrt(max(1./max(imp*imp,1e-6)-u*u*u,1./(WB*WB))),s=row(B),k=s*float(textureSize(uTurn,0).x-1);int i0=int(min(k,float(textureSize(uTurn,0).x-2)));bool fall=B<EDGE;
 // 臨界兩側的表存的東西不同，內插不能跨過去
 float a0=texelFetch(uTurn,ivec2(i0,0),0).r,a1=texelFetch(uTurn,ivec2(i0+1,0),0).r,mid=float(textureSize(uTurn,0).x/2)-.5;if(float(i0)<mid&&float(i0+1)>mid){if(fall)a1=a0;else a0=a1;}
 float T0=atan(sqrt(max(1./(B*B)-1./(FAR*FAR)+1./(FAR*FAR*FAR),0.)),1./FAR),E=mix(a0,a1,k-float(i0))+(fall?0.:2.*T0),f0=0.,dir=1.,end=E;
 vec3 X=p*u,Y=v-X*dot(v,X);Y*=inversesqrt(max(dot(Y,Y),1e-12));
 if(ins){ // 鏡頭已經在裡面：先找出自己站在這條路徑的哪一點。往外的光把路徑倒過來走
  float t=atan(-dot(v,X),dot(v,Y)),lo=0.,hi=1.;bool back=fall&&t<0.;for(int i=0;i<8;i++){float m=(lo+hi)*.5;vec2 a=at(s,m);if(fall?a.x<u:a.y>t)lo=m;else hi=m;}
  vec2 a=at(s,lo),c=at(s,hi);float g=fall?(u-a.x)/max(c.x-a.x,1e-6):(a.y-t)/max(a.y-c.y,1e-6);f0=mix(lo,hi,clamp(g,0.,1.))*E;if(back){dir=-1.;end=f0;fall=false;}else end=E-f0;}
 vec3 col=vec3(0.),e1=normalize(cross(uAx,vec3(0.,0.,1.))),e2=cross(uAx,e1);float T=1.,cr=1.,h=atan(-dot(X,uAx),dot(Y,uAx));if(h<0.)h+=3.14159265;
 for(int i=0;i<2;i++){if(h>end)break; // 每繞半圈穿過盤面一次；第三次以後暗到看不見
  vec2 a=at(s,(f0+dir*h)/E);float R=1./a.x;vec3 n=X*cos(h)+Y*sin(h),t=Y*cos(h)-X*sin(h),c=n*R,w=t*cos(a.y)-n*dir*sin(a.y);
  if(R>2.3&&R<8.){float x=clamp((R-2.3)/5.7,0.,1.),a=atan(dot(c,e2),dot(c,e1))+uTime*5./pow(R,1.5);vec2 k=vec2(cos(a),sin(a));float n=fbm(vec3(k*R*.9,R*2.6),4)*.65+.35*vn(vec3(k*1.5,R*7.)),d=smoothstep(0.,.07,x)*(1.-x)*sqrt(1.-x)*smoothstep(.18,.75,n+.25*(1.-x));
   float be=.62/sqrt(max(R-1.,.3)),dp=1./(1.+be*dot(normalize(cross(uAx,c)),w));vec3 cl=mix(vec3(1.7,1.5,1.35),mix(vec3(2.,.86,.28),vec3(.8,.14,.05),smoothstep(.3,1.,x)),smoothstep(0.,.32,x));col+=T*cr*cl*d*.5*pow(dp,3.)*sqrt(1.-1./R);T*=1.-min(d*1.15,.96);}
  cr=.9*smoothstep(.06,.42,abs(imp-2.6));h+=3.14159265;}
 float ed=smoothstep(14.6,9.,imp),al=1.;if(!fall){float g=end+1.5707963-T0;vec3 n=X*cos(g)+Y*sin(g);vec2 c=vec2(atan(n.z,-n.x)/6.2831853,1.-acos(clamp(n.y,-1.,1.))/3.14159265);col+=T*mix(texture2D(t0,c).rgb,texture2D(t1,c).rgb,uMix)*ed*smoothstep(2.6,2.95,imp);al=1.-T*(1.-ed);}
 if(!(dot(col,col)<1e6)){col=vec3(0.);}gl_FragColor=vec4(col,al);}
