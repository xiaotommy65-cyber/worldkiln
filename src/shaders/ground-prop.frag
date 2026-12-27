varying vec3 vP,vN,vL;varying vec2 vU;flat varying vec4 vK;flat varying vec4 vS;uniform vec3 uSunC,uAmb,uRock,uCityC,uLeaf;uniform sampler2D tS,tLf;uniform sampler2DArray tM;
#if defined(FAR)&&defined(TREE)
uniform sampler2D tImp;
#endif
uniform vec3 uMe;uniform float uBig;
#ifdef HELD
// 被拔起來的樓（ground-held.vert）：立面在樓自己的座標裡算，最後才把法線轉到世界
flat varying vec4 vQ;uniform vec3 uHome;uniform float uPw;
vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
#endif
// 立面上的一個框：1 在裡面。c 中心、h 半寬、a 邊緣多糊
float pane(vec2 p,vec2 c,vec2 h,vec2 a){vec2 d=smoothstep(h+a,h-a,abs(p-c));return d.x*d.y;}
void main(){vec3 v=vP-cameraPosition;
#ifdef NEAR
#ifdef TOWN
#define GAP 17.*uBig
#else
#define GAP 8.*uBig
#endif
 // 擋在鏡頭和機甲中間的房子、樹：變成網點，看得到機甲
 {vec3 m=uMe+vec3(0.,11.*uBig,0.)-cameraPosition;float L=length(m),t=dot(v,m)/L,r=length(v-m*(t/L));if(t<L-7.*uBig&&r<GAP){float k=smoothstep(GAP,GAP*.8,r)*smoothstep(L-7.*uBig,L-16.*uBig,t)*1.1;
k=max(k,1.1*smoothstep(L*.75,L*.55,t)); // 貼在鏡頭前面的整片拿掉，網點反而更礙眼
 ivec2 q=ivec2(gl_FragCoord.xy)&3;if(k>float((q.x*5+q.y*9+(q.x^q.y)*3)&15)/16.+.03)discard;}}
#endif
 vec3 n;
#if defined(FAR)&&defined(TOWN)
 n=normalize(cross(dFdx(vP),dFdy(vP)));n*=-sign(dot(n,v)); // 遠處的樓只有八個頂點，面朝哪從位置算
#else
 n=normalize(vN);
#endif
 vec3 al,em=vec3(0.),add=vec3(0.);float D=length(v),gls=0.,ao=1.,lit=1.,wrap=0.;vec3 d=v/D,V=-d,jt=vec3(0.);
#ifdef TOWN
#ifdef HELD
 vec4 iq=vec4(-vQ.xyz,vQ.w);vec3 vF=vL+uHome,dF=rot(iq,d),sF=rot(iq,uSun);
#define vP vF
#define d dF
#define uSun sF
#endif
 float br=vK.w,H=vU.x,px=D*.0012;bool X=abs(n.x)>abs(n.z);ivec2 bid=ivec2(vK.xy*4096.);vec2 hb=hs(bid,17);
 float W=X?vS.z:vS.x,u=(X?vL.z:vL.x)+W*.5,y=vL.y;vec3 T=X?vec3(0.,0.,1.):vec3(1.,0.,0.);
 float g=texture(tM,vec3(X?vP.zy:vP.xy,5.)/vec3(7.,7.,1.)).w,st=texture2D(tN,vec2((X?vP.z:vP.x)/19.,vP.y/170.)).a;
 // 外牆：混凝土、砂岩、磚、白牆、深色金屬
 vec3 wall=hb.x<.30?vec3(.34,.325,.30):hb.x<.48?vec3(.42,.36,.27):hb.x<.62?vec3(.24,.115,.075):hb.x<.80?vec3(.50,.49,.47):vec3(.10,.108,.118);wall*=(.75+.5*hb.y)*(.55+.9*g)*(1.-.45*smoothstep(.50,.72,st));
 if(n.y>.6){ // 屋頂：女兒牆、防水層、補丁
  float e=min(vS.x*.5-abs(vL.x),vS.z*.5-abs(vL.z));al=vec3(.21,.205,.195)*(.35+1.3*texture(tM,vec3(vP.xz/11.,1.)).w);al*=mix(.45,1.,smoothstep(.5,2.6,e));al=mix(al,wall*1.1,smoothstep(.55+px,.55-px,e));if(vS.w>1.5)al=vec3(.25,.25,.245)*(.6+.6*g);
 }else if(vS.w>1.5){ // 機房與冷卻塔：百葉
  float s=smoothstep(.55,.35,abs(fract(y/.55)-.5)*2.);al=mix(vec3(.30,.30,.29),vec3(.09),s*smoothstep(90.,30.,D)*.8+.2)*(.6+.7*g);
 }else{
  // 四種立面：一格格的窗、玻璃帷幕、橫向長窗、直向立柱。寬度除得盡，轉角才不會切到半扇窗
  float sty=vK.x,bw=sty<.36?3.3:sty<.60?1.75:sty<.78?6.4:4.4,fh=sty<.36?3.5:3.9,dp=sty<.36?.34:sty<.60?.10:sty<.78?.30:.75;vec2 hw=sty<.36?vec2(.30,.29):sty<.60?vec2(.465,.40):sty<.78?vec2(.492,.27):vec2(.33,.45);
  float nb=max(floor(W/bw),2.),by=y,sh=smoothstep(5.0,4.9,y);bw=W/nb;if(y<5.){nb=max(floor(W/5.4),2.);bw=W/nb;fh=5.;dp=.8;hw=vec2(.44,.36);}else by=y-5.;
  vec2 S=vec2(bw,fh),c=vec2(u,by)/S,i=floor(c),f=c-i,m=vec2(.5,y<5.?.42:.5),aw=vec2(px)/S;float fd=smoothstep(.55,.16,max(aw.x,aw.y)),hide=step(y,H-1.3);
  vec2 h=hs(ivec2(i)*ivec2(1,3)+bid+(X?ivec2(700,0):ivec2(0,900)),3);float di=max(dot(d,-n),.08);vec2 dT=vec2(dot(d,T),d.y),q=f+dT*(dp/di)/S,rl=vec2(dot(uSun,T),uSun.y)*(dp/max(dot(uSun,n),.05))/S;
  float w0=pane(f,m,hw,aw),w1=pane(q,m,hw,aw),glass=mix(hw.x*hw.y*4.*.92,w0*w1,fd)*hide,rev=w0*(1.-w1)*fd*hide;
  // 太遠看不清一扇扇窗時，改看得見幾層、幾排一組的深淺，才不會變成一片平的牆
  float far=.8;if(fd<1.){vec2 G=vec2(4.,3.),g2=floor(i/G),a2=aw/G;float f2=smoothstep(.8,.3,max(a2.x,a2.y))*(1.-fd);vec2 t2=hs(ivec2(g2)+bid,12);wall*=mix(1.,.62+.76*t2.x,f2);float bnd=mix(1.,.80,smoothstep(.5,.2,abs(fract(c.y/G.y)-.5))*f2);wall*=bnd;far=mix(.8,.45+.7*step(.5,t2.y),smoothstep(.8,.3,max(a2.x,a2.y)));}
  // 樓板線、窗台、直條
  float line=smoothstep(.055+aw.y,.02,abs(f.y-.02))*fd;al=wall*(1.-.35*line);if(sty>=.36&&sty<.60)al=mix(vec3(.16,.17,.18),wall*.6,.4)*(1.-.3*line);if(sty>=.78)al*=mix(.72,1.08,step(hw.x,abs(f.x-.5)));al*=1.-.30*smoothstep(.16,.0,f.y-(m.y-hw.y)+.14)*step(f.y,m.y-hw.y)*fd;
  if(y<5.){al=vec3(.17,.165,.16)*(.6+.7*g);float sg=step(4.05,y)*step(y,4.85)*step(.35,hs(ivec2(i)+bid,8).x);vec2 hs2=hs(ivec2(i.x,0)+bid,8);al=mix(al,mix(vec3(.05,.12,.22),vec3(.32,.06,.03),hs2.y),sg);em+=mix(uCityC,vec3(.5,.8,1.),step(.5,hs2.y))*sg*(.25+uNight*1.6)*step(.6,fract(hs2.y*7.))*(1.-br);}
  al=mix(al,wall*(q.y>m.y+hw.y?.22:.55),rev);
  // 玻璃後面的房間：算出視線先碰到哪面牆，走過去時裡面會跟著動
  float th=mix(.80,.44,uNight*(.75+.5*hb.y)),on=mix(1.-th,step(th,h.x),clamp(fd*3.,0.,1.))*(1.-br)*mix(.55,2.3,uNight),bl=step(q.y,m.y+hw.y-hw.y*2.*floor(h.y*5.)/5.*step(.35,h.y)*step(5.,y));bl=mix(.72,bl,fd);vec3 room=vec3(.040,.047,.055);
  if(fd>.2&&glass>.01){vec3 rd=vec3(dT*vec2(1.)/S,di/5.5),p0=vec3(q,0.),tt=(step(0.,rd)-vec3(p0.xy,0.))/(abs(rd)+1e-4)*sign(rd+1e-5);tt.xy=abs(tt.xy);tt.z=1./rd.z;float t=min(tt.x,min(tt.y,tt.z));vec3 pp=p0+rd*t;vec3 c1=mix(vec3(.30,.27,.23),vec3(.22,.25,.28),h.y);
   c1*=t==tt.y?(rd.y>0.?1.25:.45):t==tt.z?.8*(.55+.6*step(.42,hs(ivec2(pp.xy*vec2(5.,4.))+bid,6).x)):.65;room=mix(room,c1*(.10+.12*(1.-pp.z)),fd);em+=uCityC*c1*glass*on*(.9+.8*step(.93,pp.y))*(1.1-.6*pp.z)*fd;}
  else em+=uCityC*glass*on*.15*.8*far;
  em*=mix(vec3(1.),h.y<.25?vec3(.75,1.05,1.7):h.y>.8?vec3(1.05,.72,.5):vec3(1.,.95,.9),uNight*fd);room=mix(vec3(.29,.275,.25)*(.7+.3*g),room,bl);em*=mix(.35,1.,bl);al=mix(al,room,glass);gls=glass*(1.-br);jt=vec3(h.x-.5,h.y-.5,h.x-h.y);
  lit=mix(1.,pane(q+rl,m,hw,aw+.02),glass*fd*step(.05,dot(uSun,n)));
  if(vU.y>.5&&y>H-2.5)em+=uCityC*(vK.y<.35?.5+uNight*.7:.12)*(1.-br); // 高塔頂端一圈燈
  ao=(smoothstep(-6.,26.,y)*.55+.45)*mix(1.,.35,rev);
 }
 if(br>0.){vec4 R=texture(tM,vec3((abs(n.y)>.5?vP.xz:X?vP.zy:vP.xy)/9.,3.));al=mix(al,vec3(.20,.185,.165)*(.25+1.4*R.w),br*.9);n=normalize(n+br*vec3(R.x-.5,0.,R.y-.5)*1.6);em*=1.-br;}
#ifdef HELD
#undef vP
#undef d
#undef uSun
 al=mix(al,vec3(.13,.095,.06)*(.5+g),smoothstep(.4,-.4,vL.y));em*=uPw*step(0.,vL.y);n=normalize(rot(vQ,n));
#endif
#elif defined(CAR)
 {vec3 pt=vK.x<.35?vec3(.42):vK.x<.55?vec3(.03):vK.x<.70?vec3(.16,.17,.18):vK.x<.80?vec3(.30,.03,.02):vK.x<.90?vec3(.03,.08,.20):vec3(.36,.24,.05);bool top=vK.w>.5;vec2 z=abs(vL.xz);al=pt;gls=.35;
 if(top&&n.y<.8){al=vec3(.02,.025,.03);gls=1.;}else if(!top){float wh=min(length(vec2(vL.y-.36,z.y-1.42))-.36,1.);if(z.x>.9&&wh<0.){al=vec3(.015)+.12*step(wh,-.15);gls=0.;}al*=smoothstep(.2,.5,vL.y)*.7+.3;if(z.y>2.2&&abs(vL.y-.68)<.09&&z.x>.55){al=vL.z<0.?vec3(.8):vec3(.45,.02,.01);em=al*uNight*1.6;}}}
#elif defined(TREE)
 wrap=.45;float sp=vK.x;
#ifdef FAR
 {vec4 t=texture2D(tImp,vec2((vU.x+float(TREE-1))*.5,vU.y));if(t.a*(1.+D*.0005)<.40)discard;t.rgb/=t.a;vec3 lf=mix(uLeaf,vec3(dot(uLeaf,vec3(.4,.5,.1)))*vec3(1.12,1.05,.55),.25+.45*vK.y);al=lf*(.55+.8*sp)*t.r*2.;ao=.35+.6*vU.y;
  vec2 m=t.gb*2.-1.;vec3 f=normalize(vec3(V.x,0.,V.z)+vec3(0.,1e-3,0.));n=normalize(vN*m.x+vec3(0.,m.y,0.)+f*sqrt(max(1.-dot(m,m),.02)));add=al*uSunC*pow(max(dot(d,uSun),0.),3.)*.35;}
#else
 if(vK.w>.5){al=vec3(.085,.062,.045)*(.6+.8*fract(vL.y*23.+vU.x*3.));ao=.6;}
 else{vec4 t=texture2D(tLf,vU);if(t.a*(1.+D*.0016)<.42)discard;if(!gl_FrontFacing&&TREE==1)n=-n*vec3(1.,-1.,1.);
  vec3 lf=mix(uLeaf,vec3(dot(uLeaf,vec3(.4,.5,.1)))*vec3(1.12,1.05,.55),.25+.45*vK.y);al=lf*(.55+.8*sp)*(.12+1.75*t.r);
#if TREE==1
  al*=.75;ao=(.35+.65*smoothstep(0.,.8,fract(vU.y*.9999)))*(.55+.5*vL.y);
#else
  al*=.80;ao=clamp(.25+length(vL-vec3(0.,.5,0.))*1.6,.3,1.)*(.6+.4*vL.y);
#endif
  add=al*uSunC*pow(max(dot(d,uSun),0.),3.)*.35;} // 逆光時葉子透光
#endif
#else
 {vec3 a=abs(n);vec2 q=a.y>max(a.x,a.z)?vP.xz:a.x>a.z?vP.zy:vP.xy;vec4 M=texture(tM,vec3(q/11.,3.));al=mix(uRock,vec3(dot(uRock,vec3(.33))),.25)*(.75+.55*vK.x)*(.15+1.75*M.w);n=normalize(n+(a.y>.6?vec3(.5-M.x,0.,.5-M.y):a.x>a.z?vec3(0.,.5-M.y,.5-M.x):vec3(.5-M.x,.5-M.y,0.))*1.1);ao=clamp(.6+vL.y*.6,.3,1.)*smoothstep(-.2,.4,M.z);}
#endif
 float nl=max((dot(n,uSun)+wrap)/(1.+wrap),0.);
 float sh=texture2D(tS,vP.xz/(CELL*RING)).z;sh*=shade(vP+n*.5,.0030);
 vec3 c=al*(uSunC*nl*sh*lit+uAmb*(.55+.45*n.y)*ao+uSunC*vec3(.075,.066,.052)*(1.-.5*n.y)*ao*max(uSun.y,.3))+em+add*sh;
#if defined(TOWN)||defined(CAR)
 if(gls>0.){vec3 R=reflect(d,normalize(n+jt*.022));float fr=.055+.945*pow(1.-max(dot(n,V),0.),5.);
#ifdef TOWN
 if(vK.x>=.36&&vK.x<.60)fr=fr*.8+.16;
#endif
 vec3 sk=airCol(vec3(R.x,abs(R.y),R.z));sk=mix(sk*.28,sk,smoothstep(-.02,.30,R.y+(hs(ivec2(floor(R.xz*14.)),4).x-.5)*.3));c+=gls*(sk*fr+uSunC*sh*pow(max(dot(R,uSun),0.),900.)*3.);}
#endif
 // 街上的路燈往上照，越高越弱
#if defined(TOWN)
 c+=al*vec3(1.,.66,.34)*uNight*(1.-br)*exp(-max(vL.y,0.)*.11)*.5;
#elif defined(CAR)
 c+=al*vec3(1.,.66,.34)*uNight*.22;
#endif
 gl_FragColor=vec4(haze(c,v,vP.y),1.);}
