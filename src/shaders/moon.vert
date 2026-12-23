attribute vec3 aS;attribute vec2 aK;uniform sampler2D tM;uniform vec3 uSh,uB0,uB1,uB2,uSunW,uV;uniform float uOpen,uRel,uT,uLag,uR;uniform mat3 uRot;
varying vec2 vUv;varying vec3 vO,vS,vV,vU,vP;varying float vI;
vec3 tw(vec3 v,vec3 k,float a){float c=cos(a);return v*c+cross(k,v)*sin(a)+k*dot(k,v)*(1.-c);}
// 每一塊碎片自己轉、自己沿著同一條路徑落後一點；光的方向先轉進碎片的座標，片段著色器就不必管它轉到哪裡
void main(){vUv=uv;vO=position;vI=aK.x;float r=mix(1.+(textureLod(tM,uv,1.).a-.5)*uRel,.42,aK.x),a=uOpen*(aK.y-.5)*5.;
 vec3 ax=normalize(aS.yzx+vec3(.3,.1,.2)),pv=aS*.7,q=position*uSh*r;q=tw(q-pv,ax,a)+pv+aS*uOpen*(.3+.8*aK.y);
 float s=max(uT-uLag*aK.y,0.),i=1.-s;vP=uB0*i*i+uB1*2.*i*s+uB2*s*s+uRot*q*uR;
 vS=tw(uSunW*uRot,ax,-a);vV=tw((cameraPosition-vP)*uRot,ax,-a);vU=tw(uV*uRot,ax,-a);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}
