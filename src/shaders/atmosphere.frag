precision highp float;${UNI}varying vec2 vUv;${AIR}
// 從鏡頭看出去，大氣的顏色只跟「離地平線多遠」和「轉到太陽的哪一邊」有關，所以每幀先烤成一張小表：
// 左半是看得到地面的方向、右半是地平線外，越靠地平線越密；直的是繞一圈的角度（左右對稱，只存半圈）。
// 地表、雲、天邊那一圈（limb.frag）畫的時候各查一次（lib-sky.glsl），不必再疊一整層半透明的大氣
void main(){vec2 u=clamp((vUv*vec2(SKW,SKH)-.5)/vec2(SKW*.5-1.,SKH-1.),0.,2.);bool hit=vUv.x<.5;if(!hit)u.x=clamp((vUv.x*SKW-SKW*.5-.5)/(SKW*.5-1.),0.,1.);
 float d=max(length(uCam),1.0001),x=u.x*u.x,th=asin(min(RG/d,1.)),A=hit?asin(min(RG*(1.-x)/d,1.)):d>RT?asin(mix(RG,RT,x)/d):mix(th,3.14159265,x),rr=hit?RG*(1.-x):d*sin(A);
 vec3 na,sa;skyAxis(na,sa);vec3 r=na*cos(A)+(sa*cos(u.y*3.14159265)+cross(na,sa)*sin(u.y*3.14159265))*sin(A);
 float b=-d*cos(A),c=d*d,g=hit?max(RG*RG-rr*rr,1e-6):-1e-6,q=sqrt(max(RT*RT-rr*rr,0.)),t0=max(-b-q,0.),t1=max(-b+q,t0+1e-6);
#if REAL
// 極致畫質：空氣分子與靠近地面的塵埃分開算，濃度往上遞減的速度不同，邊緣才會由白、藍一路退到黑；逆光時塵埃把日出染成金色
 if(hit)t1=max(min(t1,-b-sqrt(g)),t0+1e-6);
 vec3 B=airB(),S=vec3(0.),M=vec3(0.),W=vec3(0.),O=vec3(0.);float Bm=.016*uAir/H,mu=dot(r,uSun),od=0.,jt=.5;
 float tm=hit?t1:clamp(-b,t0,t1),w0=tm-t0,w1=t1-tm; // 取樣往最貼近地面的那一點集中；看得到地面的地方路短又平滑，取樣減到三分之一（UHD 770 量過，這裡最貴）
 int n=hit?${GFX.air}/3:${GFX.air};float dn=1./float(n);for(int i=0;i<n;i++){float f0=float(i)*dn,f1=f0+dn,f=f0+jt*dn;vec3 F=vec3(f0,f,f1);if(hit)F=1.-(1.-F)*(1.-F);else{F=F*2.-1.;F=F*abs(F);}
  vec3 T=hit?t0+F*w0:tm+vec3(F.x<0.?F.x*w0:F.x*w1,F.y<0.?F.y*w0:F.y*w1,F.z<0.?F.z*w0:F.z*w1);float ds=T.z-T.x;vec3 p=uCam+r*T.y;float R=length(p),h=max(R,1.)-1.,rho=exp(-h/H),rm=rho*rho*sqrt(rho);
  vec3 e=(B*rho+Bm*rm)*ds;O+=e*.5;vec4 a=texture2D(tAir,airUV(R,dot(p,uSun)/R));vec3 V=exp(-O*1.15)*ds,L=V*exp(-B*a.a*SX);S+=L*rho;M+=L*rm;W+=V*rho*a.rgb;O+=e*.5;od+=rho*ds;}
 float ph=.75*(1.+mu*mu),mie=.4224/pow(1.5776-1.52*mu,1.5);vec3 col=(S*ph*B+W*B*1.1+M*Bm*min(mie,14.)*.8)*uSunC*1.12*(hit?mix(.62,1.,smoothstep(.45,.1,sqrt(max(g,0.)))):1.);
 col+=vec3(1.6,.6,.2)*uCrit*(1.-exp(-od*22.))*1.4;gl_FragColor=vec4(col,(1.-dot(exp(-O),vec3(.333)))*(1.-uCrit));
#else
// 沿視線取樣：單次散射加多重散射，日落變色、夜面變暗、遠處地表變淡都由消光自然產生
 float k=1.,low=smoothstep(1.5,1.15,c);if(hit){t1=max(min(t1,-b-sqrt(g)),t0+1e-6);k=mix(1.,mix(.42,mix(.07,.84,smoothstep(.16,.90,t1)),low),smoothstep(0.,mix(.35,.12,low),g));}
 vec3 B=airB(),S=vec3(0.),M=vec3(0.),W=vec3(0.);float ds=(t1-t0)/${GFX.air}.,od=0.,mu=dot(r,uSun);
 for(int i=0;i<${GFX.air};i++){vec3 p=uCam+r*(t0+(float(i)+.5)*ds);float R=length(p),rho=exp(-(max(R,1.)-1.)/H);od+=rho*ds*.5;vec4 a=texture2D(tAir,airUV(R,dot(p,uSun)/R));vec3 V=exp(-B*od)*rho*ds,T=V*exp(-B*a.a);S+=T;M+=T*rho;W+=V*a.rgb;od+=rho*ds*.5;}
 S*=mix(vec3(1.),vec3(1.7,.62,.35),smoothstep(.22,-.1,dot(normalize(uCam+r*t1),uSun))*(1.-k)*1.2*(1.-low*.6)); // 地表晨昏線偏暖
 float ph=.75*(1.+mu*mu),mie=.09*pow(max(1.45-1.2*mu,.05),-1.5)*4.;vec3 col=((S*ph+W*.85)*B+M*mie*B.ggg*.5)*uSunC*1.75*k;vec3 tr=exp(-B*od*.8);
 float fog=1.-exp(-od*22.);col+=vec3(1.6,.6,.2)*uCrit*fog*1.4;gl_FragColor=vec4(col,(1.-dot(tr,vec3(.333)))*.72*mix(.5,1.,k)*mix(1.,k,low)*(1.-uCrit));
#endif
}
