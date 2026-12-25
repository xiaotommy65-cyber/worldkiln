precision highp float;${UNI}varying vec4 vC;${AIR}
// 大氣的顏色只跟「離地平線多遠」和「轉到太陽的哪一邊」有關，而且變化很平緩。所以網格不是球，而是以星球中心為圓心的一圈圈同心環，
// 在頂點算好顏色，像素只要內插：一格只算一萬個點，不必算幾十萬個像素。
// position.x：地平線往外或往內幾成（越靠地平線環越密），y：繞一圈的角度，z：1 是看得到地面的裡圈、0 是外圈
void main(){float d=length(uCam),x=position.x*position.x,D=max(d,1.0001),th=asin(1./D);bool hit=position.z>.5;
 float A=hit?asin((1.-x)/D):mix(th,D>RT?asin(RT/D):3.14159265,x),ca=cos(A),sa=sin(A),rr=hit?1.-x:D*sa;
 vec3 n=uCam/-d,s=uSun-n*dot(uSun,n);s=dot(s,s)>1e-6?normalize(s):normalize(cross(n,vec3(.31,.2,.93)));vec3 r=n*ca+(s*cos(position.y)+cross(n,s)*sin(position.y))*sa;
 float b=-D*ca,g=hit?max(1.-rr*rr,0.):min(1.-rr*rr,0.),q=sqrt(max(RT*RT-rr*rr,0.)),t0=max(-b-q,0.),t1=-b+q;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(uCam+r*(D<1.35?1.:t0),1.);
#if REAL
// 極致畫質：空氣分子與靠近地面的塵埃分開算，濃度往上遞減的速度不同，邊緣才會由白、藍一路退到黑；逆光時塵埃把日出染成金色
 float G=g+.004;if(hit)t1=-b-sqrt(G);t1=max(t1,t0);
 vec3 B=airB(),S=vec3(0.),M=vec3(0.),W=vec3(0.),O=vec3(0.);float Bm=.016*uAir/H,mu=dot(r,uSun),od=0.;
 float tm=hit?t1:clamp(-b,t0,t1),w0=tm-t0,w1=t1-tm; // 取樣往最貼近地面的那一點集中
 float dn=1./${GFX.air}.;for(int i=0;i<${GFX.air};i++){float f0=float(i)*dn,f1=f0+dn,f=f0+.5*dn;vec3 F=vec3(f0,f,f1);if(hit)F=1.-(1.-F)*(1.-F);else{F=F*2.-1.;F=F*abs(F);}
  vec3 T=hit?t0+F*w0:tm+vec3(F.x<0.?F.x*w0:F.x*w1,F.y<0.?F.y*w0:F.y*w1,F.z<0.?F.z*w0:F.z*w1);float ds=T.z-T.x;vec3 p=uCam+r*T.y;float R=length(p),h=max(R,1.)-1.,rho=exp(-h/H),rm=rho*rho*sqrt(rho);
  vec3 e=(B*rho+Bm*rm)*ds;O+=e*.5;vec4 a=textureLod(tAir,airUV(R,dot(p,uSun)/R),0.);vec3 V=exp(-O*1.15)*ds,L=V*exp(-B*a.a*SX);S+=L*rho;M+=L*rm;W+=V*rho*a.rgb;O+=e*.5;od+=rho*ds;}
 float ph=.75*(1.+mu*mu),mie=.4224/pow(1.5776-1.52*mu,1.5);vec3 col=(S*ph*B+W*B*1.1+M*Bm*min(mie,14.)*.8)*uSunC*1.12*(hit?mix(.62,1.,smoothstep(.45,.1,sqrt(G))):1.);
 col+=vec3(1.6,.6,.2)*uCrit*(1.-exp(-od*22.))*1.4;vC=vec4(col,(1.-dot(exp(-O),vec3(.333)))*(1.-uCrit));
#else
// 沿視線取樣：單次散射加多重散射，日落變色、夜面變暗、遠處地表變淡都由消光自然產生
 float k=1.,low=smoothstep(1.5,1.15,d*d);if(hit){t1=min(t1,-b-sqrt(g));k=mix(1.,mix(.42,mix(.07,.84,smoothstep(.16,.90,t1)),low),smoothstep(0.,mix(.35,.12,low),g));}
 vec3 B=airB(),S=vec3(0.),M=vec3(0.),W=vec3(0.);float ds=max(t1-t0,0.)/${GFX.air}.,od=0.,mu=dot(r,uSun);
 for(int i=0;i<${GFX.air};i++){vec3 p=uCam+r*(t0+(float(i)+.5)*ds);float R=length(p),rho=exp(-(max(R,1.)-1.)/H);od+=rho*ds*.5;vec4 a=textureLod(tAir,airUV(R,dot(p,uSun)/R),0.);vec3 V=exp(-B*od)*rho*ds,T=V*exp(-B*a.a);S+=T;M+=T*rho;W+=V*a.rgb;od+=rho*ds*.5;}
 S*=mix(vec3(1.),vec3(1.7,.62,.35),smoothstep(.22,-.1,dot(normalize(uCam+r*t1),uSun))*(1.-k)*1.2*(1.-low*.6)); // 地表晨昏線偏暖
 float ph=.75*(1.+mu*mu),mie=.09*pow(max(1.45-1.2*mu,.05),-1.5)*4.;vec3 col=((S*ph+W*.85)*B+M*mie*B.ggg*.5)*uSunC*1.75*k;vec3 tr=exp(-B*od*.8);
 float fog=1.-exp(-od*22.);col+=vec3(1.6,.6,.2)*uCrit*fog*1.4;vC=vec4(col,(1.-dot(tr,vec3(.333)))*.72*mix(.5,1.,k)*mix(1.,k,low)*(1.-uCrit));
#endif
}
