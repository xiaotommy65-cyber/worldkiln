precision highp float;varying vec4 vR;varying vec2 q;uniform float uT;${NOISE}${PLASMA}
// vR：種類、強度、熱度（0 深湛藍、1 冰藍白、2 純白）、這一條自己的號碼。q.x 沿著帶子 0–1，q.y 橫向 -1–1
// 每一條都是一柱會發光的氣體：正中央一道明亮的細芯，往外是羽化的冰藍，最外面深藍融進黑裡。細芯要夠亮夠窄，整體才不會糊成一團
void main(){float k=vR.x,h=vR.w,s=q.x,y=q.y,e=max(1.-y*y,0.),t=vR.z,a,px=max(fwidth(y),1e-4),r=abs(y);vec3 c;
 float w=max(.10,px*.8),core=exp(-y*y/(w*w)),mid=exp(-y*y*7.)*e,far=e*e*e;
 if(k<.5){ // 蓄力光流：絲綢一樣的一整片離子氣體，慢慢往槍尖流
  float f=vn(vec3(y*1.3+h*9.,s*2.6-uT*1.5,h*3.)),g=vn(vec3(y*3.2+f*2.2,s*5.-uT*2.6,h*5.+1.)),b=smoothstep(.22,.85,f*.55+g*.45);
  a=smoothstep(0.,.3,s)*smoothstep(1.,.9,s);c=plasma(t*.35)*far*(.10+.55*b)+plasma(.6+t*.35)*mid*b*b*.75+plasma(1.2+.4*t)*core*(.10+.65*b*smoothstep(.1,.8,s));}
 else if(k<1.5){ // 光柱：筆直、內核死白、外緣羽化成湛藍，最後融進星空
  float n=vn(vec3(y*1.6,s*2.2-uT*7.,h)),z=y*(1.+.10*(n-.5));a=smoothstep(1.,.12,s)*smoothstep(0.,.012,s);
  c=plasma(2.)*smoothstep(.30,.15,abs(z))*1.25+plasma(1.)*exp(-z*z*11.)*e*(.75+.3*n)+plasma(.1)*far*(.38+.2*n);}
 else if(k<2.5){ // 音爆環：戰機破音障那一圈極淡的冷白水氣
  float b=vn(vec3(sin(s*6.2832)*1.6+h*7.,cos(s*6.2832)*1.6,h*3.+uT*.5));a=.45+.75*b;c=mix(plasma(1.),vec3(1.5,1.65,1.9),.6)*(exp(-y*y*16.)*.13+far*.035)*e;}
 else if(k<3.5){ // 裂紋：地底透上來的冷白強光，縫很細，光暈貼著地面散開
  a=smoothstep(1.,.45,s);c=plasma(2.)*exp(-y*y/max(.0035*(1.2-s),px*px*.4))*(.35+.7*t)+plasma(.9)*exp(-y*y*26.)*e*.34*t+plasma(.1)*far*.5;}
 else if(k<4.5){ // 鏡頭耀斑：一條水平的細光，中間白、兩端拖出湛藍
  float x=abs(s*2.-1.),v=pow(1.-x,3.);a=1.;c=plasma(2.)*exp(-y*y/max(.012,px*px))*v*1.1+plasma(1.)*exp(-y*y*22.)*e*v*.5+plasma(.15)*exp(-y*y*9.)*e*pow(1.-x,1.4)*.5;}
 else if(k<5.5){ // 包住槍身的能量場：半透明的液態冰藍，光沿著槍身緩緩滑過去
  float f=vn(vec3(y*1.1+h*4.,s*3.2-uT*1.9,h*5.)),b=smoothstep(.3,.8,f);a=smoothstep(0.,.3,s)*smoothstep(1.,.75,s);c=plasma(.15+.2*t)*far*(.18+.5*b)+plasma(.8+.3*t)*mid*b*b*.55;}
 else{ // 飛行尾跡：一道拉長的亮芯，後面冷卻成深藍
  float b=vn(vec3(y*1.4+h*5.,s*3.+uT*3.,h));a=s*sqrt(s);c=plasma(s*2.)*core*1.2+plasma(s*.9)*mid*(.35+.4*b)+plasma(0.)*far*.35;}
 gl_FragColor=vec4(c*a*vR.y,1.);}