precision highp float;varying vec3 vD;uniform sampler2D t0,t1;uniform float uMix,uB;uniform vec3 uV;
#ifdef NEB
${NOISE}
#endif
void main(){vec3 n=normalize(vD);float c=dot(n,uV),k=(c-uB)/(1.-uB*c);n=uV*k+(n-uV*c)*(sqrt(max(1.-k*k,0.))/max(sqrt(max(1.-c*c,0.)),1e-4));vec2 u=vec2(atan(n.z,-n.x)/6.2831853,1.-acos(clamp(n.y,-1.,1.))/3.14159265);
 float dp=sqrt(1.-uB*uB)/(1.-uB*c);vec4 S=mix(texture2D(t0,u),texture2D(t1,u),uMix);
#ifdef NEB
if(S.a>.02){vec3 q=n*12.,w=vec3(vn(q),vn(q.zxy+17.),vn(q.yzx+41.))-.5;float g=fbm(q*2.3+w*1.3,4);u+=vec2(w.x+g-.5,(w.y+g-.5)*2.)*.0035*min(S.a*3.,1.);S=mix(texture2D(t0,u),texture2D(t1,u),uMix);S.rgb*=1.+(g-.5)*.8*S.a;}
#endif
 vec3 s=S.rgb;gl_FragColor=vec4(s*mix(vec3(1.),pow(dp,1.6)*mix(vec3(1.3,.66,.4),vec3(.66,.88,1.4),clamp(dp*.5,0.,1.)),min(uB*4.,1.)),1.);}