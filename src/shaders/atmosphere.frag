precision highp float;${UNI}varying vec3 vP;${AIR}
// 沿視線取樣：單次散射加多重散射，日落變色、夜面變暗、遠處地表變淡都由消光自然產生
void main(){vec3 r=normalize(vP-uCam);float b=dot(uCam,r),c=dot(uCam,uCam),q=b*b-c+RT*RT;if(q<0.)discard;q=sqrt(q);float t0=max(-b-q,0.),t1=-b+q,g=b*b-c+1.;if(t1<=t0)discard;float hit=1.,low=smoothstep(1.5,1.15,c);if(g>0.&&b<0.){t1=min(t1,-b-sqrt(g));hit=mix(1.,mix(.42,mix(.07,.84,smoothstep(.16,.90,t1)),low),smoothstep(0.,mix(.35,.12,low),g));}
 vec3 B=airB(),S=vec3(0.),M=vec3(0.),W=vec3(0.);float ds=(t1-t0)/${GFX.air}.,od=0.,mu=dot(r,uSun);
 for(int i=0;i<${GFX.air};i++){vec3 p=uCam+r*(t0+(float(i)+.5)*ds);float R=length(p),rho=exp(-(max(R,1.)-1.)/H);od+=rho*ds*.5;vec4 a=texture2D(tAir,airUV(R,dot(p,uSun)/R));vec3 V=exp(-B*od)*rho*ds,T=V*exp(-B*a.a);S+=T;M+=T*rho;W+=V*a.rgb;od+=rho*ds*.5;}
 S*=mix(vec3(1.),vec3(1.7,.62,.35),smoothstep(.22,-.1,dot(normalize(uCam+r*t1),uSun))*step(g,1e3)*(1.-hit)*1.2*(1.-low*.6)); // 地表晨昏線偏暖
 float ph=.75*(1.+mu*mu),mie=.09*pow(max(1.45-1.2*mu,.05),-1.5)*4.;vec3 col=((S*ph+W*.85)*B+M*mie*B.ggg*.5)*uSunC*1.75*hit;vec3 tr=exp(-B*od*.8);
 float fog=1.-exp(-od*22.);col+=vec3(1.6,.6,.2)*uCrit*fog*1.4;gl_FragColor=vec4(col,(1.-dot(tr,vec3(.333)))*.72*mix(.5,1.,hit)*mix(1.,hit,low)*(1.-uCrit));}
