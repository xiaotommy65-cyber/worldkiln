precision highp float;varying vec2 vUv;uniform vec3 uSeed,uTint;uniform float uVar;
${NOISE}
// 格線是正的雜訊，切出門檻後會有方方的邊；每一層多疊一份轉過角度的就看不出來。只給雲和城市用，地形不能動（會對不上舊的傷痕）
float fbr(vec3 p,int o){const mat3 R=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60);float a=.5,s=0.,n=0.;OCT vec3 q=R*p+vec3(5.3,1.7,8.9);float v=vn(p);if(i<3)v=.5+(v+vn(q)-1.)*.707;s+=a*v;n+=a;a*=.5;p=q*2.03;}return s/n;}
vec3 dirOf(vec2 u){float t=3.14159265*(1.-u.y),p=u.x*6.2831853;return vec3(-cos(p)*sin(t),cos(t),sin(p)*sin(t));}
float edge(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),r=g+h33(i+g)-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}
 return sqrt(b)-sqrt(a);}
float crackle(vec3 p){vec3 w=vec3(vn(p*5.),vn(p*5.+9.),vn(p*5.-9.))-.5;
 return clamp(min(edge(p*4.2+w*.9)*1.5,edge(p*11.+w*1.6)*1.7+.07),0.,1.);}
// 晶胞：xyz 是這一塊的亂數、w 是到邊界的距離；dl 是相對晶心的位置，用來讓每一塊斜向不同方向
vec4 cell(vec3 p,out vec3 dl){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;vec3 id=i;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),r=g+h33(i+g+uSeed)-f;float d=dot(r,r);if(d<a){b=a;a=d;id=i+g;dl=r;}else if(d<b)b=d;}return vec4(h33(id+3.7+uSeed),sqrt(b)-sqrt(a));}
// 街區：把球面投到立方體六面，切成一格一格的矩形。xyz 亂數、w 是離街道多遠
vec4 plot(vec3 p,float n,float br){vec3 a=abs(p);vec2 u;float k;if(a.x>a.y&&a.x>a.z){u=p.yz/a.x;k=1.+sign(p.x);}else if(a.y>a.z){u=p.zx/a.y;k=4.+sign(p.y);}else{u=p.xy/a.z;k=7.+sign(p.z);}
 u=atan(u)*1.2732*n;u.x+=br*h31(vec3(floor(u.y),k,3.));vec2 i=floor(u),f=fract(u);vec3 h=h33(vec3(i,k)+uSeed);float c=.3+.4*h.x;if(h.y>.55){float s=step(c,f.x);i.x+=s*.5;f.x=s>.5?(f.x-c)/(1.-c):f.x/c;}else if(h.y<.4){float s=step(c,f.y);i.y+=s*.5;f.y=s>.5?(f.y-c)/(1.-c):f.y/c;}
 vec2 e=min(f,1.-f);return vec4(h33(vec3(i,k)*1.7+uSeed+9.1),min(e.x,e.y));}
float crat(vec3 p,float s,float dn){vec3 x=p*s,i=floor(x),f=x-i;float h=0.; // 隕石坑：盆地＋坑緣
 for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){vec3 g=vec3(a,b,c),k=h33(i+g+uSeed*1.7);if(fract(k.x*91.7)>dn)continue;float R=.16+.34*k.y*k.y,d=length(g+.2+.6*k-f)/R;if(d>1.9)continue;
  h+=d<1.?(d*d-1.)*.75*R+.3*R*smoothstep(.6,1.,d):.3*R*exp((1.-d)*5.);}return h;}
// 荒岩星的坑
float pits(vec3 p){float k=crat(p,3.,.55)+crat(p,7.,.6)*.5+crat(p,16.,.7)*.25+crat(p,34.,.7)*.12;
#if ${GFX.real}
 k+=crat(p,58.,.55)*.075+crat(p,104.,.6)*.045+crat(p,190.,.6)*.026; // 極致畫質：再補三種更小的坑
#endif
 return k;}
