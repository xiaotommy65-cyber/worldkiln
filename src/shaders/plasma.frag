precision highp float;varying vec4 vR;varying vec2 q;uniform float uT;${NOISE}${PLASMA}
// vR：種類、強度、熱度（0 電青、1 電紫、2 白熾）、這一條自己的號碼。q.x 沿著帶子 0–1，q.y 橫向 -1–1
void main(){float k=vR.x,h=vR.w,s=q.x,y=q.y,e=max(1.-y*y,0.),t=vR.z,a;vec3 c;
 if(k<.5){ // 蓄力光流：像筆刷刷過去，一節一節的光往槍尖跑
  float f=fract(s*1.5-uT*1.9-h*.618),p=pow(f,3.)*smoothstep(1.,.9,f),b=vn(vec3(y*3.6+h*9.,s*5.-uT*3.,h*3.));
  a=smoothstep(0.,.22,s)*smoothstep(1.,.94,s)*e;float o=pow(e,7.);c=plasma(t+.35*(1.-e)*step(.5,t))*(e*(.10+.55*b*b)+p*e*1.1)+plasma(2.)*o*(.12+.75*p);}
 else if(k<1.5){ // 光柱：中間白熾，外圍青紫交錯往上捲
  float r=abs(y),n=vn(vec3(y*2.6,s*7.-uT*9.,h))*.6+vn(vec3(y*6.5,s*19.-uT*17.,h+4.))*.4,w=smoothstep(.34,.04,r+(n-.5)*.34),g=smoothstep(.30,.75,r+(n-.5)*.5);
  a=smoothstep(1.,.35,s)*smoothstep(0.,.015,s);c=plasma(2.)*w*.62+mix(plasma(.95),plasma(0.),g)*e*(.10+1.1*n*n)*.8+plasma(0.)*pow(max(1.-abs(r-.72)*7.,0.),2.)*n*1.2;}
 else if(k<2.5){ // 震波環：細線，像墨線一樣有斷有連
  float b=vn(vec3(sin(s*6.2832)*2.4+h*7.,cos(s*6.2832)*2.4,h*3.+uT*.7)),o=pow(e,5.);a=smoothstep(.16,.58,b);c=plasma(t)*e*e*.55+plasma(2.)*o*.55;}
 else if(k<3.5){ // 地上的裂紋：中間白熾、往外紫、最外面青，光一波一波往外推
  float p=.62+.38*sin(s*9.-uT*13.+h*2.),o=pow(e,6.);a=smoothstep(1.,.75,s)*p;c=plasma(2.)*o*1.15*t+plasma(1.)*e*e*e*1.05+plasma(0.)*e*.30;}
 else if(k<4.5){float x=abs(s*2.-1.);a=pow(1.-x,1.6);c=plasma(2.)*pow(e,9.)*1.8+plasma(t)*e*e*a;} // 十字閃光
 else if(k<5.5){ // 槍身外焰：細細的電光
  float b=vn(vec3(s*8.-uT*11.,h*5.,uT*3.));a=smoothstep(0.,.18,s)*smoothstep(1.,.86,s)*(.25+1.1*b);c=plasma(t)*e*e*.9+plasma(2.)*pow(e,8.)*.75;}
 else{ // 飛行尾跡：頭白、中間紫、尾巴深藍
  float b=vn(vec3(y*3.+h*5.,s*7.+uT*4.,h));a=pow(s,1.5)*e;c=mix(vec3(.05,.10,.75),plasma(s*2.),smoothstep(0.,.55,s))*(.45+.8*b*b+pow(e,6.)*s);}
 gl_FragColor=vec4(c*a*vR.y,1.);}