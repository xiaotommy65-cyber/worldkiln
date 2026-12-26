// 地上的東西：房子與高塔（TOWN）、樹（TREE 1 針葉、2 闊葉與灌木）、岩石。每一塊地長什麼由編號決定，走到哪都一樣，不必存
attribute float aK;attribute vec2 aI;uniform float uFar;uniform vec4 uLt;uniform sampler2D tK;uniform vec3 uMe;uniform vec4 uKind;varying vec3 vP,vN,vL;varying vec2 vU;flat varying vec4 vK;flat varying vec4 vS;
#ifdef DEPTH
uniform mat4 uShM;
#endif
// 擋在鏡頭和機甲中間的交給 NEAR 那一份去畫成網點，其他的才不必背著 discard（顯示卡會因此不能提早剔除）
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
 vec2 at=(c0+.5)*L;gl_Position=vec4(2.,2.,2.,1.);vP=vN=vL=vec3(0.);vK=vS=vec4(0.);vU=vec2(0.);
#ifdef TOWN
 vec4 h=cellAt(ivec2(floor(at/CELL)));float ct=h.z;if(r.x>=smoothstep(.10,.75,ct)*uKind.x||h.x<1.5)return;
 float far=uFar,ds=max(abs(at.x-uAt.x),abs(at.y-uAt.y)),gr=smoothstep(far,far*.88,ds);
 float H=(uKind.y+uKind.z*r.y*r.y*(.35+ct))*gr,W=uKind.w*(.68+.32*r2.x),D=uKind.w*(.68+.32*r2.y);vec4 K=texelFetch(tK,id&(int(uLt.w)-1),0);if(skip(vec3(at.x,h.x+H*.5,at.y),(K.x>0.?H*1.5:H*.5)+W,W*.8))return;
 // 上半截往內縮；屋頂上擺機房、冷卻塔，高塔多一根天線
 float tier=step(.42,r3.x)*step(24.,H),sp=mix(1.,.42+.38*r3.y,tier);vec2 sh=hs(id,int(uLt.z)+33),in2=mix(vec2(.62),vec2(.82),sh);vec3 p=position,q,s=vec3(W,H*sp,D),o=vec3(0.);float y0=0.,top=H;
 if(aK>.5&&aK<1.5){if(tier<.5)return;s=vec3(W*in2.x,H*(1.-sp),D*in2.y);y0=H*sp;o.xz=(sh-.5)*.12*uKind.w;}
 if(aK>1.5){if(H<14.)return;vec2 e=hs(id*4+ivec2(aK*3.),41),b=(tier>.5?vec2(W,D)*in2:vec2(W,D));bool mast=aK>3.5;if(mast&&L<100.&&e.x>.4)return;s=mast?vec3(.5,L>100.?26.:7.,.5):vec3(3.+5.*e.x,1.8+2.6*e.y,3.+4.*e.y);y0=H;o.xz=(tier>.5?(sh-.5)*.12*uKind.w:vec2(0.))+(hs(id*4+ivec2(aK*3.),45)-.5)*(b-s.xz-2.);}
 q=p*s+o+vec3(0.,y0,0.);vL=vec3(p.x*s.x,q.y,p.z*s.z);vS=vec4(s,aK);float yy=q.y/max(H,1.);
 vN=normal;float br=0.;if(K.x>0.){float t=max(uT-K.x,0.),e=clamp(t/(1.1+H*.011),0.,1.);br=e;float a=K.y*6.2831853,sq=e*e;vec2 dir=vec2(sin(a),cos(a));
  q.y*=mix(1.,.10,sq);q.xz+=dir*yy*H*.42*sin(e*2.4)*(1.-.4*sq);q.xz*=1.+.35*sq*(r3.y+.2)*step(.01,yy);q.xz+=(hs(ivec2(p.xz*8.)+id,5)-.5)*W*.35*sq*step(.5,yy);q.xz+=sin(uT*61.+r.x*9.)*.35*e*(1.-e);vN=normalize(vN+vec3(0.,sq,0.));}
 vK=vec4(r3,ct,br);vU=vec2(H,L>100.?1.:0.);
 vP=vec3(at.x,h.x-4.,at.y)+q+vec3(0.,min(yy*8.,1.)*4.,0.);
#else
 at+=(r-.5)*L*.85;float ds=length(at-uAt),far=uFar;if(ds>far)return;ivec2 cc=ivec2(floor(at/CELL));vec4 h=cellAt(cc);if(h.z>.10||h.x<1.||skip(vec3(at.x,h.x+uKind.y*.5,at.y),uKind.y+14.,uKind.y*.5))return;float s0=length(vec2(cellAt(cc+ivec2(1,0)).x-h.x,cellAt(cc+ivec2(0,1)).x-h.x))/CELL;
 vec2 w=hs(ivec2(floor(at/170.)),77);float wood=smoothstep(.25,.7,textureLod(tN,at/1300.,2.).a*1.3-.28+(w.x-.5)*.2),big=r2.y*r2.y;
#ifdef TREE
 // 低處是闊葉與灌木，往高處換成針葉；林子邊緣的樹矮
 float ok=wood*smoothstep(.75,.45,s0)*smoothstep(3.,9.,h.x)*smoothstep(uKind.z,uKind.z*.6,h.x)*uKind.x,alt=smoothstep(40.,230.,h.x+(w.y-.5)*160.);
#if TREE==1
 ok*=alt;
#else
 ok=max(ok*(1.-.85*alt),.10*uKind.x*smoothstep(3.,9.,h.x)*smoothstep(1.,.5,s0)*smoothstep(uKind.z*1.5,uKind.z,h.x));big*=.25+.75*wood;big-=.35*(1.-wood);
#endif
#else
 float ok=.35*uKind.x*(.3+s0);
#endif
 if(r2.x>ok)return;vec3 f=fine(at);float y=f.x+f.y*bump(at,0.),S=max(uKind.y*(.55+.9*big),1.6)*smoothstep(far,far*.8,ds),a=r3.x*6.2831853,ca=cos(a),sa=sin(a);
 vec3 p=position;
#ifndef TREE
 p*=.55+.9*vec3(r3.y,r2.y,fract(r3.y*7.3)); // 每塊石頭長寬高不同
#endif
 p*=S;p.xz=mat2(ca,sa,-sa,ca)*p.xz;vN=normal;vN.xz=mat2(ca,sa,-sa,ca)*vN.xz;
 vec2 e=at-uMe.xz;float t=length(e),pu=smoothstep(15.,5.,t)*step(abs(uMe.y-y),14.);
#ifdef TREE
 p.xz+=e/max(t,.1)*pu*p.y*1.1;p.y*=1.-.8*pu;p.xz+=sin(uT*1.4+at*.05)*p.y*p.y*.0016; // 機甲擠過去會倒向旁邊
 vU=uv;
#ifdef DEPTH
 if(aK<.5)p.xz=mix(p.xz,p.xz*.82,step(.1,position.y));
#endif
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