// ── 沖刷（uWear=1 時）。tE 是背景執行緒算好的六面圖：R 高度、G 河有多大、B 離谷底多高、A 離水面多遠；uCell 是它一格的弧度
uniform samplerCube tE;uniform float uWear,uCell;
vec4 er(vec3 p){vec3 a=abs(p);return textureCube(tE,atan(p/max(a.x,max(a.y,a.z)))*1.2732395);}
// 大河之間的細溝：順著坡往下的條紋，坡越陡刻得越深，一層比一層細。g 是沿著球面的坡度，每加一層就跟著更新，細的溝才會流進粗的溝
float relief(vec3 p,out vec4 e,out vec3 g){vec3 E=normalize(vec3(p.z,1e-5,-p.x)),N=cross(p,E);float d=uCell*1.3;e=er(p);
 g=(E*(er(p+E*d).r-er(p-E*d).r)+N*(er(p+N*d).r-er(p-N*d).r))/(2.*d);float h=e.r,l=uCell*3.4,on=smoothstep(.0,.012,e.a)*(1.-.8*smoothstep(.12,.2,e.g));
 for(int i=0;i<3+uZ;i++){float s=length(g);vec3 sd=cross(p,g)/(s+1e-4),x=p/(l*1.7)+uSeed+float(i)*7.1,c=floor(x),f=x-c,u=f*f*(3.-2.*f);vec2 v=vec2(0.);
  for(int k=0;k<8;k++){vec3 o=vec3(k&1,(k>>1)&1,k>>2),w=mix(1.-u,u,o);float a=(dot(f-o,sd)*1.7+(h31(c+o)-.5)*.35)*6.2831853;v+=w.x*w.y*w.z*vec2(cos(a),sin(a));}
  float m=length(v),a=l*.11*min(s,9.)*on;v/=max(m,.55);h+=a*(v.x-.35);g-=sd*(a*v.y*6.2831853/l);l*=.47;}
 return h;}
// 沖刷後的坡度（東、北），存進雲圖沒用到的 B、A。對最後的高度重新取差，不用 relief 沿路累加的那個，光影才準
float ground(vec3 p){vec4 e;vec3 g;float h=relief(p,e,g);
#if uType==3
 h+=pits(p)*.75;
#endif
 return h;}
