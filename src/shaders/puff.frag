precision highp float;varying vec2 vUv;
// 可無縫拼接的雲團，開機時烤一次：很多大大小小的圓球擠在一起，像花椰菜。R 高度，G 只有細的那幾層
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float ball(vec2 u,float n,float s){vec2 x=u*n,i=floor(x),f=x-i;float a=0.;for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec2 g=vec2(z,y),h=h2(mod(i+g,n)+s),d=g+.15+h*.7-f;float r=.62+.4*fract(h.x*7.+h.y*3.);a=max(a,1.-dot(d,d)/(r*r));}return sqrt(max(a,0.));}
void main(){vec2 u=vUv;u+=(vec2(ball(u,5.,3.),ball(u,5.,8.))-.5)*.03;float a=ball(u,5.,11.),b=ball(u,12.,23.),c=ball(u,27.,41.),d=ball(u,58.,67.);
 gl_FragColor=vec4(a*.46+b*.29+c*.16+d*.09,b*.2+c*.45+d*.35,0.,1.);}
