// 地面網格：以腳下為中心一圈一圈往外變粗，只有一次繪圖。position 是 (第幾格, 第幾格, 第幾圈)
uniform float uS0,uNN;varying vec3 vP;varying float vB,vF;
void main(){float l=position.z,s=uS0*exp2(l),s2=s*2.;vec2 k=position.xy,o=floor(uAt/s2)*s2;
 if(l>0.){vec2 oi=floor(uAt/s)*s;k+=(oi-o)/s*step(abs(k),vec2(uNN*.25));} // 裡面那圈對齊的位置會差一格，跟著挪
 vec2 a=abs(o+k*s-uAt)/(s*uNN*.5);float m=clamp((max(a.x,a.y)-.72)/.2,0.,1.);k-=fract(k*.5)*2.*m; // 靠外緣慢慢併成下一圈的格子，才沒有裂縫
 vec2 p=o+k*s,g;float w=within(p),h=0.,lo=max(log2(s/1.5)+m,0.);vF=w;
 if(w>0.){vec3 v=fine(p);h=v.x+(lo<5.?v.y*bump(p,lo):v.y*27.);}
 if(w<1.)h=mix(field(p,g).x,h,w);
 vB=h;vec2 d=p-cameraPosition.xz;float y=h;
#ifdef SEA
 y=max(h,0.);
#endif
 y-=dot(d,d)/5e5;vP=vec3(p.x,y,p.y);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}
