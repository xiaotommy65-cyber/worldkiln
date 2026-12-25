// 星雲：以星雲中心為原點、半徑為 1 的球裡走一段，累加發光與塵埃。只在烤天空時算（分條帶），不是每一幀
#define NBN 3
uniform int uNn;uniform vec4 uNo[NBN],uNs[NBN],uNq[NBN];uniform vec3 uNa[NBN],uNb[NBN],uNc[NBN]; // uNo 位置與濃度、uNs 種子與細緻度、uNq 絲狀、空洞、外殼、塵埃
vec4 neb(vec3 o,vec3 d,int k,float j){float B=dot(o,d),Q=B*B-dot(o,o)+1.;if(Q<=0.)return vec4(0.,0.,0.,1.);Q=sqrt(Q);float a=max(-B-Q,0.),b=-B+Q;if(b<=a)return vec4(0.,0.,0.,1.);
 vec4 s=uNs[k],q4=uNq[k];float N=${GFX.sky<1000?'16.':'30.'},dt=(b-a)/N,T=1.;vec3 e=vec3(0.);
 for(int i=0;i<${GFX.sky<1000?16:30}+uZ;i++){vec3 p=o+d*(a+(float(i)+j)*dt);float r=length(p);if(r>1.)continue;
  vec3 q=p*s.w+s.xyz;vec3 w=vec3(vn(q*1.3+3.),vn(q*1.3+17.),vn(q*1.3+41.))-.5;q+=w*1.5;
  float n=fbm(q,4),m=q4.x>.95?0.:n,g=rdg(q*1.25+7.,5),f=mix(m,g,q4.x),y=r+(w.x+w.y)*.38;
  float env=q4.z>.5?exp(-pow(max(abs(r-.80+w.x*.16)-.02,0.)/.075,2.)):(1.-smoothstep(.42,.98,y))*smoothstep(q4.y*.45,q4.y*1.1,y);
  float den=env*smoothstep(.40,.80,f)*(q4.z>.5?5.:1.6),du=q4.w*env*smoothstep(.50,.68,fbm(q*1.7+50.,4))*11.;
  vec3 c=mix(uNb[k],uNa[k],q4.z>.5?smoothstep(.38,.62,vn(q*1.1+90.)):smoothstep(.22,.72,y+(n-.5)*.5));c+=uNc[k]*pow(f,5.)*1.6;
  e+=T*den*c*(q4.z>.5?1.:.55+.30/(r*r*3.+.22))*dt;if(q4.z>.5)e+=T*uNb[k]*.10*smoothstep(.8,.2,r)*(.4+n)*dt;T*=exp(-(den*.5+du)*dt);}
 return vec4(e*uNo[k].w,mix(1.,T,uNo[k].w));}
// 由遠到近疊在銀河前面；a 是這裡有多少星雲，sky.frag 只在有星雲的地方補細紋
void nebulae(vec3 d,float j,inout vec3 c,inout float a){for(int k=0;k<NBN+uZ;k++){if(k>=uNn)break;vec4 e=neb(uNo[k].xyz,d,k,j);vec3 l=e.rgb*1.15;l=l/(1.+max(l.r,max(l.g,l.b))*.42);c=c*e.a+l;a=max(a*e.a,clamp(dot(l,vec3(1.4))+(1.-e.a),0.,1.));}}
