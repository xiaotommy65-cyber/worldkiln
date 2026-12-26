precision highp float;${UNI}varying vec2 vUv;varying vec3 vP;${NOISE}${RAMP}${TRI}${AIR}${SKY}
// 低空立體雲（只有精緻畫質會編進來，uVol 是 0 時走原本那一層）。雲是殼裡的一塊塊凸起：底平、頂鼓，厚度跟著雲量走。
// 沿視線分 VOL 段，每段用兩端的深淺直接積分，所以段數少也沒有分層條紋，不必撒雜點
${VOLUME}
${BLAST}
${EMBER}
void main(){vec3 p=normalize(vP);vec2 vu=vUv;
#ifdef VOL
 float va=0.,vh=0.,lit=1.;vec3 vr=normalize(vP-uCam);if(uVol>0.)va=march(p,vu,vr,vh,lit);
#endif
 vec2 cu=vu+vec2(uCloudRot,0.),gx=dFdx(vUv),gy=dFdy(vUv);shove(p);gx*=bSq*1.5;gy*=bSq*1.5;
 // 被推過來的雲：到它原本的位置去查天氣圖。立體雲只改濃淡、不搬位置
#ifdef VOL
 bPull*=1.-uVol;bTilt*=1.-.7*uVol;bMass=min(bMass,mix(9.,1.35,uVol));if(bMass!=1.)va=1.-pow(1.-min(va,.995),bMass);
#endif
 vec2 bl=blown(p);cu+=bl;vec4 t=bl==vec2(0.)?tx2(tC,cu):textureGrad(tC,cu,gx,gy);float keep=1.-smoothstep(uHeal-.01,uHeal+.01,p.y);
 vec3 d=dent(vu)*keep;float h=glow(vu).r*keep;
 // 沒有雲也沒有落塵的地方（通常是半顆星球）完全透明，不必算。以 2×2 像素為單位一起跳，後面自動算模糊層級才不會出錯
 float on=t.r*uCloud*step(.004,bMass)>0.||d.b>.2?1.:0.;
#ifdef VOL
 if(va>0.)on=1.; // 立體雲是沿視線累積的，腳下這一點沒有雲也可能看得到雲
#endif
 on+=abs(dFdx(on));on+=abs(dFdy(on));if(on<=0.){gl_FragColor=vec4(0.);return;}
 float s=max(sqrt(1.-p.y*p.y),.03);vec3 E=vec3(p.z,0.,-p.x)/s,No=cross(p,E);float cov=t.r*(.62+.6*t.g),nr=uLook.z*smoothstep(2.7,1.5,length(uCam));float tx=.5;if(nr>.01){
#ifdef VOL
 if(uVol>0.){if(va>.01)tx=puff(p,7.).r*.5+puff(p.zxy,31.).r*.5;}else
#endif
 {float m;vec3 q=p+vec3(uTime*.00022,0.,uTime*.00012);float a=tri(p,q,16.,m).w,b=tri(p.zxy,q.zxy,58.,m).w;tx=a*.58+b*.42;}cov*=mix(1.,smoothstep(.24,.60,tx*.80+cov*.42),nr);}
 cov=min(cov*bMass+bRim*.22*smoothstep(.42,.75,t.g)*t.r,1.15);
#ifdef VOL
 cov=mix(cov,va*1.08,uVol);
#endif
 for(int i=0;i<8;i++){if(i>=uAny.x)break;vec4 o=uBore[i];if(o.w<=0.)continue;float c=dot(p,o.xyz);if(uBoreD[i].x>=1.)c=abs(c);cov*=smoothstep(o.w*1.4,o.w*4.,acos(clamp(c,-1.,1.))+(t.g-.5)*.03);}cov*=1.-.8*smoothstep(.15,.8,d.b);
 float ash=smoothstep(.45,.75,t.g+.15*vn(p*9.+uTime*.05))*smoothstep(.2,.9,d.b)*.55*(1.-smoothstep(.05,.35,h));
 cov*=1.-smoothstep(.02,.25,h);
 float sd=dot(p,uSun);float dif=smoothstep(-.12,.5,sd)*clamp(.86+1.7*(t.r-tx2(tC,cu+vec2(dot(uSun,E)/(6.2831853*s),dot(uSun,No)/3.14159265)*.016).r),.32,1.25);
 vec3 sc=mix(vec3(1.1,.52,.3),vec3(1.3,1.28,1.25),smoothstep(-.05,.3,sd))*uSunC;
 vec3 base=mix(mix(vec3(.72,.73,.75),vec3(.30,.22,.2),uLava),vec3(.09,.08,.08),ash/(ash+cov*uCloud+.001));
 dif*=1.+nr*((tx-.45)*1.5-.22);
#ifdef VOL
 if(uVol>0.){float mu=dot(vr,uSun),hg=.5775*pow(1.4225-1.3*mu,-1.5)*.7+.96*pow(1.04+.4*mu,-1.5)*.3;dif=mix(dif,smoothstep(-.12,.4,sd)*(.2+.8*lit)*(.45+.6*vh)*(.55+.8*tx)+smoothstep(-.1,.2,sd)*hg*.25*lit*(1.25-va),uVol);}
#endif
 dif+=smoothstep(-.12,.5,sd)*clamp(-dot(bTilt,uSun)*.7,-.45,.3); // 雲牆朝太陽的那一面亮、背面暗
 vec3 c=base*(sc*max(dif,0.)+vec3(.008,.012,.02)*(1.+nr*2.));
 for(int i=0;i<${NL};i++){if(i>=uAny.w)break;vec3 L=uLA[i].xyz-vP;c+=base*uLB[i]*.2/(1.+dot(L,L)*uLA[i].w*2.2);}
 c+=base*bFire*.35;
 if(uHot>0.)c+=base*ember(vu)*seep(cov*4.)*mix(.7,2.2,smoothstep(1.1,1.8,length(uCam)));
 float al=clamp(cov*uCloud+ash,0.,.94)*(1.-uCrit);vec3 V=normalize(uCam-vP);float ed=smoothstep(.0,.22,dot(p,V));
#ifdef VOL
 ed=mix(ed,1.,uVol);
#endif
 al*=ed;
 vec4 at=sky(vP);gl_FragColor=vec4(c*(1.-at.a)+at.rgb,al);}