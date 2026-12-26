// 地上的東西：房子與高塔（TOWN）、樹與岩石。每一塊地長什麼由編號決定，走到哪都一樣，不必存
attribute float aK;attribute vec2 aI;uniform float uFar;uniform vec4 uLt;uniform sampler2D tK;uniform vec3 uMe;uniform vec4 uKind;varying vec3 vP,vN,vL;varying vec4 vK;varying vec2 vC;
#ifdef DEPTH
uniform mat4 uShM;
#endif
// 不在畫面裡的整棵跳過；擋在鏡頭和機甲中間的交給 NEAR 那一份去畫成網點，其他的才不必背著 discard（顯示卡會因此不能提早剔除）
bool skip(vec3 c,float R,float r){
#ifdef DEPTH
 return false;
#else
 vec4 q=projectionMatrix*viewMatrix*vec4(c,1.);if(q.w<-R||abs(q.x)-q.w>R*length(vec2(projectionMatrix[0][0],1.)))return true;
 vec2 a=cameraPosition.xz,m=uMe.xz-a,v=c.xz-a;bool near=length(v-m*clamp(dot(v,m)/max(dot(m,m),1.),0.,1.))<18.+r;
#ifdef NEAR
 return !near;
#else
 return near;
#endif
#endif
}
void main(){float L=uLt.x;vec2 k=aI,c0=floor(uAt/L)+k;ivec2 id=ivec2(c0);vec2 r=hs(id,int(uLt.z)),r2=hs(id,int(uLt.z)+9),r3=hs(id,int(uLt.z)+21);
 vec2 at=(c0+.5)*L;gl_Position=vec4(2.,2.,2.,1.);vP=vN=vL=vec3(0.);vK=vec4(0.);vC=vec2(0.);
#ifdef TOWN
 vec4 h=cellAt(ivec2(floor(at/CELL)));float ct=h.z;if(r.x>=smoothstep(.10,.75,ct)*uKind.x||h.x<1.5)return;
 float far=uFar,ds=max(abs(at.x-uAt.x),abs(at.y-uAt.y)),gr=smoothstep(far,far*.88,ds);
 float H=(uKind.y+uKind.z*r.y*r.y*(.35+ct))*gr,W=uKind.w*(.68+.32*r2.x),D=uKind.w*(.68+.32*r2.y);vec4 K=texelFetch(tK,id&(int(uLt.w)-1),0);if(skip(vec3(at.x,h.x+H*.5,at.y),(K.x>0.?H*1.5:H*.5)+W,W*.8))return;
 vec3 p=position,q=vec3(p.x*W,p.y*H,p.z*D);float tier=step(.55,r3.x)*step(24.,H);if(tier>0.&&p.y>.5)q.xz*=mix(1.,.62,step(.5,r3.y)*step(.75,p.y));
 vN=normal;float br=0.;if(K.x>0.){float t=max(uT-K.x,0.),e=clamp(t/(1.1+H*.011),0.,1.);br=e;float a=K.y*6.2831853,sq=e*e;vec2 dir=vec2(sin(a),cos(a));
  q.y*=mix(1.,.10,sq);q.xz+=dir*p.y*H*.42*sin(e*2.4)*(1.-.4*sq);q.xz*=1.+.35*sq*(r3.y+.2)*step(.01,p.y);q.xz+=(hs(ivec2(p.xz*8.)+id,5)-.5)*W*.35*sq*step(.5,p.y);q.xz+=sin(uT*61.+r.x*9.)*.35*e*(1.-e);vN=normalize(vN+vec3(0.,sq,0.));}
 vL=vec3(position.x*W,p.y*H,position.z*D);vK=vec4(r3,ct,br);vC=vec2(H,L>100.?1.:0.);
 vP=vec3(at.x,h.x-4.,at.y)+q+vec3(0.,p.y*4.,0.);
#else
 at+=(r-.5)*L*.85;float ds=length(at-uAt),far=uFar;if(ds>far)return;ivec2 cc=ivec2(floor(at/CELL));vec4 h=cellAt(cc);if(h.z>.10||h.x<1.||skip(vec3(at.x,h.x+uKind.y*.5,at.y),uKind.y+14.,uKind.y*.5))return;float s0=length(vec2(cellAt(cc+ivec2(1,0)).x-h.x,cellAt(cc+ivec2(0,1)).x-h.x))/CELL;
 vec2 w=hs(ivec2(floor(at/170.)),77);float wood=smoothstep(.25,.7,textureLod(tN,at/1300.,2.).a*1.3-.28+(w.x-.5)*.2);
#ifdef TREE
 float ok=wood*smoothstep(.75,.45,s0)*smoothstep(3.,9.,h.x)*smoothstep(uKind.z,uKind.z*.6,h.x)*uKind.x;float isT=step(aK,.5);
#else
 float ok=.35*uKind.x*(.3+s0);
#endif
 if(r2.x>ok)return;vec3 f=fine(at);float y=f.x+f.y*bump(at,0.),S=uKind.y*(.55+.9*r2.y*r2.y)*smoothstep(far,far*.8,ds),a=r3.x*6.2831853,ca=cos(a),sa=sin(a);
 vec3 p=position;
#ifndef TREE
 p*=.6+.8*hs(ivec2(floor(position*7.+3.).xz)+id,int(position.y*5.)+40).x; // 每塊石頭形狀不同
#endif
 p*=S;p.xz=mat2(ca,sa,-sa,ca)*p.xz;vN=normal;vN.xz=mat2(ca,sa,-sa,ca)*vN.xz;
 vec2 e=at-uMe.xz;float t=length(e),pu=smoothstep(15.,5.,t)*step(abs(uMe.y-y),14.);
#ifdef TREE
 p.xz+=e/max(t,.1)*pu*p.y*1.1;p.y*=1.-.8*pu;p.xz+=sin(uT*1.4+at*.05)*p.y*p.y*.0016; // 機甲擠過去會倒向旁邊
#endif
 vL=position;vK=vec4(r3,r2.y,aK);vP=vec3(at.x,y-.25*S*.2,at.y)+p;
#endif
 vec2 dd=vP.xz-cameraPosition.xz;
#ifdef DEPTH
 gl_Position=vec4((uShM*vec4(vP,1.)).xyz*2.-1.,1.);
#else
 vP.y-=dot(dd,dd)/5e5;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
#endif
}
