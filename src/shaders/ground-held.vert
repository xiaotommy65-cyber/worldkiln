// 被機甲連根拔起的那棟樓：切成一塊塊，各有自己的位置與朝向（sim/uproot.ts）。立面照原本的座標畫，所以每一塊都帶著自己那幾扇窗
attribute vec3 aA,aB,aP;attribute vec4 aS,aQ;attribute vec2 aF;uniform vec4 uId;varying vec3 vP,vN,vL;varying vec2 vU;flat varying vec4 vK;flat varying vec4 vS;flat varying vec4 vQ;
vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
float bit(float f,float i){return mod(floor(f/exp2(i)+.001),2.);}
void main(){vec3 k=step(vec3(0.),position),l=mix(aA,aB,k),c=(aA+aB)*.5,a=abs(normal);
 // 斷面的角亂歪一點：相鄰兩塊用同一個亂數，合在一起沒有縫，散開就是不規則的碎塊
 vec3 in3=vec3(bit(aF.y,k.x),bit(aF.y,2.+k.y),bit(aF.y,4.+k.z));ivec3 q=ivec3(floor(l*8.+.5));vec2 h=hs(q.xz,q.y+7),g=hs(q.zx,q.y+91);if(aF.x<1.5&&l.y>0.)l+=(vec3(h,g.x)-.5)*3.6*in3;
 float s=dot(a,vec3(k.x,2.+k.y,4.+k.z));
 vL=vec3(l.x-aS.z,l.y,l.z-aS.w);vS=vec4(aS.x,1.,aS.y,aF.x);vN=normal;vK=vec4(uId.xyz,bit(aF.y,s));vU=vec2(uId.w,0.);vQ=aQ;vP=aP+rot(aQ,l-c);
#ifdef DEPTH
 gl_Position=vec4((uShM*vec4(vP,1.)).xyz*2.-1.,1.);
#else
 vec2 d=vP.xz-cameraPosition.xz;gl_Position=projectionMatrix*viewMatrix*vec4(vP-vec3(0.,dot(d,d)/5e5,0.),1.);
#endif
}