vec2 tilt(vec3 p){if(uWear<=0.)return vec2(0.,1.);vec3 E=normalize(vec3(p.z,1e-5,-p.x)),N=cross(p,E);const float d=.0016;float h=ground(p);return clamp((vec2(ground(normalize(p+E*d)),ground(normalize(p+N*d)))-h)/d*.07+.5+(h31(vec3(gl_FragCoord.xy,3.))-.5)/255.,0.,1.);}
void main(){
 vec3 p=dirOf(vUv),q=p*1.55+uSeed;float lat=abs(p.y);
 vec3 w=vec3(fbm(q*1.3,4),fbm(q*1.3+7.7,4),fbm(q*1.3-5.1,4))-.5;
 if(uPass==2&&uType==5){ // 海洋星的雲：五個橫跨數千公里的螺旋風暴，中間有清楚的風眼
  vec3 u=vec3(p.x,p.y*2.,p.z)*2.3+uSeed*2.,k=vec3(fbm(u,4),fbm(u+5.,4),fbm(u-5.,4))-.5;float v=smoothstep(.55,.82,fbr(u*1.5+k*2.4,8)+(fbm(p*1.7+uSeed,3)-.5)*.5)*.8,ey=1.;
  for(int i=0;i<5;i++){vec3 h=h33(uSeed+float(i)*3.7);float sg=i%2==0?1.:-1.,lo=float(i)*1.2566+h.x*.7,la=sg*(.16+.42*h.y),R=i==0?.50:.20+.24*h.z;vec3 a=vec3(cos(lo)*cos(la),sin(la),sin(lo)*cos(la)),X=normalize(cross(a,vec3(0.,1.,0.))),Y=cross(X,a);
   float r=acos(clamp(dot(p,a),-1.,1.))/R;if(r>1.7)continue;r*=1.+(fbm(p*9.+k*2.,4)-.5)*.35;float th=atan(dot(p,Y),dot(p,X))*sg,sp=th*2.+log(r+.03)*5.2+(fbm(p*16.+k*3.,5)-.5)*2.6,arm=.5+.5*cos(sp),fine=fbm(vec3(cos(th+log(r+.03)*2.6)*3.,sin(th+log(r+.03)*2.6)*3.,r*16.),5);
   float den=exp(-r*r*2.1)*mix(1.,smoothstep(.15,.95,arm),smoothstep(.10,.55,r))*(.55+.8*fine);v=max(v*smoothstep(.5,1.4,r),smoothstep(.10,.62,den));ey=min(ey,smoothstep(.035,.075,r));}
  gl_FragColor=vec4(v*ey,clamp(fbm(u*6.+k,5)*.7+v*.35,0.,1.),tilt(p));return;}
 if(uPass==2&&uType==3){gl_FragColor=vec4(0.,.5,tilt(p));return;} // 荒岩星沒有雲
 if(uPass==2){ // 雲：把取樣點繞幾個氣旋中心旋轉
  vec3 c=p;for(int i=0;i<6;i++){vec3 a=normalize(h33(uSeed+float(i)*3.7)-.5);float d=1.-dot(c,a);
   float t=(i%2==0?1.:-1.)*2.6*exp(-d*70.);c=c*cos(t)+cross(a,c)*sin(t)+a*dot(a,c)*(1.-cos(t));}
  vec3 u=vec3(c.x,c.y*1.9,c.z)*2.1+uSeed*2.;vec3 k=vec3(fbm(u,4),fbm(u+5.,4),fbm(u-5.,4))-.5;
  float v=fbr(u*1.4+k*2.2,8),m=fbr(c*1.7+uSeed,3);
#if ${GFX.real}
  // 極致畫質：雲系邊緣拉出絲狀的卷雲，洋面上另有一粒一粒的積雲；G 是雲頂的高低起伏
  vec3 z=c*vec3(8.,19.,8.)+k*7.+uSeed;float f=rdg(z+(fbm(z*.7,4)-.5)*2.4,7),x=v+(m-.5)*.5,cv=smoothstep(.47,.80,x+(f-.42)*.17),cel=fbr(c*46.+k*20.,6),ar=smoothstep(.44,.62,fbm(c*2.7+uSeed+40.,4));
  float pop2=smoothstep(.54,.74,cel)*ar*smoothstep(.34,.50,x)*.75,vl=smoothstep(.40,.62,x)*smoothstep(.30,.75,f)*.28;gl_FragColor=vec4(max(max(cv*(.72+.5*(cel-.3)),pop2),vl),clamp(fbm(u*7.+k,6)*.55+cel*.5,0.,1.),tilt(p));return;
#endif
  gl_FragColor=vec4(smoothstep(.49,.8,v+(m-.5)*.5),fbm(u*6.+k,5),tilt(p));return;}
 float c=fbm(q+w*1.5,8)+(uType==0?uVar*.05:0.),ck=crackle(p+uSeed);vec3 al;float h,wat=0.,pop=0.,city=0.;
 float clus=smoothstep(.5,.68,fbr(p*5.5+uSeed*2.,4)),pts=pow(vn(p*170.),5.)*2.4+pow(vn(p*90.+5.),7.)*2.;
 vec4 er4=vec4(0.);vec3 eg=vec3(0.);float rl=0.,st=0.,rv=0.,vl=0.,ao=1.;bool wr=uWear>0.;if(wr){rl=relief(p,er4,eg);st=smoothstep(1.4,4.2,length(eg));rv=smoothstep(.195,.24,er4.g)*smoothstep(0.,.004,er4.a);vl=smoothstep(.08,.17,er4.g);ao=1.+clamp(er4.b*4.,-.34,.24);} // 坡度、河、河邊的谷地、谷底暗山脊亮
 float road=smoothstep(.72,.95,rdg(p*13.+w*2.,3));
 if(uType==0){
  float land=smoothstep(.498,.508,c),e=max(c-.5,0.)*4.,mt=rdg(q*2.6+w,7),mo=fbm(q*2.3+30.,5);
  float dry=smoothstep(.47,.6,mo+.12-abs(lat-.38)*.8),ice=smoothstep(.79,.83,lat+(fbm(p*6.,5)-.5)*.22);
  vec3 sea=mix(vec3(.004,.022,.055),vec3(.012,.125,.15),pow(smoothstep(.36,.5,c),3.));
  vec3 g=mix(vec3(.028,.075,.03),vec3(.11,.125,.04),fbm(p*22.,4));
  vec3 l=mix(g,vec3(.40,.25,.12)*(.75+.5*fbm(p*16.,4)),dry);l=mix(l,vec3(.2,.155,.12),smoothstep(.35,.7,mt*e*1.7));
  l=mix(l,vec3(.78,.83,.87),smoothstep(.75,.95,mt*(.5+e)+lat*.35));l*=.72+.5*fbm(p*50.,4);
  if(wr){ // 沖刷過：陡的地方露岩、高的地方積雪、河邊有綠帶、谷底是淤積的土
   float n4=fbm(p*50.,4);l=mix(g,vec3(.40,.25,.12)*(.75+.5*fbm(p*16.,4)),dry);l=mix(l,g*1.15+vec3(.0,.012,.0),vl*(.35+.45*dry));l=mix(l,vec3(.20,.16,.12)*(.7+.6*n4),st*.85);
   l=mix(l,vec3(.17,.14,.115),smoothstep(.10,.28,rl)*.65);l=mix(l,vec3(.80,.85,.89),smoothstep(.20,.30,rl+lat*.12+(n4-.5)*.12)*(1.-.45*st));l*=(.72+.5*n4)*ao;}
  al=mix(sea,l,land);al=mix(al,vec3(.76,.85,.9)*(.85+.2*fbm(p*30.,3)),ice);
  h=mix(.3,.36+e*.5+mt*e*.55,land);if(wr){h=mix(.3,.345+rl,land);al=mix(al,vec3(.012,.075,.095),rv*land*(1.-ice));}h=mix(h,.42+.05*fbm(p*20.,4)+(wr?rl*.5:0.),ice);wat=(1.-land*(1.-rv))*(1.-ice);
  float liv=land*(1.-ice)*(1.-dry*.75)*exp(-e*1.1);pop=liv*(.05+clus);city=liv*(clus*(pts+road*.5)+pts*.10);
 }else if(uType==1){
  float mt=rdg(q*3.+w,7),sea=1.-smoothstep(.435,.45,c);float riv=1.-smoothstep(.02,.14,ck+(mt-.4)*.3);
  al=mix(vec3(.032,.024,.024),vec3(.15,.045,.024),smoothstep(.4,.7,fbm(q*2.4+9.,6)));al=mix(al,vec3(.2,.15,.12),smoothstep(.6,.9,mt)*.6);
  al*=.6+.7*fbm(p*42.,4);wat=max(sea*(.55+.45*smoothstep(.12,.0,ck)),riv*.75*smoothstep(.62,.45,c));
  h=.3+(c-.43)*1.1*(1.-sea)+mt*.28*(1.-sea);
  if(wr){al=mix(al,vec3(.17,.125,.10),st*.5)*ao;wat=max(sea*(.55+.45*smoothstep(.12,.0,ck)),max(rv*.95,riv*.45*smoothstep(.62,.45,c)));h=.3+(.045+rl)*(1.-sea);} // 岩漿順著河谷流進熔岩海
  float liv=(1.-sea)*(1.-riv)*smoothstep(.5,.75,c);pop=liv*(.05+clus);city=liv*clus*(pts*1.2+road*.4);
 }else if(uType==2){
  float mt=rdg(q*2.4+w*2.,7),f=fbm(q*2.+w*2.,7);
  al=mix(vec3(.18,.36,.47),vec3(.72,.82,.86),smoothstep(.36,.62,f));al=mix(al,vec3(.33,.22,.2),smoothstep(.72,.92,rdg(q*1.7+w*2.6,5))*.55);
  al=mix(al,vec3(.05,.2,.29),(1.-smoothstep(.0,.09,ck))*.6);al*=.5+.24*fbm(p*36.,4);wat=(1.-smoothstep(.38,.44,f))*.8;
  h=.3+f*.35+mt*.25-(1.-smoothstep(0.,.1,ck))*.09;
  if(wr){float ln=1.-wat/.8;al=mix(al,vec3(.17,.17,.19)*(.6+.8*fbm(p*36.,4)),st*.7*ln);al=mix(al,vec3(.30,.52,.62)*(.8+.4*fbm(p*70.,3)),max(rv,vl*.45)*ln);al*=ao;h=.3+f*.12+rl-(1.-smoothstep(0.,.1,ck))*.05;} // 冰河躺在谷底，陡坡露出深色的岩壁
  float liv=smoothstep(.75,.35,lat)*smoothstep(.42,.55,f);pop=liv*(.05+clus);city=liv*clus*(pts*1.3+road*.45);
 }else if(uType==3){ // 荒岩：熔岩平原、多尺度隕石坑
  float f=fbm(q*1.7+w*2.,7),m=smoothstep(.5,.62,fbm(q*.9+11.,4)),k=pits(p);
#if ${GFX.real}
  for(int i=0;i<4;i++){vec3 a=normalize(h33(uSeed+float(i)*7.3+2.)-.5),X=normalize(cross(a,vec3(.3,1.,.2)));float r=acos(clamp(dot(p,a),-1.,1.)),th=atan(dot(p,cross(X,a)),dot(p,X)),ry=pow(vn(vec3(cos(th)*9.,sin(th)*9.,float(i)*5.)),3.)*2.2;f+=ry*exp(-r*3.6)*smoothstep(.035,.06,r)*.42*(1.-.4*m);} // 年輕隕石坑拋出的亮紋
#endif
  al=mix(vec3(.21,.175,.15),vec3(.07,.065,.068),m)*(.55+.8*f);al*=1.+clamp(k*2.2,-.55,.8);al=mix(al,vec3(.34,.29,.24),smoothstep(.62,.85,rdg(q*2.+w,6))*.4);al*=.72+.45*fbm(p*50.,4);
  h=clamp(.42+f*.2+k*.75,0.,1.);if(wr){al=mix(al,vec3(.30,.235,.175)*(.6+.8*f),vl*.45);al*=ao*mix(1.,.82,st);h=clamp(.36+rl+k*.75,0.,1.);}float liv=(1.-m*.6)*smoothstep(.55,.7,fbm(q*2.+3.,4));pop=liv*(.02+clus);city=liv*clus*pts*.5;
 }else if(uType==5){ // 海洋星：深海、洋流、火山列島與環礁、兩極碎冰、海上城市
  float ch=smoothstep(.56,.80,rdg(q*1.2+w*2.,4))*smoothstep(.40,.60,fbm(q*.9+5.,3)),pk=fbm(p*11.+w*3.+uSeed,7)*.86+ch*.20-.045,land=smoothstep(.605,.625,pk),sh=smoothstep(.47,.605,pk),cu=fbm(vec3(p.x*3.,p.y*7.,p.z*3.)+w*5.+uSeed,7);
  al=mix(vec3(.0015,.013,.050),vec3(.004,.050,.105),smoothstep(.3,.72,cu));al=mix(al,vec3(.006,.13,.17),sh*sh*.8);al=mix(al,vec3(.05,.42,.40),smoothstep(.62,.97,sh)*(.6+.5*fbm(p*40.,3)));
  vec3 g=mix(vec3(.05,.10,.035),vec3(.20,.15,.10),smoothstep(.63,.74,pk));al=mix(al,mix(vec3(.62,.54,.38),g,smoothstep(.612,.632,pk))*(.7+.5*fbm(p*60.,3)),land);
  float il=lat+(fbm(p*5.,5)-.5)*.30,lead=smoothstep(.02,.10,ck),ice=smoothstep(.74,.80,il)*mix(lead,1.,smoothstep(.84,.95,il));al=mix(al,vec3(.70,.82,.88)*(.72+.4*fbm(p*26.,4)),ice);
  if(wr){al=mix(al,mix(vec3(.045,.095,.032),vec3(.13,.115,.095),max(st*.8,smoothstep(.12,.34,rl)))*(.7+.5*fbm(p*60.,3))*ao,land*smoothstep(.0,.015,er4.a)*.9);}h=.30+.012*cu+(wr?land*(.03+rl):max(pk-.6,0.)*1.6);h=mix(h,.37+.04*fbm(p*20.,3),ice);wat=(1.-land)*(1.-ice);
  vec3 dl;vec4 pf=cell(p*34.,dl);float rf=step(.80,pf.x)*smoothstep(.40,.55,clus+sh*.5)*(1.-ice)*smoothstep(.30,.24,length(dl)); // 浮城：一座座圓形平台
  al=mix(al,vec3(.30,.31,.30)*(.6+.8*pf.y),rf*.75);wat*=1.-rf;h+=rf*.05;float liv=max(rf,land*.9*(1.-ice))+sh*.12*(1.-ice);pop=liv*.9+(1.-ice)*(.03+clus*.12);city=rf*(.75+pts*.3)+land*(clus*(pts+road*.4)+pts*.25)*(1.-ice);
 }else if(uType==6){ // 結晶星：黑色岩床上長滿晶簇，大裂谷是唯一有人住的地方
  vec3 d1,d2,d3,j=w*.55;vec4 a=cell(p*4.6+j,d1),b=cell(p*12.+j*2.,d2),e=cell(p*31.+j*3.,d3);float fld=smoothstep(.40,.58,fbm(q*1.8+7.,5)+a.x*.10-.05),t1=dot(d1,a.xyz-.5),t2=dot(d2,b.xyz-.5),t3=dot(d3,e.xyz-.5);
  float rv=(1.-smoothstep(.0,.085,ck+(fbm(p*9.,4)-.5)*.05))*smoothstep(.53,.60,fbm(q*1.5+21.,4)),fc=clamp(.5+t1*1.1+t2*.9+t3*.6,0.,1.);
  vec3 ro=mix(vec3(.018,.020,.034),vec3(.085,.080,.115),fbm(p*13.+w*2.,6)),cr=mix(vec3(.012,.055,.13),vec3(.26,.50,.66),fc*fc*fc);cr=mix(cr,mix(vec3(.055,.018,.15),vec3(.44,.26,.66),fc*fc),smoothstep(.50,.66,fbm(q*1.2-4.,3)+a.z*.14-.07));
  cr*=(.40+1.0*b.y)*(.7+.6*e.y);cr+=vec3(.30,.42,.50)*(smoothstep(.04,.0,a.w)*.26+smoothstep(.05,.0,b.w)*.22+smoothstep(.05,.0,e.w)*.08);al=mix(ro,cr,fld);al=mix(al,vec3(.006,.012,.022),rv*.92);
  h=clamp(.36+fbm(q*2.,5)*.12+fld*(.10*a.y+t1*.42+t2*.17+t3*.06)-rv*.16,0.,1.);wat=0.;float liv=rv*smoothstep(.35,.6,clus+.35);pop=liv*.9+.02;city=liv*(.35+pts);
 }else if(uType==7){ // 都市星：六面街廓、三種尺度的板塊、幾座巨型都會與環城幹道
  vec4 a=plot(p,4.,0.),b=plot(p,17.,1.),d=plot(p,54.,1.);float g1=smoothstep(.035,.012,a.w),g2=smoothstep(.10,.03,b.w),g3=smoothstep(.16,.05,d.w),mg=0.,rg=0.;
  for(int i=0;i<7;i++){vec3 hh=h33(uSeed+float(i)*4.3);float lo=float(i)*2.4+hh.x,sl=-.72+float(i)*.24+(hh.y-.5)*.2;vec3 k=vec3(cos(lo)*sqrt(1.-sl*sl),sl,sin(lo)*sqrt(1.-sl*sl));float r=acos(clamp(dot(p,k),-1.,1.))/(.17+.20*hh.z);if(r<1.25){mg=max(mg,smoothstep(1.,.1,r));rg=max(rg,(smoothstep(.040,.012,abs(fract(r*4.)-.5)*.25)+smoothstep(.055,.02,abs(fract(atan(dot(p,normalize(cross(k,vec3(.3,1.,.2)))),dot(p,cross(k,normalize(cross(k,vec3(.3,1.,.2))))))*1.9099)-.5)*r*.5))*smoothstep(1.1,.95,r));}}rg=min(rg,1.);
  float ind=smoothstep(.50,.62,fbm(q*2.2+4.,4)+a.x*.12-.06),old=fbm(p*17.+w*2.,6);al=mix(vec3(.024,.036,.052),vec3(.125,.155,.185),smoothstep(.1,.9,a.y*.35+b.y*.35+fbm(q*2.6-9.,5)*.6-.15));al=mix(al,mix(vec3(.085,.040,.022),vec3(.040,.032,.032),b.z),ind*step(.45,b.x)*.8);
  al=mix(al,vec3(.30,.34,.37),step(.965,b.x)*.6);al=mix(al,vec3(.14,.17,.20),step(.90,d.x)*.45);al=mix(al,vec3(.018,.055,.030),step(.982,b.z)*step(.35,1.-ind)*.85);al=mix(al,vec3(.23,.255,.27),mg*.6);al*=(.74+.45*d.y)*(.50+.95*old);al*=1.-.80*g1;al*=1.-.30*g2*(1.-g1);al*=1.-.16*g3;al=mix(al,al*.25,rg*.85);
  float res=step(.955,a.z)*(1.-g1)*(1.-mg);al=mix(al,vec3(.01,.03,.045),res);wat=res; // 蓄水區：僅存的水面
  h=clamp(.36+a.x*.05+b.x*.05+d.x*.05+mg*.14*d.z-g1*.12-g2*.02-rg*.05-res*.06,0.,1.);pop=(1.-res)*(.45+.35*clus+.5*mg);city=(1.-res)*(g1*.85+rg*.95+g2*.42*(.4+b.y)+(.10+.34*step(.45,d.z)*d.x+mg*.45)*(.55+pts*.7)*(1.-ind*.55));
 }else{ // 氣態巨行星：剪切帶狀雲與風暴
  float t=p.y+(fbm(vec3(p.x,p.y*3.,p.z)*2.2+uSeed,5)-.5)*.15,b1=fbm(vec3(t*7.,uSeed.x,1.),4),b2=fbm(vec3(t*24.,uSeed.y,2.),3),sw=fbm(vec3(p.x*3.,t*26.,p.z*3.)+w*3.+uSeed,6);
  vec3 pa=.5+.5*cos(6.2832*(uSeed.z*.17+vec3(0.,.1,.22)));al=mix(vec3(.27,.14,.07),vec3(.62,.49,.35),smoothstep(.32,.68,b1));al=mix(al,vec3(.74,.67,.56),smoothstep(.5,.72,b2)*.6);al*=mix(vec3(1.),pa*1.2+.3,.55);al*=.62+.75*sw;
  for(int i=0;i<5;i++){vec3 k=h33(uSeed+float(i)*5.1),a=k-.5;a.y*=.7;a=normalize(a);vec3 d=p-a;float r=length(vec3(d.x,d.y*2.1,d.z))/(.05+.13*k.z*k.z);al=mix(al,mix(vec3(.66,.31,.17),vec3(.8,.74,.64),step(.6,k.x))*(.7+.45*sin(r*14.+sw*9.)),smoothstep(1.,.55,r)*.75);al*=1.-.3*exp(-pow((r-1.05)*6.,2.));}
  h=.3;pop=.02+clus*smoothstep(.45,.6,b1);city=pop*pts*.35;
 }
 if(uPass==0)gl_FragColor=vec4(sqrt(clamp(al*uTint,0.,1.)),clamp(h+(h31(vec3(gl_FragCoord.xy,7.))-.5)/${GFX.real ? '4096.' : '255.'},0.,1.));
 else if(uPass==1)gl_FragColor=vec4(min(city,1.),wat,min(pop,1.),ck);
 else gl_FragColor=vec4(clamp((fbm(p*15.,4)-.5)*1.7+.5,0.,1.),rdg(p*18.,3),min(pop,1.),1.);
}