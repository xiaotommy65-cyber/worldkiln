precision highp float;${UNI}varying vec2 vUv;varying vec3 vP;uniform float uDet,uPit,uWear,uThru;
// 特製版（planet.ts 的 skins）：現在一定用不到的部分在編譯時就拿掉，算出來一模一樣
#ifdef QUIET
#define uHurt 0.
#define uAny ivec4(0)
#define uPit 0.
#define uHot 0.
#define uFrac 0.
#define uCrit 0.
#define dent(u) vec3(0.)
#define glow(u) vec2(0.)
#endif
${GRAIN}${RAMP}${EMBER}${AIR}${SKY}
${TRI}
const mat3 R2=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6),R3=mat3(.6,0.,.8,.64,.6,-.48,-.48,.8,.36);
// 坑洞比網格挖得更深：坑口焦土隆起一圈。uPit 是 0 時和原本的深度一樣
float dig(vec3 d){return d.g*.055+uPit*(d.g*.038-.004*smoothstep(.2,.9,d.r)*smoothstep(.45,0.,d.g));}
float hh(vec2 u){return texture2D(tA,u).a*.034-dig(dent(u));}
// 一格一盞燈：圓點，大小與亮度各自不同
float lamp(vec3 x){vec3 i=floor(x),h=h33(i+.5);float d=length(fract(x)-.5-(h-.5)*.5),z=.12+.22*h.x*h.x;return smoothstep(z,z*.25,d)*(2.6+30.*h.y*h.y*h.y*h.y);}
#if REAL
#define NEAR 2.3
#define AMB .35
#else
#define NEAR 2.7
#define AMB (1.+nr*2.2)
#endif
void ground(){
 vec3 p=normalize(vP);float s=max(sqrt(1.-p.y*p.y),.03);vec3 E=vec3(p.z,0.,-p.x)/s,No=cross(p,E);
 // 坑洞視差：只有挖下去的像素才沿視線往坑裡走，找到真正看見的那一點，之後的顏色、裂紋、熱度都用那一點算；再朝太陽走幾步，看坑壁有沒有擋住光
 vec2 pv=vec2(0.);float pit=1.;
 if(uPit>0.&&p.y<uHeal&&s>.12){vec3 d=dent(vUv);if(d.g>.012){vec2 k=vec2(.15915494/s,.31830989);vec3 v=normalize(vP-uCam);float vz=min(dot(v,p),-.06),z=d.g*-.05,x=0.;vec2 q=vec2(dot(v,E),dot(v,No));float l=length(q),c=1./(1.3*l-vz),ep=.0002+.0007*length(vP-uCam);
  for(int i=0;i<9;i++){float h=z+x*vz+x*x*l*l*.5+dig(d);if(h<ep)break;x=min(x+h*c,.2);d=dent(vUv+q*k*x);}
  pv=q*k*x;p=normalize(p+(E*q.x+No*q.y)*x);s=max(sqrt(1.-p.y*p.y),.03);E=vec3(p.z,0.,-p.x)/s;No=cross(p,E);
  float e=dot(p,uSun);if(e>.02){z=-dig(d);vec2 o=vec2(dot(uSun,E),dot(uSun,No));l=max(length(o),.02);o*=k/l;e/=l;float L=min(-z/e,.2),m=0.;for(int i=1;i<4;i++){float a=float(i)*.3333;a=L*a*a;m=max(m,(-dig(dent(vUv+pv+o*a))-z-a*e)/(.009+a*.2));}pit=1.-.78*smoothstep(0.,1.,m)*smoothstep(.01,.1,d.g);}}}
 vec4 na=vn4(p*62.),nb=vn4(p*150.);float n1=na.r,n2=na.g,n3=nb.r;
 // 貫穿孔：在片段內求視線與隧道內壁的交點，看得到地層斷面；打穿後直接露出背後的星空
 float rim=0.;for(int i=0;i<8;i++){if(i>=uAny.x)break;vec4 o=uBore[i];if(o.w<=0.||p.y>uHeal)continue;vec3 ax=o.xyz;float D=uBoreD[i].x,cc=dot(p,ax);if(D>=1.&&cc<0.){ax=-ax;cc=-cc;}if(cc<.9)continue;
  float z0=dot(vP,ax);vec3 pp=vP-ax*z0;float rr=length(pp),R=o.w*(.86+.3*n1);
  if(rr<R){vec3 v=normalize(vP-uCam);float vz=dot(v,ax);vec3 vq=v-ax*vz;float A=dot(vq,vq)+1e-7,B=dot(pp,vq),tt=(-B+sqrt(max(B*B-A*(rr*rr-R*R),0.)))/A,dd=-tt*vz;vec3 w=vP+v*tt;float k=vn(w*46.)*.6+vn(w*120.)*.4,h=uBoreD[i].y;
   if(dd>2.*D){if(D>=1.)discard;gl_FragColor=vec4(hot(.62+.38*h)*(.7+.7*k)*(.5+h*1.6),1.);return;}
   float man=smoothstep(.02,.16,dd),cor=smoothstep(.55,.8,dd)*smoothstep(1.45,1.2,dd);vec3 wl=mix(vec3(.05,.038,.032)*(.5+k)*(1.-dd*6.),hot(.42+.26*k+.36*cor+.25*h)*(.55+.7*k+cor),man)+hot(h*.7)*h*.5;gl_FragColor=vec4(max(wl,0.),1.);return;}
  rim=max(rim,smoothstep(R*2.1,R,rr)*(.35+.65*uBoreD[i].y));}
 float fz=0.,fn=uAny.y>0?(vn(p*13.)-.5)*.13+(n1-.5)*.035:0.;for(int i=0;i<6;i++){if(i>=uAny.y)break;vec4 o=uFz[i];if(o.w<=0.)continue;float x=acos(clamp(dot(p,o.xyz),-1.,1.))+fn;fz=max(fz,smoothstep(o.w,o.w-.07,x));}if(p.y>uHeal)fz=0.;
 vec2 uv=vUv+pv,du=uv+(vec2(n1,n2)-.5)*vec2(.0021/s,.0042);
 float gas=step(abs(uLook.w-4.),.5),cty=step(6.5,uLook.w);if(gas>.5){vec3 q=p*vec3(5.,16.,5.);uv.x+=(vn(q+vec3(uTime*.05,0.,0.))-.5)*.012+(vn(q*3.1-vec3(uTime*.09,0.,0.))-.5)*.004;uv.y+=(vn(q*1.7+vec3(0.,uTime*.04,9.))-.5)*.003;} // 氣態星：雲帶緩緩流動
 // 近看細節：三種尺度疊加；同一份坡度也拿來推歪低解析度的地圖，海岸線與色塊邊緣才不會糊成一團

#ifdef AFAR
 const float nr=0.;float dv=.5
#else
 float nr=uLook.z*smoothstep(NEAR,1.5,length(uCam)),dv=.5
#endif
 ,m1=.5,m2=.5,m3=.5;vec3 dg=vec3(0.);vec4 t1=vec4(0.,0.,0.,.5),t2=t1,t3=t1;
 float ft=foot(p);if(nr>.01&&cty>.5){t2=trl(p,p,23.,ft,m2);t3=trl(p,p,97.,ft,m3);dg=t2.xyz*.5+t3.xyz*.5;dv=t2.w*.5+t3.w*.5;}else if(nr>.01){vec3 q=R2*R3*p;{float mm,k=smoothstep(.40,.60,vn(p*4.3+3.));if(k<1.)t1=trl(p,p,7.,ft,m1);if(k>0.){vec4 t=trl(q,q,5.3,ft,mm);t.xyz=t.xyz*(R2*R3);t1=mix(t1,t,k);m1=mix(m1,mm,k);}}q=R2*p;t2=trl(q,q,37.,ft,m2);t2.xyz=t2.xyz*R2;q=R3*p;t3=trl(q,q,190.,ft,m3);t3.xyz=t3.xyz*R3;dg=t1.xyz+t2.xyz*.8+t3.xyz*.6;dv=t1.w*.4+t2.w*.35+t3.w*.25;uv+=vec2(dot(t2.xyz+t1.xyz*.6,E)/(6.2831853*s),dot(t2.xyz+t1.xyz*.6,No)/3.14159265)*${GFX.map>2048?'.00055':'.0011'}*nr*(1.-gas)*(1.-step(5.5,uLook.w)*.85);}

#ifdef AFAR
 const float cl=0.;
#else
 float cl=gas*smoothstep(2.6,1.35,length(uCam));
#endif
 vec4 a=texture2D(tA,uv,cl*3.2),b=texture2D(tB,uv);if(nr>.01){float k=smoothstep(.34,.66,b.g+(m2-.5)*(uWear>0.?.16:.35));b.g=mix(b.g,mix(k,min(b.g,k),uLava),nr*(1.-gas));}vec3 d=dent(du);vec2 ht=glow(du);
 float keep=1.-smoothstep(uHeal-.01,uHeal+.01,p.y);d*=keep;ht*=keep;
 vec3 d0=dent(uv);float dl=.0032,h0=a.a*.034-dig(d0);vec2 g=vec2(hh(uv+vec2(dl/(6.2831853*s),0.))-h0,hh(uv+vec2(0.,dl/3.14159265))-h0)/dl;
if(uWear>0.)g+=(texture2D(tC,uv).ba-.5)*uWear; // 沖刷過的星球：坡度烤的時候就算好了，比拿高度相減細得多
#if REAL
 if(abs(uLook.w-3.)<.5&&uWear<=0.)g*=2.;
 g+=(vec2(n3,nb.g)-.5)*(.02+.5*d.r)
#else
 g+=(vec2(n3,nb.g)-.5)*(.10+.5*d.r)
#endif
 *(1.-b.g*(1.-d.r)*(1.-uLava));
 g*=1.-gas*smoothstep(2.7,1.5,length(uCam)); // 氣態星沒有地形，貼近時只看得到雲
 vec3 bump=vec3(0.);if(nr>.01){float w=b.g*(1.-uLava)*(1.-smoothstep(.1,.5,d.r));if(w>.01){float mm;vec3 wv=trl(p,p+vec3(uTime*.0004,0.,uTime*.0003),90.,ft,mm).xyz+trl(p,p-vec3(0.,uTime*.0002,uTime*.0003),310.,ft,mm).xyz*.7;dg=mix(dg,wv*.12,w);}
  bump=(dg-p*dot(dg,p))*nr*uDet*mix(.42,1.,smoothstep(1.62,1.18,length(uCam)));}
#if REAL
 // 重複貼的細節只在貼近時當主角；遠看讓真正的地形（坑、山脈）說話
 bump*=mix(.30,1.,smoothstep(2.0,1.25,length(uCam)));
#endif
 vec3 N=normalize(p-E*g.x*1.25-No*g.y*1.25-bump),V=normalize(uCam-vP);
 float ck=b.a,water=b.g*(1.-uLava)*(1.-smoothstep(.1,.5,d.r));
 vec3 al=a.rgb*a.rgb*(.86+.28*n3);al=pow(al,vec3(mix(uLook.y,1.12,cl)))*uLook.x*(1.-cl*.25);if(nr>.01){float v=(dv-.42)*1.5+(m1-.5)*.7+(m3-.5)*.7;al*=max(1.+nr*v*(1.-water*.9)*(1.-gas*.7),.15);al=mix(al,al*vec3(1.22,1.,.78),nr*(1.-water)*clamp((m2-.5)*2.2+(m1-.5)*1.6,-.6,.8)*(1.-gas)*(1.-cty));
  al/=1.+nr*.9*max(dot(al,vec3(.33))-.25,0.);al*=mix(1.,.35+1.25*dv,cty*nr);}
 if(cl>.01){vec3 q=p*vec3(7.,30.,7.)+vec3(uTime*.012,0.,0.);vec3 z=vec3(fbm(q,3),fbm(q+9.,3),fbm(q-9.,3))-.5;float f=fbm(p*vec3(16.,62.,16.)+z*5.,4),e=fbm(p*vec3(60.,150.,60.)+z*11.+f*2.,3);al*=1.+cl*((f-.47)*1.9+(e-.47)*.9);al=mix(al,al*vec3(1.2,1.02,.8),cl*clamp((f-.5)*3.,-.5,.7));} // 氣態星：貼近時改看流動的雲絮
 vec3 ash=mix(vec3(.013,.011,.012),vec3(.052,.044,.041),n1*n3*1.5+smoothstep(.75,.35,d.r)*.35);
 if(uPit>0.&&d0.g>.03){float w=uPit*mix(.3,1.,smoothstep(0.,.75,length(g)))*smoothstep(.03,.2,d0.g),k=d0.g*3.7+sin(d0.g*13.)*.22+(n2-.5)*.2;ash+=w*(vec3(.046,.034,.026)+textureLod(tA,uv,5.).rgb*.055)*mix(.55,1.25,smoothstep(.15,.85,abs(fract(k)*2.-1.)))*(.75+.5*n3);} // 坑壁露出一層一層的岩層
#if REAL
 if(uLava<.5&&gas<.5){float y=dot(al,vec3(.25,.6,.15));al=mix(mix(vec3(y),al,.74),mix(vec3(y),al,.8)*vec3(.62,.60,.66),water);al*=mix(1.,.62+.76*dv,(1.-water)*nr*smoothstep(3.2,1.4,length(uCam)));al*=.92;} // 照片裡的地球：海是近黑的深藍，陸地沒有那麼鮮豔
#endif
 al=mix(al,ash,smoothstep(.04,.62,d.r));al*=1.-uFrac*.35;
 fz*=(1.-smoothstep(.04,.3,ht.r))*(1.-.75*smoothstep(.2,.8,d.r));water*=1.-fz;if(fz>0.){float vein=1.-smoothstep(0.,.045,abs(vn(p*17.)-.5));al=mix(al,mix(vec3(.50,.70,.86),vec3(.86,.94,1.),n1*.6+n3*.5)*(1.-.45*vein),fz*.94);}
 float sd=dot(p,uSun),nd=max(dot(N,uSun),0.);nd=mix(nd,max(sd,0.),nr*.22)*smoothstep(-.06,.16,sd);
 vec3 we=vec3(0.);float gone=1.;for(int i=0;i<${NW};i++){if(i>=uAny.z)break;vec4 w=uWB[i];if(w.w<=0.)continue;float x=(acos(clamp(dot(p,uWA[i].xyz),-1.,1.))-uWA[i].w)/w.w,f=min(length(w.rgb)*.72,1.);if(x>3.3)continue;if(max(w.r,max(w.g,w.b))*exp(x*.42)<.006){gone*=1.-f;continue;}float m=vn(p*9.+float(i)*7.);x+=(m-.5)*2.2+(n1-.5)*.9;
  // 前緣被亂流扯得參差、有濃有淡，並且照亮底下的地形，才不會像畫上去的一條線
  we+=w.rgb*(exp(-x*x*3.)*(.12+2.2*m*m*m)+(x<0.?.26*exp(x*.42)*(.2+1.3*m*n1):0.));gone*=1.-f*smoothstep(.5,-1.5,x);} // gone：雲被推走了，地上的雲影也要跟著淡掉
 vec2 so=vec2(dot(uSun,E)/(6.2831853*s),dot(uSun,No)/3.14159265)*.0135/max(sd,.18);float sh=1.-.72*texture2D(tC,vUv+so+vec2(uCloudRot,0.)).r*uCloud*gone;sh*=pit; // 雲影沿太陽方向偏移
#if REAL
 sh=pit*(1.-.86*smoothstep(.05,.75,texture2D(tC,vUv+so*.8+vec2(uCloudRot,0.)).r)*uCloud*gone);
 // 山影：從這一點朝太陽走，看遠處的山有沒有高過光線
 if(gas<.5&&sd>-.03&&sd<.5){vec2 o=vec2(dot(uSun,E),dot(uSun,No));float l=max(length(o),.02),sl=max(sd,0.)/l,m=0.,z=a.a*.026,lo=max(log2(length(fwidth(p))*${GFX.map / 6.3}),0.);o*=vec2(.15915494/s,.31830989)/l;for(int i=1;i<7;i++){float x=.0034+.0011*float(i*i);m=max(m,(textureLod(tA,uv+o*x,lo).a*.026-z-sl*x-.0003)/(.0022+x*.10));}sh*=1.-.85*clamp(m,0.,1.)*smoothstep(.5,.35,sd);}
#endif
 if(uRing>0.&&uSun.y*p.y<0.){float rr=length((p-uSun*(p.y/uSun.y)).xz),x=(rr-1.34)/.91;sh*=1.-uRing*.78*smoothstep(0.,.06,x)*smoothstep(1.,.86,x)*smoothstep(.0,.03,abs(x-.56)-.022)*(.55+.45*vn(vec3(rr*26.,1.,2.)));}
 vec3 sunc=mix(vec3(1.5,.55,.2),vec3(1.55,1.45,1.32),smoothstep(-.02,.35,sd))*uSunC;
#if REAL
 sunc=vec3(1.62,1.52,1.42)*uSunC*(uAir>.1?sunT(1.,sd):vec3(1.));
#endif
 vec3 skyl=texture2D(tAir,airUV(1.,sd)).rgb*airB()*H*3.2*uSunC; // 天光：太陽下山後，地面還被天空照著
 vec3 c=al*(sunc*(nd*sh*1.9+nr*.16*smoothstep(-.05,.6,sd)*(.35+.65*dv))+vec3(.013,.017,.026)*AMB+skyl*(.62+.38*dot(N,p)))*(1.-.3*uPit*smoothstep(.1,.9,d.g));
#if REAL
 // 海面：浪把太陽的倒影抹成一大片閃光，斜著看時還會映出天空
 if(water>0.){vec3 n=normalize(p+(N-p)*.55),h=normalize(uSun+V);float nh=max(dot(n,h),0.),A=.021+.03*n1*n1,D=nh*nh*(A-1.)+1.,F=.022+.978*pow(1.-max(dot(V,h),0.),5.),nv=max(dot(n,V),.06);
  c+=(sunc*min(A/(D*D)*F*.30*smoothstep(-.02,.12,sd)/(nv+.12),4.)*(.55+.9*n3)*sh+skyl*(.03+.5*pow(1.-nv,5.)))*water;}
 #define SPEC 0.
#else
 #define SPEC water
#endif
 vec3 H=normalize(uSun+V);if(SPEC>0.)c+=sunc*pow(max(dot(normalize(p+(N-p)*.35),H),0.),210.)*water*sh*.8*(.6+.8*n3)*smoothstep(-.02,.2,sd);
 c+=max(uIce*(1.-d.r),fz*1.6)*pow(max(dot(N,H),0.),30.)*.25*sunc*nd;c+=fz*vec3(.012,.03,.045);
 // 冰會透光：晨昏線往夜面多亮一圈藍。範圍再放寬，整個夜面會發綠
 if(uThru>0.){float k=mix(dot(N,uSun),sd,.4),q=min(k,0.),w=.458*(k+sqrt(k*k+.0436))*exp(-2.25*q*q);c+=al*uThru*(1.-d.r)*mix(sunc,uSunC*1.3,.6)*vec3(.57,1.18,1.82)*max(w-nd,0.)*mix(.5,1.,sh);}
 // 夜面燈火：受損像素（d.b）同步熄滅
 float night=max(smoothstep(.1,-.16,sd),cty*b.r*b.r*.03);float lit=b.r*night*(1.-smoothstep(.05,.45,d.b));if(lit>.0004){float f=clamp(1.5/max(length(uCam)-1.,.05),.7,9.),o=floor(log2(f)),q=exp2(o),k=f/q-1.;b.r*=.05+mix(lamp(p*120.*q),lamp(p*240.*q),k)*(.25+1.5*vn(p*61.))+cty*b.r*.34*(1.-.35*nr); // 城市燈火：貼圖只管哪裡有城市，燈點依距離換大小，永遠是一顆一顆的
 c+=mix(uCity,vec3(1.,.93,.80)*length(uCity),mix(smoothstep(.55,.75,vn(p*97.))*.55,smoothstep(.45,.85,vn(p*7.)*.6+vn(p*97.)*.4)*.6,cty))*b.r*night*(1.-smoothstep(.05,.45,d.b))*(2.1+.5*sin(uTime*3.+n1*40.))*(1.-.6*(1.-sh));} // 白天、海面與沒有城市的地方不必算燈
 // 熔岩海（熔岩星）
 if(uLava>.5){float f=vn(p*26.+vec3(0.,uTime*.12,0.))*.6+vn(p*70.-uTime*.2)*.4;c+=hot(b.g*(.40+.42*f)*(1.-nr*.42*smoothstep(.42,.66,m1*.6+m2*.4+(t2.w-.4)*.5)))*smoothstep(.1,.6,b.g)*(1.-d.r*.8)*.85*(1.-fz*.96);}
 // 熱度：越冷結殼越多，裂縫最後才熄
 vec3 e=vec3(0.);if(ht.r>0.){float T=ht.r,crust=smoothstep(.0,.4,ck)*(.5+.5*n1)+.25*n3;
 float gl=T*1.22-(1.-T)*crust*.62;gl-=nr*T*(.40+.58*smoothstep(.38,.62,m1*.6+m2*.4+(t2.w-.4)*.5)); // 貼地時看得見浮在熔岩上的黑殼，不會糊成一片白
 e=hot(gl)*(.86+.28*n3);
 float lum=dot(e,vec3(.4,.4,.2));e=mix(e,vec3(.34,.17,1.25)*lum*.95+vec3(.5,.42,.7)*pow(max(T,0.),6.),smoothstep(.02,.55,ht.g)*.92);} // 沒有熱度時算出來一定是 0
 // 深坑露出地函：持續悶燒
 if(rim>0.)e+=hot(rim*.95)*rim;
 float man=smoothstep(.62,1.,d.g)*(1.-smoothstep(.0,.3,ck+.12*n1))*uFrac;e+=hot(.42+.12*sin(uTime*1.3+n2*9.))*man*.9;
 // 開片：完整度越低，全球裂紋越亮
 if(uFrac+uCrit>0.){float n0=vn(p*2.6+3.),m=smoothstep(n0*.95,n0*.95+.22,uFrac*1.18),ln=m*(1.-smoothstep(0.,.022+.062*uFrac+.24*uCrit,ck));
 e+=vec3(1.5,.5,.09)*ln*(.95+.4*sin(uTime*2.2+n0*22.))*(.5+uFrac)*(1.+uCrit*5.);e+=vec3(1.6,.7,.25)*uCrit*uCrit*.8;}
 e+=we*(.3+1.6*al);
 if(uHot>0.)c+=(al*2.4+.045*uAir)*ember(vUv)*(1.-smoothstep(.0,.35,ht.r))*mix(.3,1.,smoothstep(1.1,1.8,length(uCam))); // 夜裡的火口把附近的地形照亮；岩漿本身不加，貼地飛時收斂，才不會整片發白
 for(int i=0;i<${NL};i++){if(i>=uAny.w)break;if(uLB[i].r+uLB[i].b<=0.)continue;vec3 L=uLA[i].xyz-vP;float q=dot(L,L);c+=(al+.02)*uLB[i]*max(dot(N,L/sqrt(q)),0.)/(1.+q*uLA[i].w);}
 c+=e;
 c+=vec3(.45,1.,.8)*exp(-pow((p.y-uHeal)/.022,2.))*2.6;
 gl_FragColor=vec4(c,1.);}
void main(){ground();vec4 a=sky(vP);gl_FragColor.rgb=gl_FragColor.rgb*(1.-a.a)+a.rgb;} // 隔著大氣看到的地面
