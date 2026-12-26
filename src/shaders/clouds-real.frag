precision highp float;${UNI}varying vec2 vUv;varying vec3 vP;${NOISE}${RAMP}${AIR}${SKY}${TRI}
${VOLUME}
${BLAST}
${EMBER}
// 極致畫質的雲。和 clouds.frag 同一份天氣、同樣會被震波與貫穿孔推開；差別在光：
// 雲頂依厚度墊高（視差），再朝太陽走幾步算前面擋了多少雲，所以有亮面、暗面與長影；薄的地方透明，不是一片白漆
void main(){vec3 p=normalize(vP),V=normalize(uCam-vP);vec2 vu=vUv;float va=0.,vh=0.,vl=1.,vk=0.;
#ifdef VOL
 if(uVol>0.){vk=uVol;va=march(p,vu,-V,vh,vl);} // 低空：雲有真的厚度，和精緻畫質同一套
#endif
 vec2 gx=dFdx(vUv),gy=dFdy(vUv);shove(p);gx*=bSq*1.5;gy*=bSq*1.5;bPull*=1.-vk;bTilt*=1.-.7*vk;bMass=min(bMass,mix(9.,1.35,vk));if(bMass!=1.)va=1.-pow(1.-min(va,.995),bMass);vec2 bl=blown(p); // 被推過來的雲：到它原本的位置去查天氣圖。立體雲只改濃淡
 float keep=1.-smoothstep(uHeal-.01,uHeal+.01,p.y);
 vec3 d=dent(vu)*keep;float h=glow(vu).r*keep;
 float s=max(sqrt(1.-p.y*p.y),.03);vec3 E=vec3(p.z,0.,-p.x)/s,No=cross(p,E);vec2 k=vec2(.15915494/s,.31830989),cu=vu+vec2(uCloudRot,0.)+bl;float nv=max(dot(p,V),0.);
 cu-=vec2(dot(V,E),dot(V,No))*k/(nv+.35)*((bl==vec2(0.)?tx2(tC,cu):textureGrad(tC,cu,gx,gy)).r+bRim*.8)*.0055*(1.-vk);vec4 t=bl==vec2(0.)?tx2(tC,cu):textureGrad(tC,cu,gx,gy);
 float far=length(uCam),nr=uLook.z*smoothstep(2.6,1.5,far),tx=.5;if(vk>0.){
#ifdef VOL
 if(va>.01)tx=puff(p,7.).r*.5+puff(p.zxy,31.).r*.5;
#endif
 }else if(nr>.01){float m;vec3 q=p+vec3(uTime*.00022,0.,uTime*.00012);tx=tri(p,q,16.,m).w*.5+tri(p.zxy,q.zxy,58.,m).w*.3;tx+=.2*tri(p.yzx,q.yzx,170.,m).w;}
 float cov=t.r*(abs(uLook.w-4.)<.5?.22:1.-.55*uLava); // 氣態星整顆都是雲，只留一層薄紗
 cov=max(cov-(1.-cov)*nr*clamp(1.05-tx*1.9,0.,1.)*.55,0.);
 cov=min(cov*bMass+bRim*.22*smoothstep(.42,.75,t.g)*t.r,1.2);
 cov=mix(cov,va*1.08,vk);
 for(int i=0;i<8;i++){if(i>=uAny.x)break;vec4 o=uBore[i];if(o.w<=0.)continue;float c=dot(p,o.xyz);if(uBoreD[i].x>=1.)c=abs(c);cov*=smoothstep(o.w*1.4,o.w*4.,acos(clamp(c,-1.,1.))+(t.g-.5)*.03);}cov*=1.-.8*smoothstep(.15,.8,d.b);
 float ash=smoothstep(.45,.75,t.g+.15*vn(p*9.+uTime*.05))*smoothstep(.2,.9,d.b)*.55*(1.-smoothstep(.05,.35,h));
 cov*=1.-smoothstep(.02,.25,h);
 float sd=dot(p,uSun),al=mix(1.-exp(-cov*(3.4+1.4*t.g)),cov,vk)*uCloud;
 if(al+ash<.004)discard;
 // 朝太陽走：太陽越低，前面的雲擋得越多。雲頂高的地方先照到
 vec2 so=vec2(dot(uSun,E),dot(uSun,No))*k;float top=cov*(.55+.75*t.g)+nr*(tx-.5)*.35,occ=0.,gr=0.,lo=max(log2(length(fwidth(p))*${GFX.map / 6.3}),0.),sl=max(sd,.05)*42.;
 if(sd>-.2)for(int i=1;i<7;i++){float x=.0016*float(i)*(1.+.42*float(i));vec4 c=textureLod(tC,cu+so*x,lo);float ct=c.r*(.55+.75*c.g);if(i<4)gr+=(top-ct)*(i==1?1.5:.7);occ+=max(ct-top-x*sl,0.)*(1.-float(i)*.09);}
 float lit=exp(-occ*2.1)*clamp(.74+gr*1.5+(tx-.5)*nr*.9-dot(bTilt,uSun)*.3,.22,1.12-.25*min(bRim,1.)),wrap=smoothstep(-.10,.42,sd);
 vec3 T=uAir>.1?sunT(1.012,sd):vec3(1.),sc=vec3(1.62,1.52,1.42)*uSunC*T;
 vec3 skyl=texture2D(tAir,airUV(1.012,sd)).rgb*airB()*H*3.2*uSunC;
 float mu=dot(-V,uSun),rimL=(1.-smoothstep(.1,.7,cov))*pow(max(mu,0.),6.)*1.6; // 逆光時薄邊透亮
 vec3 base=mix(mix(vec3(.80,.81,.83),vec3(.30,.22,.2),uLava),vec3(.09,.08,.08),ash/(ash+cov*uCloud+.001));
 float day=wrap*(lit*.86+.05+rimL);if(vk>0.){float hg=.5775*pow(1.4225-1.3*mu,-1.5)*.7+.96*pow(1.04+.4*mu,-1.5)*.3;day=mix(day,wrap*(.16+.84*vl)*(.45+.6*vh)*(.55+.8*tx)+smoothstep(-.1,.2,sd)*hg*.25*vl*(1.25-va),vk);}
 vec3 c=base*(sc*day+skyl*.75+vec3(.003,.0045,.008));
 for(int i=0;i<${NL};i++){if(i>=uAny.w)break;vec3 L=uLA[i].xyz-vP;c+=base*uLB[i]*.2/(1.+dot(L,L)*uLA[i].w*2.2);}
 c+=base*bFire*.35;if(uHot>0.)c+=base*ember(vu)*seep(cov*4.)*mix(.7,2.2,smoothstep(1.1,1.8,length(uCam)));
 al=clamp(al+ash,0.,.97)*(1.-uCrit)*mix(smoothstep(0.,.10,nv),1.,vk);
 vec4 at=sky(vP);gl_FragColor=vec4(c*(1.-at.a)+at.rgb,al);}
