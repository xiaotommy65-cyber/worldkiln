precision highp float;varying float vM,vH;varying vec3 vO,vW,vQ,vN,vG;varying vec4 vE;uniform vec3 uSunW,uSunC;uniform float uTime,uLiv;${NOISE}${WORLDLIGHT}${METAL}
#ifdef DENT
varying float vK;
#endif
#ifdef OWN
varying vec4 vC;varying vec2 vUv;uniform sampler2D tMap;
#endif
// 敵方：無光澤的氧化紅舊漆，邊緣磨掉一大圈、露出暗鋼；和我方乾淨的半光澤烤漆一眼就分得開
void main(){vec3 V=-normalize(vW);float id=floor(vM+.5),tn=(vM-id)*2.86,px=length(fwidth(vO))*.7,e=edgeD(vE),w=vn(vO*70.),fi=px<.002?vn(vO*230.):.5,wr=edgeW(e*.55,px,w,fi);vec3 n=edgeN(vN,vG,e,px);if(!gl_FrontFacing)n=-n;
#ifdef DENT
 // 捏扁的地方：每一面各朝各的方向，摺痕磨出亮鋼
 if(vK>0.){vec3 f=normalize(cross(dFdx(vW),dFdy(vW)));if(dot(f,V)<0.)f=-f;n=normalize(mix(n,f,min(1.,vK*1.6)));wr=max(wr,vK*smoothstep(.52,.72,vn(vO*95.)));}
#endif
 float ln=edgeL(e,px,.0040),ro=.50,F0=.05,met=0.;vec3 al=(uLiv<.5?vec3(.265,.046,.026):vec3(.046,.072,.112))*(1.+.26*tn)*(.74+.46*w);
 if(uLiv>1.5&&id==1.){al=vec3(.300,.270,.205)*(1.+.3*tn)*(.74+.42*w);ro=.52;}                                                                   // 旗艦的骨白機件
 else if(id==1.){float st=vn(vO*vec3(180.,180.,24.));al=vec3(.105,.105,.112)*(.7+.5*st)*(1.+.9*wr);ro=.44-.1*wr;F0=.44;met=1.;ln*=.5;}
 else{if(id==4.&&uLiv>1.5){al=vec3(.62,.34,.026)*(.8+.3*w);ro=.42;}else if(id==4.){al=vec3(.265,.225,.150)*(1.+.2*tn)*(.78+.36*w);ro=.56;}
#ifdef OWN
 if(vC.a>.25)al=vC.rgb*vC.rgb*(vC.a>.75?texture2D(tMap,vUv).rgb:vec3(1.));   // 外部模型自己的顏色
#endif
 al=mix(al,vec3(.115,.100,.095),wr*.9);F0=mix(F0,.42,wr);ro=mix(ro,.40,wr);met=wr*.6;}
 if(uLiv>1.5)al*=1.-.7*smoothstep(.9,1.,vQ.z);
 al=mix(al,vec3(.62,.80,.92)*(.8+.4*w),vQ.y*.85);ro=mix(ro,.12,vQ.y);met*=1.-vQ.y;al*=(1.-.55*vQ.z*smoothstep(.35,.65,w))*(1.-.5*ln);
 float nl=max(dot(n,uSunW),0.),nv=max(dot(n,V),.02),a=specA(n,ro);vec3 h=normalize(uSunW+V),R=reflect(-V,n),f0=F0*mix(vec3(1.),al*2.4+.25,met);vec2 e2=ggxDirAlbedo(nv,ro);vec3 gs=glint(f0,worldGain(f0,e2.x),max(dot(n,h),0.),nl,nv,max(dot(V,h),0.),a)*1.68,fe=worldEnv(f0,e2);
 vec3 c=al*(1.-met)*(uSunC*nl*2.2+worldDiffuse(uE*n)*2.7+vec3(.13,.125,.12)*nv*.75)+uSunC*min(gs,.10+.8*smoothstep(0.,.35,nv))+(envRough(R,envLight(R,ro),ro)+eyeLight(R,V)*met*1.5)*fe;
 c+=mix(uLiv<.5?vec3(.55,.26,.16):vec3(.40,.38,.33),vec3(.35,.8,1.1),vQ.y)*pow(1.-nv,3.)*.42;                                                                                         // 輪廓光：在黑暗中也看得出敵人在哪
 if(id==2.)c=vec3(2.6,1.05,.30)*(1.-vQ.y*.85);if(id==3.)c=mix(vec3(1.7,1.25,.45),vec3(4.2,1.3,.35)*(1.2+.5*sin(uTime*40.)),vQ.x)*(1.-vQ.y*.8);
 
#ifdef DENT
 if((id==2.||id==3.)&&vK>.3)c*=.12+.88*step(.55,vn(vec3(uTime*31.,id,0.)))*(1.-vK);c+=vec3(1.7,.42,.07)*vK*vK*smoothstep(.70,.86,vn(vO*62.+3.))*.8;
#endif
 float em=uLiv>1.5?smoothstep(.70,.92,vn(vO*17.)*.75+w*.35)*.8:smoothstep(.60,.80,w);c+=vec3(1.6,.40,.06)*vQ.z*em*(.6+.4*sin(uTime*9.+vO.z*50.));c=mix(c,vec3(2.6,2.3,2.),vH*.75);gl_FragColor=vec4(c,1.);}
