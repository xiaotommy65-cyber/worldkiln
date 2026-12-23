precision highp float;${UNI}varying vec3 vP;
// 單次散射：沿視線取樣，光程用 Chapman 近似，日落變色與夜面變暗都由消光自然產生。厚度刻意誇大成約 10 倍。
const float RT=1.1,H=.017;
float chap(float x,float c){float k=sqrt(1.5708*x);if(c>=0.)return k/((k-1.)*c+1.);float s=sqrt(max(1.-c*c,0.)),y=x*s;return 2.*sqrt(1.5708*y)*exp(min(x-y,40.))-k/((k-1.)*-c+1.);}
void main(){vec3 r=normalize(vP-uCam);float b=dot(uCam,r),c=dot(uCam,uCam),q=b*b-c+RT*RT;if(q<0.)discard;q=sqrt(q);float t0=max(-b-q,0.),t1=-b+q,g=b*b-c+1.;float hit=1.;if(g>0.&&b<0.)hit=mix(1.,.42,smoothstep(0.,.35,g));if(g>0.&&b<0.)t1=min(t1,-b-sqrt(g));
 vec3 tint=mix(uAtm,vec3(.55,.38,.26),uFrac*.55),B=tint*tint*uAir*(.085+.12*uFrac)/H,S=vec3(0.),M=vec3(0.);float ds=(t1-t0)/${GFX.air}.,od=0.,mu=dot(r,uSun);
 for(int i=0;i<${GFX.air};i++){vec3 p=uCam+r*(t0+(float(i)+.5)*ds);float R=length(p),rho=exp(-(max(R,1.)-1.)/H);od+=rho*ds*.5;float cs=dot(p,uSun)/R,o=rho*H*chap(R/H,cs);vec3 T=exp(-B*(od+min(o,9.)));S+=T*rho*ds;M+=T*rho*rho*ds;od+=rho*ds*.5;}
 S*=mix(vec3(1.),vec3(1.7,.62,.35),smoothstep(.22,-.1,dot(normalize(uCam+r*t1),uSun))*step(g,1e3)*(1.-hit)*1.2); // 地表晨昏線偏暖
 float ph=.75*(1.+mu*mu),mie=.09*pow(1.45-1.2*mu,-1.5)*4.;vec3 col=(S*B*ph+M*mie*B.ggg*.5)*uSunC*1.75*hit;vec3 tr=exp(-B*od*.8);
 float fog=1.-exp(-od*22.);col+=vec3(1.6,.6,.2)*uCrit*fog*1.4;gl_FragColor=vec4(col,(1.-dot(tr,vec3(.333)))*.72*mix(.5,1.,hit)*(1.-uCrit));}