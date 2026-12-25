precision highp float;varying float vM,vB,vA;varying vec3 vO,vW,vS,vN,vG;varying vec4 vE;uniform vec3 uSunW,uSunC,uFill,uFd,uEmb;uniform float uCh,uTh,uTime;uniform vec4 uTip;uniform vec3 uTipC;uniform vec2 uFk;${NOISE}${METAL}
#ifdef PIKE
uniform vec2 uPl;${PLASMA}
#endif
#ifdef OWN
varying vec4 vC;varying vec2 vUv;uniform sampler2D tMap;
#endif
#if ${GFX.real}
#define KEY 2.8
#define AMB .9
#define GLINT 1.7
#else
#define KEY 2.15
#define AMB 1.
#define GLINT 1.
#endif
// 三種料：外裝甲是半光澤烤漆（石白、窯綠、橘），關節是深色金屬，武器與光刃握把是拋光金屬。編號的小數是這個零件自己的深淺
void main(){vec3 V=-normalize(vW),n;float id=floor(vM+.5),tn=(vM-id)*2.86,px=length(fwidth(vO))*.7,e=edgeD(vE);bool mech=vB>7.5&&vB<19.5||vB>24.5;n=edgeN(vN,vG,e,px);if(!gl_FrontFacing)n=-n;
 float gr=vn(vO*46.+vB*5.),fi=px<.002?vn(vO*210.+vB):.5,wr=edgeW(e,px,gr,fi),z=smoothstep(.00055,.00016,px),ro,F0,met=0.,ln=0.;vec3 al;
 if(id==5.||id==9.){float st=vn(vO*(mech?vec3(190.,26.,190.):vec3(190.,190.,22.)));met=1.;                                                            // 金屬：順著零件方向拉絲，常摩擦的邊磨亮
  if(id==5.){al=vec3(.088,.093,.102)*(.78+.44*st)*(1.+.22*tn);ro=.40-.10*wr+.08*gr;F0=.42;al*=1.+1.1*wr;}else{al=vec3(.335,.340,.345)*(.92+.16*st);ro=.17+.12*gr-.03*wr;F0=.62;}ln=.5*edgeL(e,px,.0030);}
 else{al=vec3(.330,.330,.312);ro=.36;F0=.055;if(id==1.){al=vec3(.024,.142,.120);ro=.25;F0=.065;}if(id==6.){al=vec3(.60,.128,.017);ro=.31;}                      // 烤漆：越靠近邊越可能磨到底材
#ifdef OWN
  if(vC.a>.25)al=vC.rgb*vC.rgb*(vC.a>.75?texture2D(tMap,vUv).rgb:vec3(1.));   // 外部模型自己的顏色
#endif
  al*=(1.+.15*tn)*(.84+.26*gr);ln=edgeL(e,px,.0044);al*=1.-.05*smoothstep(.0044,.0048,e);ro+=(gr-.5)*.18;
  if(z>0.){float sc=smoothstep(.80,.90,vn(vO*vec3(1100.,60.,1100.)+7.))*smoothstep(.45,.7,gr),rv=smoothstep(.17,.11,length(fract(vO*185.)-.5))*(1.-smoothstep(.0008,.0014,abs(e-.0068)));al*=1.-z*.5*rv;wr=max(wr,z*sc*.7);ro+=z*(fi-.5)*.16;}  // 貼近才看得到：鉚釘與刮痕
  al=mix(al,vec3(.17,.175,.18),wr);F0=mix(F0,.46,wr);ro=mix(ro,.33,wr);met=wr*.85;}
 // 噴口燻黑
 float so=vB>19.5&&vB<22.5?smoothstep(.174,.210,vO.z):vB>16.5&&vB<18.5?smoothstep(.034,.006,length(vO-vec3(0.,-.0655,.026))):0.;so*=.55+.6*gr;al*=1.-.78*so;F0*=1.-.6*so;ro=mix(ro,.62,so);
 // 接縫與內側變暗：艦身越靠近主梁越少光，機甲用組模型時照實際形狀算好的 vA（facet.ts 的 shade），縫裡另外積一點灰
 float ao=mech?mix(.22,1.,vA):mix(.62,1.,smoothstep(.010,.052,length(vO.xy)));ao*=1.-.66*ln;al*=1.-.45*ln;if(mech)al*=mix(.55,1.,vA);
 float nl=max(dot(n,uSunW),0.),nv=max(dot(n,V),.02),sh=selfSh(vS,nl);vec3 h=normalize(uSunW+V),R=reflect(-V,n);float nh=max(dot(n,h),0.),a=specA(n,ro),fr=F0+(1.-F0)*pow(1.-nv,5.)*mix(.5,1.-ro*.6,met);
 vec3 dif=al*(1.-met)*(uSunC*nl*sh*KEY+uFill*(pow(max(.5+.5*dot(n,uFd),0.),2.)*1.15+.06)*ao+(vec3(.062,.070,.082)*(.6+.4*ao)+vec3(.15,.155,.16)*nv*ao)*AMB),tint=mix(vec3(1.),al*2.2+.24,met);
 vec3 c=dif+uSunC*min(ggx(nh,a)*fr*nl*sh*.42,3.2)*GLINT*tint+(envLight(R,ro)+studio(R,V)*met*1.6*AMB+uFill*met*.35*max(dot(R,uFd),0.))*fr*tint*mix(.45,1.,ao)*(1.-ro*.35);
 {float w=.5+.5*dot(n,uFd);c+=uEmb*ao*(al*(1.-met*.6)*w*w*2.6+(F0+.10)*tint*(pow(max(dot(R,uFd),0.),3.)*.9+pow(1.-nv,3.)*smoothstep(.15,.8,w)*2.4));} // 岩漿的紅光：朝下的面、反射與輪廓
 {vec3 L=uTip.xyz-vW;float d=dot(L,L);c+=(al*2.+F0*tint)*uTipC*max(dot(n,L)*inversesqrt(d+1e-9),0.)*ao*uTip.w/(uTip.w+d);} // 蓄力時槍尖的光
 if(id==2.){float hk=abs(vB-2.)<.5?uFk.x:abs(vB-3.)<.5?uFk.y:1.;c=vec3(1.9,.55,.09)*((.55+.25*sin(uTime*3.+vO.z*60.))*(.35+.65*hk)+uCh*3.2*hk);}if(id==3.)c=vec3(.7,1.5,1.7)*(.12+uTh*(.6+uTh*2.2));if(id==4.)c=mix(vec3(.02,.03,.035)+envLight(R,.05)*fr,vec3(1.7,1.15,.6),step(.35,fract(vO.x*260.)));
 if(id==7.)c=vec3(2.9,.95,.16)*(1.+uCh);if(id==8.)c=mix(vec3(.55,2.6,2.2),vec3(3.2,4.2,4.),pow(max(dot(n,V),0.),1.5));

#ifdef PIKE
 {float x=clamp(-vO.z/.25+.12,0.,1.),b=vn(vec3(vO.xy*70.,vO.z*34.+uTime*7.)),d=vn(vec3(vO.xy*230.+b*3.,vO.z*120.+uTime*11.)),f=1.-nv,g=uPl.x,ht=clamp(g-1.,0.,2.); // 槍身燒成電漿：從槍尖往槍尾蔓延。面是暗的青紫，亮的只有稜線、輪廓和流動的細脈，槍的形狀才看得清楚
  float cov=smoothstep(1.15-.62*g,1.45-.62*g,x+(b-.5)*.35)*min(g,1.),ed=clamp((.0017-e)/max(px,1e-5)+.5,0.,1.)*min(1.,.35+.0012/px),vein=smoothstep(.085,.02,abs(d-.5))*smoothstep(.35,.6,b)*(1.-smoothstep(.0012,.0035,px)*.7);
  if(id==2.)c=plasma(min(ht+.4*b,1.6))*(.35+.75*d)*uPl.y*(1.+.35*min(g,1.));
  vec3 w=plasma(ht*.5+.2*b)*(.10+.12*d+.95*f*f*f)+plasma(min(ht*.5+1.,2.))*(ed*.55+vein*.42);c=mix(c,min(c,vec3(.55))*.45+w*uPl.y,cov*.94);}
#endif
 gl_FragColor=vec4(c,1.);}
