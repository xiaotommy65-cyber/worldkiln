precision highp float;${UNI}uniform float uT,uCore;varying vec3 vO,vP;varying float vL,vR;${NOISE}${RAMP}
void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP))),V=normalize(uCam-vP);if(dot(n,V)<0.)n=-n;float r=length(vO);vec3 p=vO/r;float nz=fbm(vO*7.,5),in1=smoothstep(.0,.035,vL),cool=exp(-uT*.42),c0=exp(-dot(vP,vP)*.5);
 vec2 uv=vec2(fract(atan(p.z,-p.x)/6.2831853+1.),1.-acos(clamp(p.y,-1.,1.))/3.14159265);
 vec4 a=textureLod(tA,uv,0.),b=textureLod(tB,uv,0.);vec3 d=textureLod(tD,fy(uv),0.).rgb;vec3 al=mix(a.rgb*a.rgb,vec3(.03,.026,.025)*(.5+nz),max(smoothstep(.04,.5,d.r),.45));
 vec3 rock=vec3(.055,.042,.038)*(.4+1.2*nz);al=mix(al,rock,max(in1,uCore));
 vec3 c=al*(vec3(1.5,1.4,1.3)*uSunC*max(dot(n,uSun),0.)*1.8+vec3(.01,.013,.02));
 c+=(al+.03)*vec3(3.4,1.3,.4)*max(dot(n,-normalize(vP)),0.)*c0*(.3+cool);
 float T=in1*mix(.34,.74,cool)*(.7+.5*vL)-abs(nz-.5)*mix(2.6,1.7,cool);T=max(T,(1.-smoothstep(0.,.05+.14*cool,b.a))*(.3+.45*cool)*(1.-in1));
 T=mix(T,.6+.36*cool-abs(nz-.5)*2.6,uCore);c+=hot(T)*(.8+cool*.3);gl_FragColor=vec4(c,1.);}