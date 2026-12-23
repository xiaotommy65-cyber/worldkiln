precision highp float;${UNI}varying vec2 vUv;${AIR}
// 大氣查表（Hillaire 2020 的簡化版）：每顆星球換大氣時烤一次 64×32。
// 光程用 Chapman 近似；多重散射假設第二次以後的光往四面八方均勻散開，用等比級數一次加總
float chap(float x,float c){float k=sqrt(1.5708*x);if(c>=0.)return k/((k-1.)*c+1.);float s=sqrt(max(1.-c*c,0.)),y=max(x*s,1.);return 2.*sqrt(1.5708*y)*exp(min(x-y,40.))-k/((k-1.)*-c+1.);}
float sun(float R,float c){return min(exp(-(max(R,1.)-1.)/H)*H*chap(R/H,c),9.);}
void main(){vec2 u=(vUv-vec2(.5/64.,.5/32.))/vec2(63./64.,31./32.);float x=u.x*2.-1.,c=sign(x)*x*x,R=1.+(RT-1.)*u.y*u.y;vec3 B=airB(),p=vec3(0.,R,0.),S=vec3(sqrt(max(1.-c*c,0.)),c,0.),L=vec3(0.),F=vec3(0.);
 for(int i=0;i<32;i++){float f=(float(i)+.5)/32.,y=1.-2.*f,a=float(i)*2.39996,s=sqrt(1.-y*y);vec3 d=vec3(s*cos(a),y,s*sin(a));float b=dot(p,d),g=b*b-R*R+1.;bool hit=g>0.&&b<0.;float t1=hit?-b-sqrt(g):-b+sqrt(max(b*b-R*R+RT*RT,0.)),ds=t1/10.,od=0.;
  for(int j=0;j<10;j++){vec3 q=p+d*ds*(float(j)+.5);float r=length(q),rho=exp(-(max(r,1.)-1.)/H);od+=rho*ds*.5;vec3 T=exp(-B*od)*rho*ds*B;F+=T;L+=T*exp(-B*sun(r,dot(q,S)/r));od+=rho*ds*.5;}
  if(hit){vec3 q=normalize(p+d*t1);L+=.9*max(dot(q,S),0.)*exp(-B*(od+sun(1.,dot(q,S))));}}
 L/=32.;F/=32.;gl_FragColor=vec4(L/(1.-min(F,.92)),sun(R,c));}
