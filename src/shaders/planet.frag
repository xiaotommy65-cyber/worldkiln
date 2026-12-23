precision highp float;${UNI}varying vec2 vUv;varying vec3 vP;${NOISE}${RAMP}
// 近看細節的高度場：依星球型態換一種質地
float dh(vec3 p,float water){float k=uLook.w;if(k<.5)return mix(fbm(p*230.,3)*.0015,fbm(p*vec3(420.)+vec3(uTime*.5,0.,-uTime*.4),2)*.0005,water);
 if(k<1.5)return rdg(p*170.,3)*.0026;if(k<2.5)return fbm(p*190.,3)*.0008+rdg(p*52.,2)*.0014;if(k<3.5)return fbm(p*260.,3)*.0009*(.4+1.2*vn(p*11.))-smoothstep(.70,.9,vn(p*78.))*.0016;return 0.;}
float hh(vec2 u){return texture2D(tA,u).a*.034-texture2D(tD,u).g*.055;}
void main(){
 vec3 p=normalize(vP);float s=max(sqrt(1.-p.y*p.y),.03);vec3 E=vec3(p.z,0.,-p.x)/s,No=cross(p,E);
 float n1=vn(p*62.),n2=vn(p*62.+19.),n3=vn(p*150.);
 // 貫穿孔：在片段內求視線與隧道內壁的交點，看得到地層斷面；打穿後直接露出背後的星空
 float rim=0.;for(int i=0;i<8;i++){vec4 o=uBore[i];if(o.w<=0.||p.y>uHeal)continue;vec3 ax=o.xyz;float D=uBoreD[i].x,cc=dot(p,ax);if(D>=1.&&cc<0.){ax=-ax;cc=-cc;}if(cc<.9)continue;
  float z0=dot(vP,ax);vec3 pp=vP-ax*z0;float rr=length(pp),R=o.w*(.86+.3*n1);
  if(rr<R){vec3 v=normalize(vP-uCam);float vz=dot(v,ax);vec3 vq=v-ax*vz;float A=dot(vq,vq)+1e-7,B=dot(pp,vq),tt=(-B+sqrt(max(B*B-A*(rr*rr-R*R),0.)))/A,dd=-tt*vz;vec3 w=vP+v*tt;float k=vn(w*46.)*.6+vn(w*120.)*.4,h=uBoreD[i].y;
   if(dd>2.*D){if(D>=1.)discard;gl_FragColor=vec4(hot(.62+.38*h)*(.7+.7*k)*(.5+h*1.6),1.);return;}
   float man=smoothstep(.02,.16,dd),cor=smoothstep(.55,.8,dd)*smoothstep(1.45,1.2,dd);vec3 wl=mix(vec3(.05,.038,.032)*(.5+k)*(1.-dd*6.),hot(.42+.26*k+.36*cor+.25*h)*(.55+.7*k+cor),man)+hot(h*.7)*h*.5;gl_FragColor=vec4(max(wl,0.),1.);return;}
  rim=max(rim,smoothstep(R*2.1,R,rr)*(.35+.65*uBoreD[i].y));}
 float fz=0.;for(int i=0;i<6;i++){vec4 o=uFz[i];if(o.w<=0.)continue;float x=acos(clamp(dot(p,o.xyz),-1.,1.))+(vn(p*13.)-.5)*.13+(n1-.5)*.035;fz=max(fz,smoothstep(o.w,o.w-.07,x));}if(p.y>uHeal)fz=0.;
 vec2 uv=vUv,du=uv+(vec2(n1,n2)-.5)*vec2(.0021/s,.0042);
 if(uLook.w>3.5){vec3 q=p*vec3(5.,16.,5.);uv.x+=(vn(q+vec3(uTime*.05,0.,0.))-.5)*.012+(vn(q*3.1-vec3(uTime*.09,0.,0.))-.5)*.004;uv.y+=(vn(q*1.7+vec3(0.,uTime*.04,9.))-.5)*.003;} // 氣態星：雲帶緩緩流動
 vec4 a=texture2D(tA,uv),b=texture2D(tB,uv);vec3 d=texture2D(tD,du).rgb;vec2 ht=texture2D(tH,du).rg;
 float keep=1.-smoothstep(uHeal-.01,uHeal+.01,p.y);d*=keep;ht*=keep;
 float dl=.0032,h0=hh(uv);vec2 g=vec2(hh(uv+vec2(dl/(6.2831853*s),0.))-h0,hh(uv+vec2(0.,dl/3.14159265))-h0)/dl;
 g+=(vec2(n3,vn(p*150.+7.))-.5)*(.10+.5*d.r)*(1.-b.g*(1.-d.r)*(1.-uLava));
 float nr=uLook.z*smoothstep(2.7,1.5,length(uCam)),dv=0.;if(nr>.01){float e=.0016,w=b.g*(1.-uLava)*(1.-smoothstep(.1,.5,d.r)),k0=dh(p,w);dv=k0;g+=vec2(dh(p+E*e,w)-k0,dh(p+No*e,w)-k0)/e*nr;}
 vec3 N=normalize(p-E*g.x*1.25-No*g.y*1.25),V=normalize(uCam-vP);
 float ck=b.a,water=b.g*(1.-uLava)*(1.-smoothstep(.1,.5,d.r));
 vec3 al=a.rgb*a.rgb*(.86+.28*n3);al=pow(al,vec3(uLook.y))*uLook.x;if(nr>.01)al*=1.+nr*((fbm(p*420.,3)-.5)*.9+(dv*400.-.42)*.35)*(1.-water*.85);
 vec3 ash=mix(vec3(.013,.011,.012),vec3(.052,.044,.041),n1*n3*1.5+smoothstep(.75,.35,d.r)*.35);
 al=mix(al,ash,smoothstep(.04,.62,d.r));al*=1.-uFrac*.35;
 fz*=(1.-smoothstep(.04,.3,ht.r))*(1.-.75*smoothstep(.2,.8,d.r));water*=1.-fz;float vein=1.-smoothstep(0.,.045,abs(vn(p*17.)-.5));al=mix(al,mix(vec3(.50,.70,.86),vec3(.86,.94,1.),n1*.6+n3*.5)*(1.-.45*vein),fz*.94);
 float sd=dot(p,uSun),nd=max(dot(N,uSun),0.)*smoothstep(-.06,.16,sd);
 vec2 so=vec2(dot(uSun,E)/(6.2831853*s),dot(uSun,No)/3.14159265)*.0135/max(sd,.18);float sh=1.-.72*texture2D(tC,vUv+so+vec2(uCloudRot,0.)).r*uCloud; // 雲影沿太陽方向偏移
 vec3 sunc=mix(vec3(1.5,.55,.2),vec3(1.55,1.45,1.32),smoothstep(-.02,.35,sd))*uSunC;
 vec3 c=al*(sunc*nd*sh*1.9+vec3(.010,.014,.022));
 vec3 H=normalize(uSun+V);float sp=pow(max(dot(normalize(p+(N-p)*.35),H),0.),210.);c+=sunc*sp*water*sh*.8*(.6+.8*n3)*smoothstep(-.02,.2,sd);
 c+=max(uIce*(1.-d.r),fz*1.6)*pow(max(dot(N,H),0.),30.)*.25*sunc*nd;c+=fz*vec3(.012,.03,.045);
 // 夜面燈火：受損像素（d.b）同步熄滅
 float night=smoothstep(.1,-.16,sd);c+=uCity*b.r*night*(1.-smoothstep(.05,.45,d.b))*(2.1+.5*sin(uTime*3.+n1*40.))*(1.-.6*(1.-sh));
 // 熔岩海（熔岩星）
 if(uLava>.5){float f=vn(p*26.+vec3(0.,uTime*.12,0.))*.6+vn(p*70.-uTime*.2)*.4;c+=hot(b.g*(.40+.42*f))*smoothstep(.1,.6,b.g)*(1.-d.r*.8)*.85*(1.-fz*.96);}
 // 熱度：越冷結殼越多，裂縫最後才熄
 float T=ht.r,crust=smoothstep(.0,.4,ck)*(.5+.5*n1)+.25*n3;
 float gl=T*1.22-(1.-T)*crust*.62;vec3 e=hot(gl)*(.86+.28*n3);
 float lum=dot(e,vec3(.4,.4,.2));e=mix(e,vec3(.34,.17,1.25)*lum*.95+vec3(.5,.42,.7)*pow(max(T,0.),6.),smoothstep(.02,.55,ht.g)*.92);
 // 深坑露出地函：持續悶燒
 e+=hot(rim*.95)*rim;
 float man=smoothstep(.62,1.,d.g)*(1.-smoothstep(.0,.3,ck+.12*n1))*uFrac;e+=hot(.42+.12*sin(uTime*1.3+n2*9.))*man*.9;
 // 開片：完整度越低，全球裂紋越亮
 float n0=vn(p*2.6+3.),m=smoothstep(n0*.95,n0*.95+.22,uFrac*1.18),ln=m*(1.-smoothstep(0.,.022+.062*uFrac+.24*uCrit,ck));
 e+=vec3(1.5,.5,.09)*ln*(.95+.4*sin(uTime*2.2+n0*22.))*(.5+uFrac)*(1.+uCrit*5.);e+=vec3(1.6,.7,.25)*uCrit*uCrit*.8;
 for(int i=0;i<${NW};i++){vec4 w=uWB[i];if(w.w<=0.)continue;float x=(acos(clamp(dot(p,uWA[i].xyz),-1.,1.))-uWA[i].w)/w.w;
  e+=w.rgb*(exp(-x*x*3.)+(x<0.?.28*exp(x*.55):0.))*(.55+.9*n1*n1);}
 for(int i=0;i<${NL};i++){vec3 L=uLA[i].xyz-vP;float q=dot(L,L);if(uLB[i].r+uLB[i].b<=0.)continue;c+=(al+.02)*uLB[i]*max(dot(N,L/sqrt(q)),0.)/(1.+q*uLA[i].w);}
 c+=e;
 c+=vec3(.45,1.,.8)*exp(-pow((p.y-uHeal)/.022,2.))*2.6;
 gl_FragColor=vec4(c,1.);}