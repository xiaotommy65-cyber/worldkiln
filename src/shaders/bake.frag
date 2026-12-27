precision highp float;varying vec2 vUv;uniform vec3 uSeed,uTint;uniform float uVar;
#if uType==7
uniform vec4 uHub[${HUBS}];uniform vec3 uCiv,uToneA,uToneB; // 城市配方（src/data/cities.ts）：大市區的方向與半徑；海平面、綠地、工業區；最暗與最亮的地面
#endif
${NOISE}
// 格線是正的雜訊，切出門檻後會有方方的邊；每一層多疊一份轉過角度的就看不出來。只給雲和城市用，地形不能動（會對不上舊的傷痕）
float fbr(vec3 p,int o){const mat3 R=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60);float a=.5,s=0.,n=0.;OCT vec3 q=R*p+vec3(5.3,1.7,8.9);float v=vn(p);if(i<3)v=.5+(v+vn(q)-1.)*.707;s+=a*v;n+=a;a*=.5;p=q*2.03;}return s/n;}
vec3 dirOf(vec2 u){float t=3.14159265*(1.-u.y),p=u.x*6.2831853;return vec3(-cos(p)*sin(t),cos(t),sin(p)*sin(t));}
float edge(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),r=g+h33(i+g)-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}
 return sqrt(b)-sqrt(a);}
float crackle(vec3 p){vec3 w=vec3(vn(p*5.),vn(p*5.+9.),vn(p*5.-9.))-.5;
 return clamp(min(edge(p*4.2+w*.9)*1.5,edge(p*11.+w*1.6)*1.7+.07),0.,1.);}
// 花椰菜狀的對流胞：每一格一團，中間高、邊緣低。圓心只在格子中間那一半晃，最近的一定在周圍八格裡，不必找二十七格
float puffs(vec3 p){vec3 i=floor(p-.5),f=p-i;float a=.75;for(int k=0;k<8;k++){vec3 g=vec3(k&1,(k>>1)&1,k>>2),r=g+.25+.5*h33(i+g)-f;a=min(a,length(r));}return 1.-a;}
// 一片雲的濃淡與雲頂高低。x 是大尺度的雲系（座標扭曲過），細節一律留在原位長出來：細節也跟著扭，會被拉成一條條油畫筆刷。
// 濃淡拉得很開：只有雲系中心是厚的，往外越來越薄，透得出地表。厚的地方慢慢飽和、不切平，凹凸大多來自大尺度，小顆粒只長在對流區，否則整片會像揉過的紙
vec2 deck(float x,vec3 c,vec3 p,vec3 k){if(x<.32)return vec2(0.,.4);
 float f0=fbr(c*4.2+k*2.4+uSeed*1.3,4),f1=fbr(c*13.+k*3.+uSeed,${GFX.map > 2048 ? 5 : 4}),f2=fbr(p*47.+uSeed,${GFX.map > 2048 ? 4 : 3}),cu=smoothstep(.47,.66,fbr(c*3.1+uSeed+40.,3));
 float y=x+(f0-.5)*.62+(f1-.5)*.34,t=pow(max(y+(f2-.5)*.20-.44,0.)/${GFX.real ? '.42' : '.46'},1.7),th=t/(1.+.8*t)*1.45,bl=puffs(p*24.+(f1-.5)*5.)*.5+puffs(p*61.+(f2-.5)*4.)*.5;
 float pop2=smoothstep(.52,.80,bl*.55+f2*.42+(f1-.5)*1.3)*cu*smoothstep(.36,.52,x+(f0-.5)*.3);
 return vec2(max(min(th,1.)*(1.-.30*cu*(1.-bl)),pop2*.30),clamp(.30+min(th,1.)*.22+(f0-.5)*.85+(f1-.5)*.30+(bl-.49)*.34*cu,0.,1.));}
