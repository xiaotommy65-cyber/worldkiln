attribute vec3 aC;attribute vec4 aR;attribute vec3 aL;uniform float uT,uCore;varying vec3 vO,vP;varying float vL,vR;
mat3 rot(vec3 a,float t){float s=sin(t),c=cos(t),k=1.-c;return mat3(a.x*a.x*k+c,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s,a.x*a.y*k-a.z*s,a.y*a.y*k+c,a.y*a.z*k+a.x*s,a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,a.z*a.z*k+c);}
void main(){float T=max(0.,uT-aL.z*.42);vO=position;vL=aL.x;vR=aR.x;float k=1.-exp(-T*(.5+aR.x*.8)),far=k*mix(.22+aR.y*1.25+pow(aR.z,5.)*1.7,.12+aR.y*.75,uCore)+T*.016*(.5+aR.x);far*=aL.y*2.;
 vec3 d=normalize(aC+(aR.xyz-.5)*.6*mix(1.,.5,uCore)),c=aC*.82;float a=(1.-exp(-T*.55))*(aR.w-.5)*3.4+T*.12*(aR.x-.5);
 vec3 q=rot(normalize(aR.zxy-.5),a)*(position-c)*(1.-.1*k)+c+d*far;vP=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}