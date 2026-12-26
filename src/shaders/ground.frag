varying vec3 vP;varying float vB,vF;uniform sampler2D tC,tS;uniform vec3 uSunC,uAmb,uRock,uSand,uDeep,uShoal,uHot;uniform vec4 uMix;uniform float uLot,uShade;
uniform highp sampler2DShadow tSh;uniform mat4 uShM;uniform float uShOn;
// 房子、樹與機甲投在地上的影子
float shd(vec3 p,float nl){vec3 q=(uShM*vec4(p,1.)).xyz;if(uShOn<.5||max(abs(q.x-.5),abs(q.y-.5))>.495)return 1.;q.z-=.0012+.002*(1.-nl);float s=0.;for(int i=0;i<4;i++)s+=texture(tSh,vec3(q.xy+(vec2(i&1,i>>1)-.5)*.0011,q.z));
 vec2 e=abs(q.xy-.5);return mix(s*.25,1.,smoothstep(.40,.49,max(e.x,e.y)));}
float ggx(float nh,float a){float d=nh*nh*(a*a-1.)+1.;return a*a/(d*d);}
void main(){vec3 v=vP-cameraPosition;float D=length(v);vec3 V=-v/D;vec2 p=vP.xz;float px=D*.0011/max(abs(V.y),.12);
 vec4 S;if(vF>0.)S=texture2D(tS,p/(CELL*RING));if(vF<1.){vec2 g,u=p/(FC*FN)+.5;float e=1./FN;g=vec2(texture2D(tF,u+vec2(e,0.)).x-texture2D(tF,u-vec2(e,0.)).x,texture2D(tF,u+vec2(0.,e)).x-texture2D(tF,u-vec2(0.,e)).x)/(2.*FC);S=mix(vec4(g,1.,.8),S,vF);}
 vec2 fu=p/(FC*FN)+.5;vec4 F=texture2D(tF,fu);float big=length(S.xy),ro=mix(.07,1.,smoothstep(.06,.75,big))*uMix.w*(1.-.96*F.z);
 vec2 g=S.xy;float near=smoothstep(1500.,300.,D),n1=.5,n2=.5,hi=0.;
 for(int i=0;i<2;i++){vec4 G=uGr[i];vec4 t=texture2D(tN,vec2(G.z*p.x-G.w*p.y,G.w*p.x+G.z*p.y)/G.x);vec2 s=t.gb*ro*G.y/G.x;g+=vec2(G.z*s.x+G.w*s.y,-G.w*s.x+G.z*s.y);if(i==0)n1=t.a;else n2=t.a;hi+=(t.r-.5)*(i==0?.5:.6);}
 float st=length(g),rk=smoothstep(uMix.x,uMix.x+.42,st+(n1-.5)*.55);
 // 更近的細節：兩公尺到十幾公分。陡坡改用側面貼，才不會被拉長
 vec4 d1=vec4(.5,0.,0.,.5),d2=d1;if(near>0.){vec2 q=rk>.5?(abs(g.x)>abs(g.y)?vec2(vP.z,vP.y):vec2(vP.x,vP.y)):p;d1=texture2D(tN,q/43.);d2=texture2D(tN,q/7.3+.3);g+=near*(d1.gb*.030+d2.gb*.012*smoothstep(160.,40.,D))*mix(.35,1.,rk);}
 vec3 n=normalize(vec3(-g.x,1.,-g.y));
 // 顏色的大勢來自太空看到的那張圖
 vec4 C=texture2D(tC,fu+(vec2(n1,n2)-.5)*.0032);vec3 al=C.rgb*C.rgb;float lu=dot(al,vec3(.3,.6,.1));al=max(mix(vec3(lu),al,.92),.004)*mix(1.,.85,near);
 float fz=mix(.5,d1.a*.6+d2.a*.4,near);al*=(.62+.42*n1+.36*n2)*(.74+.52*fz);
 vec3 rc=uRock*(.55+.75*n2)*(.72+.56*fz);rc*=.88+.24*texture2D(tN,vec2(vP.y/210.+n2*.12,.37)).a*smoothstep(.45,.9,st)*2.-.24*smoothstep(.45,.9,st)*.5; // 岩層
 al=mix(al,rc,rk*uMix.y);al=mix(al,al*vec3(1.12,.96,.72),(1.-rk)*uMix.z*smoothstep(.45,.65,n2));al*=1.+hi*.35;
 float gl=0.;vec3 em=vec3(0.);
#ifdef SEA
 al=mix(al,uSand*(.75+.5*fz),smoothstep(7.,2.,vB+(n1-.5)*7.)*(1.-rk));al*=mix(1.,.45,smoothstep(2.2,.3,vB)); // 沙灘，浪打到的地方是濕的
#endif
 // 街道：和房子同一組格子
 float ct=smoothstep(.12,.45,F.z)*(1.-C.a)*smoothstep(.46,.26,big);if(ct>0.){vec2 q=p/uLot,f=abs(fract(q)-.5),w=vec2(px/uLot)+.004;vec2 r=smoothstep(.405-w,.405+w,f);float rd=max(r.x,r.y),ln=max(smoothstep(.482-w.x,.490+w.x,f.x)*(1.-r.y)*step(.4,fract(p.y/9.)),smoothstep(.482-w.y,.490+w.y,f.y)*(1.-r.x)*step(.4,fract(p.x/9.)))*smoothstep(900.,200.,D);
  vec2 id=hs(ivec2(floor(q)),7);vec3 pv=mix(vec3(.13,.13,.125)*(.75+.5*id.x),vec3(.042,.044,.048),rd)*(.7+.6*fz);pv=mix(pv,vec3(.42,.36,.2),ln*.8);
  // 房子只立到九百公尺，更遠的用屋頂的顏色代替，從高處看才是一整片城市
  vec2 rf=hs(ivec2(floor(q)),300);float fa=smoothstep(760.,980.,max(abs(p.x-uAt.x),abs(p.y-uAt.y)))*(1.-rd)*step(rf.x,smoothstep(.10,.75,F.z)*.92);vec2 h2=hs(ivec2(floor(q)),61),in2=step(abs(fract(q)-.5),vec2(.33));
  pv=mix(pv,mix(vec3(.16,.155,.15),vec3(.07,.085,.10),step(.45,h2.x))*(.6+h2.y),fa*in2.x*in2.y);al=mix(al,pv,ct*(1.-rk));gl=ct*.25;}
 // 被轟炸過的地方：焦黑，縫裡還是紅的
 if(C.a>.02){al=mix(al,vec3(.022,.019,.018)*(.6+fz),smoothstep(.05,.6,C.a)*.92);em+=vec3(2.4,.42,.05)*smoothstep(.55,.95,C.a)*smoothstep(.60,.78,n1*.5+d1.a*.5)*(.6+.4*sin(uT*1.3+n2*20.));}
 vec2 cw=p*.00011+uT*vec2(.0009,.0004)+uSun.xz*.09;float cl=1.-.62*uShade*smoothstep(.50,.68,texture2D(tN,cw).a*.65+texture2D(tN,cw*2.7+.4).a*.35); // 雲影
 float nl=max(dot(n,uSun),0.),sh=S.z*cl;if(D<520.&&nl>0.)sh*=shd(vP,nl);
 float sky=.5+.5*n.y;vec3 c=al*(uSunC*nl*sh+uAmb*(sky*S.w)*(1.-.35*rk*(1.-fz))+uSunC*.09*(1.-S.w*.6)*max(uSun.y,.2)*S.w)+em;
 if(gl>0.||rk>0.){vec3 h=normalize(uSun+V);c+=uSunC*sh*nl*ggx(max(dot(n,h),0.),.42)*.035*max(gl,rk*.5);}
#ifdef SEA
 if(vB<0.){float dp=-vB; // 水面：淺處看得到底，浪推上岸有白沫
  vec2 w1=p/61.+uT*vec2(.021,.013),w2=p/17.-uT*vec2(.03,-.022),w3=p/190.+uT*vec2(-.006,.008);float fd=smoothstep(2600.,200.,D);vec4 a=texture2D(tN,w1),b=texture2D(tN,w2),e=texture2D(tN,w3);
  vec2 s=(a.gb*.011+e.gb*.012)*mix(.4,1.,fd)+b.gb*.009*fd;vec3 m=normalize(vec3(-s.x,1.,-s.y));float nv=max(dot(m,V),.02),fr=.02+.98*pow(1.-nv,5.);
#ifdef HOT
  vec4 e2=texture2D(tN,p/1130.+uT*.0007);float cr=e2.a*.45+e.a*.35+mix(.5,a.a,fd)*.2,k=smoothstep(.56,.43,cr);c=mix(vec3(.030,.018,.015)*(.5+fz),uHot*(.35+1.7*smoothstep(.50,.36,cr)),k)+uHot*.4*smoothstep(3.,0.,dp);
#else
  vec3 R=reflect(-V,m);R.y=abs(R.y);vec3 se=mix(uShoal,uDeep,1.-exp(-dp*.11)),h=normalize(uSun+V);se*=(uSunC*.32*max(uSun.y,.25)*sh+uAmb*.8);se=mix(c*vec3(.55,.8,.85),se,1.-exp(-dp*.5));
  float ft=dp+(e.a-.5)*3.+sin(uT*.7+n1*9.)*.7,fo=smoothstep(2.6,.4,ft)*smoothstep(.42,.60,b.a+.12)+smoothstep(.70,.80,b.a*.5+a.a*.5)*.25*fd;
  c=mix(se,airCol(R),fr*mix(.75,1.,fd))+uSunC*sh*min(ggx(max(dot(m,h),0.),mix(.16,.07,fd)),60.)*fr*1.6;c=mix(c,uSunC*.30*sh+uAmb*.6,clamp(fo,0.,1.)*.8);
#endif
 }
#endif
 gl_FragColor=vec4(haze(c,v,vP.y),1.);}
