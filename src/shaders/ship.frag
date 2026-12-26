precision highp float;varying float vM,vB,vA;varying vec3 vO,vW,vS,vN,vG;varying vec4 vE;uniform vec3 uSunW,uSunC,uFill,uFd,uEmb;uniform float uCh,uTh,uTime;uniform vec4 uTip;uniform vec3 uTipC;uniform vec2 uFk;${NOISE}${METAL}
#ifdef PIKE
uniform vec2 uPl;${PLASMA}
#endif
#ifdef OWN
varying vec4 vC;varying vec2 vUv;uniform sampler2D tMap;
#endif
#if ${GFX.real}
#define KEY 2.8
#define AMB 1.05
#define GLINT 1.7
#else
#define KEY 2.15
#define AMB 1.18
#define GLINT 1.
#endif
// 四種料：烤漆（石白、窯綠、橘）外面有一層透明保護漆、石墨色陶瓷裝甲、深色關節金屬、拋光金屬。編號的小數是這個零件自己的深淺
void main(){vec3 V=-normalize(vW),n;float id=floor(vM+.5),tn=(vM-id)*2.86,px=length(fwidth(vO))*.7,e=edgeD(vE);bool mech=vB>7.5&&vB<19.5||vB>24.5;n=edgeN(vN,vG,e,px);if(!gl_FrontFacing)n=-n;bool metal=id==5.||id==9.;
 // 三種大小的斑駁：lo 整塊板子的髒污、gr 漆面、fi 貼近才看得到；st 順著零件方向的拉絲或流痕
 float lo=vn(vO*15.+vB*3.7),gr=vn(vO*46.+vB*5.),fi=px<.002?vn(vO*210.+vB):.5,st=vn(vO*(metal?(mech?vec3(190.,26.,190.):vec3(190.,190.,22.)):(mech?vec3(120.,12.,120.):vec3(120.,120.,12.)))+vB),wr=edgeW(e,px,gr,fi)*(.45+1.1*smoothstep(.34,.66,lo)),z=smoothstep(.00055,.00016,px),ro,F0,met=0.,ln=0.,cc=0.;vec3 al;
 float so=vB>19.5&&vB<22.5?smoothstep(.176,.212,vO.z):vB>16.5&&vB<18.5?smoothstep(.030,.004,length(vO-vec3(0.,-.0655,.026))):0.;so*=.7+.5*gr; // 離噴口多近
 if(metal){met=1.;                                                            // 金屬：順著零件方向拉絲，常摩擦的邊磨亮，凹處積油
  if(id==5.){al=vec3(.082,.088,.098)*(.74+.5*st)*(1.+.26*tn);ro=.42-.12*wr+.16*(lo-.5);F0=.42;al*=1.+1.3*wr;}else{al=vec3(.335,.342,.350)*(.88+.22*st);ro=.17+.16*gr*lo-.03*wr;F0=.62;}ln=.5*edgeL(e,px,.0030);}
 else{al=vec3(.355,.368,.375);ro=.44;F0=.045;cc=1.;if(id==1.){al=vec3(.020,.108,.094);ro=.38;}if(id==6.){al=vec3(.52,.105,.014);ro=.40;}if(id==10.){al=vec3(.052,.057,.064);ro=.46;F0=.06;cc=.35;}
#ifdef OWN
  if(vC.a>.25)al=vC.rgb*vC.rgb*(vC.a>.75?texture2D(tMap,vUv).rgb:vec3(1.));   // 外部模型自己的顏色
#endif
  float dt=smoothstep(.42,.80,st*.55+lo*.55)*(mech?1.25-vA*.75:.7);al*=(1.+.13*tn)*(.90+.16*gr);ln=edgeL(e,px,.0044)*smoothstep(-.12,.0,tn);al*=mix(vec3(1.),vec3(.60,.57,.53),dt*.62);ro+=(gr-.5)*.16+dt*.20;cc*=1.-.75*dt;   // 髒污順著零件往下流，縫邊最多；有灰的地方保護漆不亮
  if(z>0.){float sc=smoothstep(.80,.90,vn(vO*vec3(1100.,60.,1100.)+7.))*smoothstep(.45,.7,gr),rv=smoothstep(.17,.11,length(fract(vO*185.)-.5))*(1.-smoothstep(.0008,.0014,abs(e-.0068)));al*=1.-z*.4*rv;wr=max(wr,z*sc*.6);ro+=z*(fi-.5)*.16;}  // 貼近才看得到：鉚釘與刮痕
  wr=min(wr,1.);al=mix(al,vec3(.17,.175,.18),wr);F0=mix(F0,.46,wr);ro=mix(ro,.33,wr);met=wr*.85;cc*=1.-wr;}
 // 刻痕與拉絲真的有凹凸：把高度的變化換成法線，光線掃過去才會動。遠看時淡掉，才不會閃
 {vec3 dx=dFdx(vW),dy=dFdy(vW);float sg=clamp((e-(metal?.0030:.0044))/.00016,-1.,1.)*ln*.5*smoothstep(.00040,.00014,px),H=(gr-.5)*.00016+(metal?(st-.5)*.00011:0.)+(fi-.5)*.00003,k=length(dx)/max(length(dFdx(vO)),1e-9);vec3 a=cross(dy,n),b=cross(n,dx);float d=dot(dx,a);n=normalize(abs(d)*n-sign(d)*((dFdx(H)*smoothstep(.0011,.0003,px)+dFdx(e)*sg)*a+(dFdy(H)*smoothstep(.0011,.0003,px)+dFdy(e)*sg)*b)*k+n*1e-12);}
 // 噴口：先燒出草黃、紫、藍的回火色，最靠近火的地方燻黑
 vec3 burn=mix(vec3(1.),mix(vec3(1.15,.90,.62),mix(vec3(.78,.62,.70),vec3(.50,.60,.76),smoothstep(.42,.68,so)),smoothstep(.20,.45,so)),smoothstep(.04,.22,so)*met);float sk=smoothstep(.62,1.05,so)+so*(1.-met)*.8;al*=1.-.75*min(sk,1.);F0*=1.-.55*min(sk,1.);ro=mix(ro,.60,min(sk,1.));cc*=1.-min(so,1.);
 // 接縫與內側變暗：艦身越靠近主梁越少光，機甲用組模型時照實際形狀算好的 vA（facet.ts 的 shade），縫裡另外積一點灰
 float ao=mech?mix(.16,1.,vA*vA*.35+vA*.65):mix(.62,1.,smoothstep(.010,.052,length(vO.xy)));ao*=1.-.66*ln;al*=1.-.45*ln;if(mech)al*=mix(.5,1.,vA);
 float nl=max(dot(n,uSunW),0.),nv=max(dot(n,V),.02),sh=selfSh(vS,nl);vec3 h=normalize(uSunW+V),R=reflect(-V,n);float nh=max(dot(n,h),0.),a=specA(n,ro),f5=pow(1.-nv,5.),fr=F0+(1.-F0)*f5*mix(.5,1.-ro*.6,met),fc=(.04+.90*f5)*cc;
 vec3 dif=al*(1.-met)*(uSunC*nl*sh*KEY+uFill*(pow(max(.5+.5*dot(n,uFd),0.),2.)*1.15+.06)*ao+(vec3(.062,.070,.082)*(.6+.4*ao)+vec3(.15,.155,.16)*nv*ao)*AMB),tint=mix(vec3(1.),(al*2.2+.24)*burn,met),E=envLight(R,ro);
 vec3 c=dif+uSunC*min(ggx(nh,a)*fr*nl*sh*.42,3.2)*GLINT*tint+(E+studio(R,V)*met*1.6*AMB+uFill*met*.35*max(dot(R,uFd),0.))*fr*tint*mix(.35,1.,ao)*(1.-ro*.35);
 c=c*(1.-fc*.6)+(uSunC*min(ggx(nh,specA(n,.20))*nl*sh*.42,9.)*GLINT+(E+studio(R,V)*1.2*AMB)*ao)*fc; // 保護漆：漆面上再一層又薄又亮的反光
 {float w=.5+.5*dot(n,uFd);c+=uEmb*ao*(al*(1.-met*.6)*w*w*2.6+(F0+.10)*tint*(pow(max(dot(R,uFd),0.),3.)*.9+pow(1.-nv,3.)*smoothstep(.15,.8,w)*2.4));} // 岩漿的紅光：朝下的面、反射與輪廓
 {vec3 L=uTip.xyz-vW;float d=dot(L,L);c+=(al*2.+F0*tint)*uTipC*max(dot(n,L)*inversesqrt(d+1e-9),0.)*ao*uTip.w/(uTip.w+d);} // 蓄力時槍尖的光
 float core=smoothstep(0.,max(.0022,px),e); // 發光的零件中間最熱、靠邊暗下去，才像一塊燒紅的東西，不是貼紙
 if(id==2.){float hk=abs(vB-2.)<.5?uFk.x:abs(vB-3.)<.5?uFk.y:1.;c=mix(vec3(.75,.12,.012),vec3(1.75,.60,.13),core)*((.42+.16*sin(uTime*3.+vO.z*60.)+.22*(gr-.5))*(.35+.65*hk)+uCh*3.2*hk);}if(id==3.)c=c*.25+vec3(.7,1.5,1.7)*(.025+uTh*(.6+uTh*2.2))*nv;if(id==4.)c=mix(vec3(.02,.03,.035)+E*fr,vec3(1.7,1.15,.6),step(.35,fract(vO.x*260.))*.5);
 if(id==7.)c=mix(vec3(1.1,.20,.02),vec3(2.7,.98,.22),core)*(.85+uCh)+E*fr;if(id==8.)c=mix(vec3(.55,2.6,2.2),vec3(3.2,4.2,4.),pow(max(dot(n,V),0.),1.5));

#ifdef PIKE
 {float x=clamp(-vO.z/.25+.12,0.,1.),b=vn(vec3(vO.xy*70.,vO.z*34.+uTime*7.)),d=vn(vec3(vO.xy*230.+b*3.,vO.z*120.+uTime*11.)),f=1.-nv,g=uPl.x,ht=clamp(g-1.,0.,2.); // 槍身燒成電漿：從槍尖往槍尾蔓延。面是暗的青紫，亮的只有稜線、輪廓和流動的細脈，槍的形狀才看得清楚
  float cov=smoothstep(1.15-.62*g,1.45-.62*g,x+(b-.5)*.35)*min(g,1.),ed=clamp((.0017-e)/max(px,1e-5)+.5,0.,1.)*min(1.,.35+.0012/px),vein=smoothstep(.085,.02,abs(d-.5))*smoothstep(.35,.6,b)*(1.-smoothstep(.0012,.0035,px)*.7);
  if(id==2.)c=plasma(min(ht+.4*b,1.6))*(.35+.75*d)*uPl.y*(1.+.35*min(g,1.));
  vec3 w=plasma(ht*.5+.2*b)*(.10+.12*d+.95*f*f*f)+plasma(min(ht*.5+1.,2.))*(ed*.55+vein*.42);c=mix(c,min(c,vec3(.55))*.45+w*uPl.y,cov*.94);}
#endif
 gl_FragColor=vec4(c,1.);}
