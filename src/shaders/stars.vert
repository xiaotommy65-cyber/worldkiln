attribute vec4 aA,aC;varying vec2 q;varying vec3 vC;uniform vec4 uAn[8];uniform mat3 uG;uniform vec3 uMv;uniform vec2 uRes;uniform float uPx;${AB}
void main(){vec4 an=uAn[int(aC.w+.5)];vec3 r=aA.xyz+an.xyz;float D=dot(r,r),br=aA.w/max(D,1e-9)*an.w;if(br<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec3 d0=ab(uG*normalize(r)),d1=ab(uG*normalize(r+uMv));float dop=sqrt(1.-uB*uB)/(1.-uB*dot(d0,uV)),sz=(1.15+min(sqrt(br)*.95,4.5))*uPx;
 ${STREAK}vC=aC.rgb*min(br,7.)*(.35+.65*sz/(sz+L*.12))*pow(dop,1.5)*mix(vec3(1.),mix(vec3(1.3,.66,.42),vec3(.66,.9,1.4),clamp(dop*.5,0.,1.)),min(uB*3.,1.));}