// 晶胞：xyz 是這一塊的亂數、w 是到邊界的距離；dl 是相對晶心的位置，用來讓每一塊斜向不同方向
vec4 cell(vec3 p,out vec3 dl){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;vec3 id=i;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),r=g+h33(i+g+uSeed)-f;float d=dot(r,r);if(d<a){b=a;a=d;id=i+g;dl=r;}else if(d<b)b=d;}return vec4(h33(id+3.7+uSeed),sqrt(b)-sqrt(a));}
// 街廓：把平面切成一塊塊大小不一的矩形。xyz 亂數、w 是離街道多遠
vec4 lots(vec2 u,float k){u.x+=.5*h31(vec3(floor(u.y),k,3.));vec2 i=floor(u),f=fract(u);vec3 h=h33(vec3(i,k)+uSeed);float c=.3+.4*h.x;if(h.y>.6){float s=step(c,f.x);i.x+=s*.5;f.x=s>.5?(f.x-c)/(1.-c):f.x/c;}else if(h.y<.35){float s=step(c,f.y);i.y+=s*.5;f.y=s>.5?(f.y-c)/(1.-c):f.y/c;}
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
  vec3 u=vec3(p.x,p.y*2.,p.z)*2.3+uSeed*2.,k=vec3(fbm(u,4),fbm(u+5.,4),fbm(u-5.,4))-.5;vec2 dk=deck(fbr(u*1.5+k*2.4,5)+(fbm(p*1.7+uSeed,3)-.5)*.5-.06,p,p,k);float v=dk.x*.9,ey=1.,st=0.;
  for(int i=0;i<5;i++){vec3 h=h33(uSeed+float(i)*3.7);float sg=i%2==0?1.:-1.,lo=float(i)*1.2566+h.x*.7,la=sg*(.16+.42*h.y),R=i==0?.50:.20+.24*h.z;vec3 a=vec3(cos(lo)*cos(la),sin(la),sin(lo)*cos(la)),X=normalize(cross(a,vec3(0.,1.,0.))),Y=cross(X,a);
   float r=acos(clamp(dot(p,a),-1.,1.))/R;if(r>1.7)continue;r*=1.+(fbm(p*9.+k*2.,4)-.5)*.35;float th=atan(dot(p,Y),dot(p,X))*sg,sp=th*2.+log(r+.03)*5.2+(fbm(p*16.+k*3.,5)-.5)*2.6,arm=.5+.5*cos(sp),fine=fbm(vec3(cos(th+log(r+.03)*2.6)*3.,sin(th+log(r+.03)*2.6)*3.,r*16.),5);
   float den=exp(-r*r*2.1)*mix(1.,smoothstep(.15,.95,arm),smoothstep(.10,.55,r))*(.55+.8*fine);den=smoothstep(.10,.62,den);st=max(st,den);v=max(v*smoothstep(.5,1.4,r),den);ey=min(ey,smoothstep(.035,.075,r));}
  gl_FragColor=vec4(v*ey,mix(dk.y,clamp(fbm(u*6.+k,5)*.7+v*.35,0.,1.),st),tilt(p));return;}
 if(uPass==2&&uType==3){gl_FragColor=vec4(0.,.5,tilt(p));return;} // 荒岩星沒有雲
#if uPass==2&&uType==9
 {float y=p.y+(fbm(p*2.2+uSeed,5)-.5)*.16,b=fbm(vec3(p.x*2.,y*9.,p.z*2.)+uSeed+w*2.,6),f=fbm(p*vec3(9.,30.,9.)+w*8.,5);gl_FragColor=vec4(clamp(.66+.42*(b-.5)+.20*(f-.5)+.10*lat,0.,1.),clamp(.5+(f-.5)*.7,0.,1.),tilt(p));return;} // 甲烷星的霧：整片蓋住，只有淡淡的橫紋
