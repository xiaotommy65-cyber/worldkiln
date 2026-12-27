precision highp float;${UNI}varying vec3 vP,vN,vUp;varying vec4 vF;flat varying vec4 vK;varying vec3 vE;uniform vec3 uToneA,uToneB;${RAMP}${AIR}${SKY}
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec4 at=sky(vUp)*mix(1.,.55,clamp((length(vP)-1.)*22.,0.,1.));float k=vK.x,sd=vK.y;
 if(k>6.5){gl_FragColor=vec4(vE*(1.-at.a)+at.rgb,1.);return;}
 vec3 N=normalize(vN),V=normalize(uCam-vP);float top=step(.5,vE.y),up=dot(vUp,uSun),day=smoothstep(-.06,.16,up),night=smoothstep(.16,-.10,up),live=1.-vK.w;
 vec3 al=mix(uToneA,uToneB,.18+.80*fract(sd*3.7)),e=vec3(0.);float gls=0.,open=0.;
 if(k<.5){al*=.62+.6*fract(sd*13.1);open=1.;}else if(k<1.5){al=mix(vec3(.030,.040,.050),uToneB*.45,.35*fract(sd*9.1));gls=1.;open=1.;}else if(k<2.5)al=mix(uToneA*1.3,vec3(.13,.135,.14),.5);else if(k<3.5)al=mix(vec3(.030,.062,.026),vec3(.085,.105,.045),h1(floor(vF.xy*1.7)));else if(k<4.5)e=vec3(.80,.92,1.)*(.35+1.5*night)*live;else if(k<5.5)al=mix(uToneB*.8,vec3(.16),.4);else e=hot(.62+.18*sin(uTime*1.7+sd*40.)+.12*sin(uTime*4.1+vF.x))*live*1.5;
 // 窗：一層樓 0.42 個單位。離遠了一格不到一個像素，就換成平均亮度，不會閃
 vec2 fl=vec2(.34,.42),w=vF.xy/fl;float px=max(length(dFdx(w)),length(dFdy(w))),near=smoothstep(.85,.30,px),mid=smoothstep(1.9,.8,px);
 if(top<.5&&open>.5){vec2 c=floor(w),f=fract(w);float s0=floor(sd*311.),fr=step(.16,f.x)*step(f.x,.86)*step(.26,f.y)*step(f.y,.84),fly=h1(vec2(c.y,floor(w.x/11.+sd*7.))+s0),
   flo=fly*fly*1.9,on=step(1.-vK.z*(.25+flo),h1(c+s0*1.7)),band=step(.90,h1(vec2(floor(c.y/7.),s0)));
  // 近看一格一格的窗，中等距離是一層一層亮著的樓面，再遠就是平均亮度
  float a=mix(vK.z*mix(.24,.50*flo,mid),fr*on*(.6+.6*flo),near);al*=mix(mix(.72,mix(.86,mix(.55,1.05,step(.42,abs(fract(w.x/6.+sd*3.)-.5))),step(.4,fract(sd*5.7))),mid),mix(1.10,gls>.5?.7:.30,fr),near);al*=1.-.35*band*mid;
  float cool=step(.62,fract(sd*17.3));vec3 lc=mix(uCity,vec3(.80,.90,1.),cool*.6)*(.55+.9*h1(c+s0)*near+.45*(1.-near));
  a*=mix(.10,1.7,pow(fract(sd*29.3),2.2))*mix(.75,1.5,vF.z*vF.z); // 每棟不一樣亮：大多暗著，少數整棟通明
  e+=lc*a*(1.-band*.8)*live*(night*1.5+.05);
  // 有些玻璃塔的稜線是一條冷白的光
  float rim=smoothstep(.42,.14,vE.z-abs(vF.x))*step(.72,fract(sd*23.7))*gls;e+=vec3(.70,.86,1.)*rim*live*night*.9;}
 else if(top>.5&&k<3.){vec2 r=vF.xy;al*=.80+.35*h1(floor(r*1.1)+floor(sd*97.));al*=1.-.4*step(.80,h1(floor(r*2.3)+7.))*near;}
 if(k>4.5&&k<5.5&&top>.5){float q=fract(length(vF.xy)*.42);e+=uCity*smoothstep(.10,.0,abs(q-.5))*(.12+1.1*night)*live;}
 if(k>1.5&&k<2.5&&vF.z>.90&&vE.z<.7&&sd>.35)e+=vec3(1.,.10,.05)*(.25+2.*step(.78,fract(uTime*.45+sd*9.)))*live; // 航空警示燈
 al=mix(al,vec3(.020,.017,.016)*(.6+sd),vK.w*.85);float fz=max(-vE.x,0.);al=mix(al,vec3(.30,.44,.54)*(.6+.6*sd),fz*(.45+.4*top));
 // 街道深處比較暗；太陽低的時候，下半截落在隔壁樓的影子裡
 float ao=mix(.30,1.,smoothstep(-1.,7.,vF.w)),sh=mix(smoothstep(-2.,3.,vF.w-9.*(1.-smoothstep(.0,.75,up))),1.,.12),nd=max(dot(N,uSun),0.);
 vec3 sunc=mix(vec3(1.5,.55,.2),vec3(1.55,1.45,1.32),smoothstep(-.02,.35,up))*uSunC,skyl=texture2D(tAir,airUV(1.,up)).rgb*airB()*H*3.2*uSunC,R=reflect(-V,N);
 vec3 c=al*(sunc*nd*day*sh*1.9+(vec3(.013,.017,.026)*2.+skyl)*(.62+.38*dot(N,vUp))*ao+vec3(.05)*day*ao*uSunC);
 float edge=pow(1.-max(dot(N,V),0.),4.);c+=fz*vec3(.012,.03,.045)+(gls*.8+.2)*(skyl*(.10+.7*edge)*ao+sunc*pow(max(dot(R,uSun),0.),60.)*day*sh*(.25+1.1*gls)*(1.-vK.w));
 c+=al*uCity*night*live*(top>.5?.30+.25*exp(-max(vF.w,0.)*.2):2.3*exp(-max(vF.w,0.)*.35)+.12); // 街燈從底下往上照
 for(int i=0;i<${NL};i++){if(i>=uAny.w)break;if(uLB[i].r+uLB[i].b<=0.)continue;vec3 L=uLA[i].xyz-vP;float q=dot(L,L);c+=(al+.02)*uLB[i]*(.25+.75*max(dot(N,L/sqrt(q)),0.))/(1.+q*uLA[i].w);}
 c+=e+hot(vE.x*1.1)*exp(-max(vF.w,0.)*.45)*step(.02,vE.x);
 gl_FragColor=vec4(c*(1.-at.a)+at.rgb,1.);}
