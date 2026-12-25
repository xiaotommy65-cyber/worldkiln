// 星雲：以星雲中心為原點、半徑為 1 的球裡走一段，累加發光與塵埃。只在烤天空時算（分條帶），不是每一幀
#define NBN 3
uniform int uNn;uniform float uNt[NBN];uniform vec4 uNo[NBN],uNs[NBN],uNq[NBN];uniform vec3 uNa[NBN],uNb[NBN],uNc[NBN]; // uNo 位置與濃度、uNs 種子與細緻度、uNq 絲狀、空洞、外殼、塵埃，uNt 濃度
vec3 vn3(vec3 p){return vec3(vn(p),vn(p.zxy+17.3),vn(p.yzx+41.7))-.5;}
vec4 neb(vec3 o,vec3 d,int k,float j){float B=dot(o,d),Q=B*B-dot(o,o)+1.;if(Q<=0.)return vec4(0.,0.,0.,1.);Q=sqrt(Q);float a=max(-B-Q,0.),b=-B+Q;if(b<=a)return vec4(0.,0.,0.,1.);
 vec4 s=uNs[k],q4=uNq[k];float N=${GFX.sky<1000?'16.':'32.'},dt=(b-a)/N,T=1.;vec3 e=vec3(0.);bool sh=q4.z>.5;
 for(int i=0;i<${GFX.sky<1000?16:32}+uZ;i++){vec3 p=o+d*(a+(float(i)+j)*dt);float r=length(p);if(r>1.)continue;
  // 先把座標揉過兩次，紋路才會捲、會流，不是一格一格的
  vec3 q=p*s.w+s.xyz,w=vn3(q*.9),v=vn3(q*2.3+w*2.);q+=w*1.7+v*.55;
  float n=fbm(q,5),g=sh?rdg(q*.8+7.,3):fbm(q*3.3+v*1.5+7.,4),f=sh?g*g*.75+n*.3:n*.5+g*.5+(abs(g-n)-.1)*q4.x*.5,y=r+(w.x+w.y)*.85,gap=smoothstep(-.26,.10,w.z+w.x*.4);
  float env=sh?exp(-pow(max(abs(r-.80+w.x*.22)-.015,0.)/.07,2.)):(1.-smoothstep(.45,1.05,y))*smoothstep(1.,.86,r)*smoothstep(q4.y*.5,q4.y*1.3,y);env*=sh?.06+gap:.07+gap;
  float den=env*(sh?smoothstep(.30,.66,f)*6.:smoothstep(.40,.64,f)*3.2)*uNt[k],du=q4.w*env*smoothstep(.50,.66,fbm(q*1.9+v+50.,4))*15.;
  vec3 c=mix(uNb[k],uNa[k],sh?smoothstep(-.12,.14,v.x+w.y*.6):smoothstep(.25,.70,y+(n-.5)*.9));c+=uNc[k]*pow(f,4.)*(sh?2.2:1.5);
  e+=T*den*c*(sh?.8:.62+.20/(r*r*3.+.16))*dt;if(!sh){float h=(f-.47)*20.;e+=T*env*exp(-h*h)*uNc[k]*uNt[k]*.35*dt;} // 雲的邊緣被照亮的一線
  else e+=T*uNb[k]*vec3(.7,.7,1.3)*.07*smoothstep(.8,.1,r)*n*dt;T*=exp(-(den*.35+du)*dt);}
 return vec4(e*uNo[k].w,mix(1.,T,uNo[k].w));}
// 由遠到近疊在銀河前面；a 是這裡有多少星雲，sky.frag 只在有星雲的地方補細紋
void nebulae(vec3 d,float j,inout vec3 c,inout float a){for(int k=0;k<NBN+uZ;k++){if(k>=uNn)break;vec4 e=neb(uNo[k].xyz,d,k,j);vec3 l=e.rgb;l=pow(l,vec3(1.6))*1.7;l=l/(1.+max(l.r,max(l.g,l.b))*.55);c=c*e.a+l;a=max(a*e.a,clamp(dot(l,vec3(1.8)),0.,1.));}}