#endif
#if uPass==2&&uType==11
 { // 晨昏星的雲：正午上空一個慢慢轉的大氣旋（中間是空的，看得到底下的黑玻璃），晨昏圈上一條碎雲
  float A=acos(clamp(p.x,-1.,1.)),th=atan(p.z,p.y),sp=th*2.+log(A+.06)*3.4+(fbm(p*7.+uSeed,5)-.5)*3.6,n=fbr(p*5.+w*3.+uSeed,7),arm=smoothstep(.1,1.,.5+.5*cos(sp));
  float cy=smoothstep(.10,.24,A)*smoothstep(.80,.30,A)*arm*smoothstep(.40,.66,n)*.85,ri=smoothstep(.95,1.25,A)*smoothstep(1.95,1.5,A)*smoothstep(.52,.74,fbr(p*vec3(5.,8.,8.)+w*4.+uSeed*2.,7))*.95;
  gl_FragColor=vec4(max(cy,ri),clamp(fbm(p*17.+w*5.,5),0.,1.),tilt(p));return;}
#endif
 if(uPass==2){ // 雲：把取樣點繞幾個氣旋中心旋轉
  vec3 c=p;for(int i=0;i<6;i++){vec3 a=normalize(h33(uSeed+float(i)*3.7)-.5);float d=1.-dot(c,a);
   float t=(i%2==0?1.:-1.)*2.6*exp(-d*70.);c=c*cos(t)+cross(a,c)*sin(t)+a*dot(a,c)*(1.-cos(t));}
  vec3 u=vec3(c.x,c.y*1.9,c.z)*2.1+uSeed*2.;vec3 k=vec3(fbm(u,4),fbm(u+5.,4),fbm(u-5.,4))-.5;
  float x=fbr(u*1.4+k*2.2,5)+(fbr(c*1.7+uSeed,3)-.5)*.5,ci=smoothstep(.50,.90,fbr(vec3(c.x*5.,c.y*17.,c.z*5.)+k*3.+uSeed*3.,5)+(x-.5)*.6)*.36; // ci：外圍順著風的卷雲
  vec2 d=deck(x,c,p,k);gl_FragColor=vec4(max(d.x,ci),d.y,tilt(p));return;}
 float c=fbm(q+w*1.5,8)+(uType==0?uVar*.05:0.),ck=crackle(p+uSeed);vec3 al;float h,wat=0.,pop=0.,city=0.,turn=1.;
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
 }else if(uType==7){ // 都市星：海岸、大市區、市區之間的幹道、各有朝向的街區。樓房是另外蓋上去的（city.ts），這裡是地面與遠看的樣子
#if uType==7
  float rr=9.,hs=1.,hy=0.;vec3 hc=vec3(0.,1.,0.);
  for(int i=0;i<${HUBS};i++){vec4 k=uHub[i];if(k.w<=0.)continue;float r=acos(clamp(dot(p,k.xyz),-1.,1.))/k.w;if(r<rr){rr=r;hc=k.xyz;hs=k.w;}
   for(int j=1;j<4;j+=2){vec4 o=uHub[(i+j)%${HUBS}];if(o.w<=0.)continue;vec3 n=normalize(cross(k.xyz,o.xyz));if(dot(cross(k.xyz,p),n)<0.||dot(cross(p,o.xyz),n)<0.)continue;float d=abs(dot(p,n)+(fbm(p*3.+float(i+j),3)-.5)*.10);hy=max(hy,smoothstep(.0034,.0010,d)*(j==1?1.:.7));}}
  float hw=smoothstep(1.5,.1,rr);hw=mix(hw,hw*hw,.4);float n5=fbm(p*9.+w,5);
  // 兩層街區：區界是大馬路，每一小區的街道自己有朝向；靠近市中心改成放射加環狀
  vec3 dl,d2;vec4 D=cell(p*4.6,dl),S=cell(p*14.,d2);vec3 cc=normalize(p+d2/14.),X=normalize(cross(cc,vec3(.31,.95,.07))),Y=cross(X,cc);float an=D.x*1.5708+(S.x>.72?.7854:0.);X=X*cos(an)+Y*sin(an);Y=cross(X,cc);vec2 u=vec2(dot(p-cc,X),dot(p-cc,Y));float sd=floor(S.z*97.);
  float ar=smoothstep(.022,.006,D.w),sr=smoothstep(.030,.010,S.w),rg=0.,core=0.;
  if(rr<1.){vec3 HX=normalize(cross(hc,vec3(.3,1.,.2))),HY=cross(HX,hc),o=p-hc;vec2 v=vec2(dot(o,HX),dot(o,HY));float th=atan(v.y,v.x)/6.2831853,R=floor(rr*4.),na=6.+floor(h31(hc*9.+uSeed)*5.),m=(R+1.)*.25*hs*6.2831853;core=1.;X=normalize(HX*v.x+HY*v.y);u=vec2(rr*hs,th*m);sd=R+3.;
   float sp=abs(fract(th*na+(fbm(p*5.,3)-.5)*.5)-.5)/na*6.2831853*rr*hs;rg=max(smoothstep(.0046,.0014,sp)*smoothstep(.04,.12,rr),smoothstep(.0046,.0014,abs(abs(fract(rr*4.+(fbm(p*6.+3.,3)-.5)*.7+.5)-.5)*.25*hs))*smoothstep(.35,.5,vn(p*7.+R*5.)+.25*(1.-rr)));ar=sr=0.;}
  vec4 g=lots(u*13.,sd+63.),a=lots(u*44.,sd),b=lots(u*125.,sd+31.);
  float sv=c+hw*.075+(a.x-.5)*.010+(b.x-.5)*.005,lift=smoothstep(1.15,.35,rr+(n5-.5)*.9);sv=max(sv,mix(sv,uCiv.x+.03,lift)); // 市區落在海上就填出一塊地
  float land=smoothstep(uCiv.x-.0016,uCiv.x+.0016,sv),sh=smoothstep(uCiv.x-.09,uCiv.x,sv);
  float ind=smoothstep(.54,.62,fbm(q*1.9+4.,5)+uCiv.z+(a.z-.5)*.05)*(1.-smoothstep(1.3,.7,rr)),gr=smoothstep(.57,.63,fbm(q*2.9+21.,6)+uCiv.y+(b.z-.5)*.07)*(1.-.75*hw)*(1.-ind)*step(.12,b.y);gr=max(gr,core*step(.90,g.z)*step(.15,b.y));
  float road=max(max(ar*.9,sr*.6),rg),st1=smoothstep(.06,.02,a.w),st2=smoothstep(.14,.04,b.w);
  float t=clamp(.40+(fbm(q*2.1-9.,5)-.5)*1.1+(n5-.5)*.6+(core>.5?(g.y-.5)*.55-.10:(S.y-.5)*.22)+(a.y-.5)*.24+(b.y-.5)*.34+hw*.12,0.,1.);
  al=mix(uToneA,uToneB,t);al=mix(al,uToneA*mix(vec3(1.15,.80,.62),vec3(.8),b.z)*(.6+.9*b.y),ind*.85);al=mix(al,mix(vec3(.016,.036,.020),vec3(.050,.066,.034),fbm(p*40.,4))*(.75+.5*b.y),gr*.9);
  al*=.70+.62*fbm(p*70.,4);al*=1.+.55*step(.94,b.z)*(1.-gr)-.35*step(b.z,.12);al*=(1.-.34*st2)*(1.-.30*st1);al=mix(al,uToneA*.55,road*.8);
  vec3 sea=mix(vec3(.003,.010,.021),vec3(.010,.036,.048),sh*sh);al=mix(sea*(.8+.4*n5),al,land);al=mix(al,uToneB*.55,hy*(1.-land)*.9);al=mix(al,uToneA*.6,hy*land*.7);
  wat=(1.-land)*(1.-hy);h=mix(.30,.345+land*(b.y*.030+a.y*.030+(n5-.5)*.10+hw*.05)-(st2*.010+st1*.018+max(road,hy)*.030)-gr*.02,land);
  pop=land*(.26+.30*n5+.60*hw)*(1.-.75*gr)*(1.-.35*ind)*(1.-.6*max(road,hy));
  // 夜景：市中心最亮，沿著幹道往外拉成光絲；住宅區是散的；工業區稀疏；海是黑的
  float fab=smoothstep(.36,.70,fbm(q*2.6+13.,6)+hw*.25);city=land*((.05+.34*fab*fab)*(.25+1.5*b.x*b.x)*(1.-.75*ind)*(1.-.85*gr)+hw*hw*(.18+.34*b.x*b.x+.10*g.x)+(ar*.45+sr*.30)*fab*fab+smoothstep(.80,.97,rdg(p*7.+w*2.5+uSeed,4))*(.10+.45*fab)+st1*.16*fab+rg*(.55+.4*hw));city=max(city,hy*(.55+.35*n5));
  #if uPass==3
  vec3 E=normalize(vec3(p.z,1e-5,-p.x)),N=cross(p,E);turn=fract(atan(-dot(X,N),dot(X,E))/1.5707963+1.);
  #endif
#endif
 }else if(uType==8){ // 裸核星：被撞光外殼的鐵鎳核。大片撞擊盆地、磨亮的金屬平原、橄欖石脈，懸崖切得很直
  float f=fbm(q*1.6+w*2.2,7),k=crat(p,1.7,.75)*1.5+crat(p,4.1,.6)*.8+crat(p,10.,.6)*.36+crat(p,25.,.65)*.16,m=smoothstep(.44,.60,fbm(q*1.1+w+13.,5)),sc=rdg(q*1.5+w*1.8+4.,6),gr=fbm(vec3(p.x*9.,p.y*46.,p.z*9.)+w*7.,5);
  al=mix(vec3(.036,.038,.043),vec3(.185,.210,.245),m*(.35+.9*f));al*=.70+.55*gr;al=mix(al,vec3(.105,.052,.030)*(.6+.8*f),smoothstep(.52,.70,fbm(q*2.3-8.,6))*(1.-m)*.75);
  float ol=smoothstep(.50,.66,fbm(p*19.+w*3.,5))*smoothstep(.52,.64,fbm(q*1.4+31.,4));al=mix(al,vec3(.085,.076,.044)*(.4+1.1*fbm(p*90.,3)),ol*.6);al*=1.+clamp(k*1.9,-.62,.75);al=mix(al,vec3(.34,.35,.37),smoothstep(.70,.92,sc)*.4*m);al*=.76+.40*fbm(p*70.,4);
  h=clamp(.42+(f-.5)*.16+k*.62+smoothstep(.55,.62,sc)*.055,0.,1.);wat=0.;float liv=smoothstep(-.02,-.09,k)*(.4+.6*clus);pop=liv*.8+.015*clus;city=liv*clus*(pts+road*.35);
 }else if(uType==9){ // 甲烷星：平常被霧蓋著。赤道是一條條黑沙丘，高地是髒冰，兩極有液態甲烷的湖，河道分岔流進去
  float el=fbm(q*1.5+w*1.6,8),mt=rdg(q*2.2+w,6),n4=fbm(p*48.,4),be=smoothstep(.46,.28,lat+(fbm(p*3.,4)-.5)*.34)*smoothstep(.56,.47,el),du=.5+.5*sin((p.y+(fbm(p*5.+w,4)-.5)*.10)*230.+w.x*14.);
  float lk=smoothstep(.50,.66,lat+(fbm(p*2.4+7.,4)-.5)*.5)*smoothstep(.470,.462,el),rv=smoothstep(.93,.985,rdg(q*2.1+w*2.6+17.,5))*smoothstep(.42,.60,lat)*(1.-lk);
  al=mix(vec3(.145,.090,.050),vec3(.33,.255,.175),smoothstep(.44,.66,el+.10*(mt-.5)));al=mix(al,vec3(.052,.030,.016)*(.55+.95*du),be*.88);al*=.66+.62*n4;al=mix(al,vec3(.44,.38,.30),smoothstep(.70,.90,mt)*smoothstep(.52,.64,el)*.5);
  al=mix(al,vec3(.095,.052,.024),smoothstep(.485,.468,el)*(1.-be)*.5);wat=max(lk,rv*.8);al=mix(al,vec3(.004,.006,.008),wat);h=mix(.30+max(el-.465,0.)*1.0+mt*.10*smoothstep(.5,.62,el)+be*du*.012,.295,lk)-rv*.02;
  float liv=(1.-lk)*(1.-be*.8)*smoothstep(.62,.50,abs(el-.52)*4.);pop=liv*(.04+clus);city=liv*clus*(pts*1.2+road*.45);
 }else if(uType==10){ // 空殼星：像海綿一樣，坑比地多。坑壁陡、坑底黑，燈火都在坑底
  vec3 d1,d2,d3,j=w*.5;vec4 a=cell(p*4.2+j,d1),b=cell(p*9.5+j*1.6,d2),e=cell(p*22.+j*3.,d3);float n4=fbm(p*40.,4),f=fbm(q*1.7+w*2.,6);
  float r1=length(d1)/(.30+.26*a.x),r2=length(d2)/(.24+.30*b.x),r3=length(d3)/(.20+.32*e.x),z=(n4-.5)*.34;float o1=step(.22,a.y)*smoothstep(.0,.16,a.w),o2=step(.18,b.y)*smoothstep(.0,.16,b.w),o3=step(.25,e.y)*smoothstep(.0,.2,e.w);
  float p1=smoothstep(1.06,.62,r1+z)*o1,p2=smoothstep(1.06,.60,r2+z)*o2,p3=smoothstep(1.05,.55,r3+z)*o3,rm=max(max(exp(-pow((r1+z-1.10)*6.,2.))*o1,exp(-pow((r2+z-1.10)*5.,2.))*o2*.8),exp(-pow((r3+z-1.1)*4.,2.))*o3*.4);
  float dp=clamp(p1*.62+p2*(.50-.12*p1)+p3*.24,0.,1.);al=mix(vec3(.150,.138,.126),vec3(.30,.275,.245),f)*(.62+.72*n4);al=mix(al,vec3(.42,.395,.36),clamp(rm,0.,1.)*.55*(1.-dp));
  float fl=smoothstep(.28,.60,dp);al=mix(al,al*vec3(.36,.30,.27),smoothstep(.06,.4,dp));al=mix(al,vec3(.020,.014,.011)*(.6+n4),fl*.92);h=clamp(.52+(f-.5)*.12+rm*.035-dp*.42,0.,1.);wat=0.;
  pop=fl*(.35+clus)+.01;city=fl*(.16+clus)*(pts*1.1+.10+road*.25);
 }else if(uType==11){ // 晨昏星：+X 永遠正午。正中央曬成黑色玻璃，峽谷呈放射狀，明暗交界一圈有水有草，背面整片是冰
  float wb=(fbm(p*2.6+uSeed,5)-.5)*.40+(fbm(p*11.+w,5)-.5)*.10,A=acos(clamp(p.x,-1.,1.))+wb,th=atan(p.z,p.y),n4=fbm(p*46.,4),el=fbm(q*1.7+w*1.4,7),mt=rdg(q*2.5+w,7);vec2 ra=vec2(cos(th),sin(th));
  float ry=rdg(vec3(ra*(5.+2.*w.x),A*1.3+uSeed.x)+w*1.1,6),rf=rdg(vec3(ra*15.,A*2.6+uSeed.y)+w*2.6,5),cn=smoothstep(.66,.90,ry)*smoothstep(.34,.62,A)*smoothstep(1.32,1.05,A),cf=smoothstep(.68,.92,rf)*smoothstep(.45,.75,A)*smoothstep(1.32,1.1,A);
  vec3 sd=mix(vec3(.205,.112,.068),vec3(.27,.205,.140),smoothstep(.62,1.12,A));sd=mix(sd,vec3(.105,.048,.032),smoothstep(.38,.62,fbm(q*2.3+9.,6))*smoothstep(1.2,.6,A));sd*=.62+.72*n4;sd=mix(sd,sd*vec3(.24,.20,.19),max(cn,cf*.75));
  vec3 gl=mix(vec3(.016,.013,.013),vec3(.085,.048,.034),smoothstep(.45,.70,el))*(.6+.8*n4);gl=mix(gl,vec3(.085,.035,.020),smoothstep(.04,.0,ck)*.45);al=mix(gl,sd,smoothstep(.33,.56,A+(mt-.5)*.16));
  float rg=smoothstep(1.06,1.20,A)*smoothstep(1.62,1.50,A),se=rg*smoothstep(.505,.492,el+(n4-.5)*.012);vec3 g=mix(vec3(.030,.070,.026),vec3(.125,.125,.045),fbm(p*21.,4))*(.65+.7*n4);g=mix(g,vec3(.17,.135,.105),smoothstep(.55,.85,mt)*smoothstep(.52,.62,el));
  al=mix(al,g,rg*(1.-.25*smoothstep(1.24,1.08,A)));al=mix(al,mix(vec3(.010,.085,.105),vec3(.005,.030,.060),smoothstep(.49,.44,el)),se);float mr=max(cn,cf*.7)*smoothstep(.98,1.14,A);al=mix(al,vec3(.012,.075,.085),mr*.7);
  float ic=smoothstep(1.50,1.60,A+(mt-.5)*.18),cr=(1.-smoothstep(.0,.075,ck))*ic;al=mix(al,mix(vec3(.50,.63,.70),vec3(.80,.87,.91),smoothstep(.4,.62,el))*(.74+.36*n4),ic);al=mix(al,vec3(.10,.27,.36),cr*.75);
  h=.33+(el-.47)*.34*(1.-ic)+mt*.10*(1.-se)*(1.-ic)-max(cn*.10,cf*.04)+ic*(.13+.05*el)-cr*.05;h=mix(h,.315,se);h-=.05*smoothstep(.55,.15,A);wat=max(se,mr*.7)*(1.-ic);
  float liv=rg*(1.-se)*(1.-ic)*smoothstep(.80,.55,mt);pop=liv*(.12+clus);city=liv*(clus*(pts*1.3+road*.6)+pts*.12);
 }else{ // 氣態巨行星：剪切帶狀雲與風暴
  float t=p.y+(fbm(vec3(p.x,p.y*3.,p.z)*2.2+uSeed,5)-.5)*.15,b1=fbm(vec3(t*7.,uSeed.x,1.),4),b2=fbm(vec3(t*24.,uSeed.y,2.),3),sw=fbm(vec3(p.x*3.,t*26.,p.z*3.)+w*3.+uSeed,6);
  vec3 pa=.5+.5*cos(6.2832*(uSeed.z*.17+vec3(0.,.1,.22)));al=mix(vec3(.27,.14,.07),vec3(.62,.49,.35),smoothstep(.32,.68,b1));al=mix(al,vec3(.74,.67,.56),smoothstep(.5,.72,b2)*.6);al*=mix(vec3(1.),pa*1.2+.3,.55);al*=.62+.75*sw;
  for(int i=0;i<5;i++){vec3 k=h33(uSeed+float(i)*5.1),a=k-.5;a.y*=.7;a=normalize(a);vec3 d=p-a;float r=length(vec3(d.x,d.y*2.1,d.z))/(.05+.13*k.z*k.z);al=mix(al,mix(vec3(.66,.31,.17),vec3(.8,.74,.64),step(.6,k.x))*(.7+.45*sin(r*14.+sw*9.)),smoothstep(1.,.55,r)*.75);al*=1.-.3*exp(-pow((r-1.05)*6.,2.));}
  h=.3;pop=.02+clus*smoothstep(.45,.6,b1);city=pop*pts*.35;
 }
 if(uPass==0)gl_FragColor=vec4(sqrt(clamp(al*uTint,0.,1.)),clamp(h+(h31(vec3(gl_FragCoord.xy,7.))-.5)/${GFX.real ? '4096.' : '255.'},0.,1.));
 else if(uPass==1)gl_FragColor=vec4(min(city,1.),wat,min(pop,1.),ck);
 else gl_FragColor=vec4(clamp((fbm(p*15.,4)-.5)*1.7+.5,0.,1.),rdg(p*18.,3),min(pop,1.),turn);
}