// 近處的凹凸，可以無縫重複：r 高度 0–1、gb 坡度（每走一整張升高多少）、a 斑駁。CPU 讀回同一份，腳才踩得準
varying vec2 vUv;
float no(vec2 p,int n,int s){ivec2 i=ivec2(floor(p));vec2 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
#define AT(a,b) hs(ivec2((i.x+a)&(n-1),(i.y+b)&(n-1)),s).x
 return mix(mix(AT(0,0),AT(1,0),u.x),mix(AT(0,1),AT(1,1),u.x),u.y);}
float hill(vec2 p){float s=0.,a=.5,w=1.;int n=4;vec2 q=vec2(no(p*4.,4,71),no(p*4.,4,83))-.5;p+=q*.09;
 for(int i=0;i<6;i++){float v=1.-abs(2.*no(p*float(n),n,i*17)-1.);v*=v;s+=a*v*w;w=clamp(v*1.5+.2,0.,1.);a*=.46;n*=2;}return s;}
void main(){const float e=1./512.;float h=hill(vUv);float a=0.,k=.5;int n=8;for(int i=0;i<6;i++){a+=k*no(vUv*float(n),n,i*31+500);k*=.55;n*=2;}
 gl_FragColor=vec4(h,(hill(vUv+vec2(e,0.))-hill(vUv-vec2(e,0.)))/(2.*e),(hill(vUv+vec2(0.,e))-hill(vUv-vec2(0.,e)))/(2.*e),a);}
