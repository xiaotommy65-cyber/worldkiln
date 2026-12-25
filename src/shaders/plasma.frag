precision highp float;varying vec4 vR;varying vec2 q;uniform float uT;${NOISE}${PLASMA}
// 一條細線：d 離線中心多遠、w 半寬、px 一個像素有多寬。邊緣永遠只有一個像素的過渡，拉近看才不會糊；太細時改成變暗，不會斷成虛線
float ln(float d,float w,float px){float m=max(w,px*.55);return clamp((m-d)/px+.5,0.,1.)*min(1.,.35+.65*w/m);}
// vR：種類、強度、熱度（0 電青、1 電紫、2 白熾）、這一條自己的號碼。q.x 沿著帶子 0–1，q.y 橫向 -1–1
// 每條帶子都是「幾根銳利的光絲＋一層很淡的光」：亮的地方要細，顏色與形狀才不會被一大片白蓋掉
void main(){float k=vR.x,h=vR.w,s=q.x,y=q.y,e=max(1.-y*y,0.),t=vR.z,a,px=max(fwidth(y),1e-4);vec3 c;
 if(k<.5){ // 蓄力光流：四根光絲互相纏繞，一節一節的光往槍尖跑
  t=min(t,1.25);a=smoothstep(0.,.22,s)*smoothstep(1.,.96,s)*(1.-.45*smoothstep(.8,1.,s));c=plasma(min(t,1.))*e*e*.12;
  for(int i=0;i<4;i++){float j=float(i),x=sin(s*(6.+1.7*j)-uT*(2.2+.5*j)+h*4.+j*2.1),f=fract(s*1.4-uT*1.7-h*.618-j*.27),p=f*f*f*smoothstep(1.,.9,f);
   c+=mix(plasma(t+(i==1||i==3?.45:-.25)),plasma(2.),min(p*1.3,1.))*ln(abs(y-x*(.78-.13*j)),.035+.05*p,px)*(.42+.75*p);}}
 else if(k<1.5){ // 光柱：中間白熾的硬芯，外圍青紫光絲往上捲，邊緣像火舌
  float r=abs(y),n=vn(vec3(y*3.4,s*9.-uT*10.,h))*.5+vn(vec3(y*9.,s*30.-uT*22.,h+4.))*.32+vn(vec3(y*21.,s*70.-uT*40.,h+9.))*.18,w=smoothstep(.20+px,.13,r+(n-.5)*.42),g=smoothstep(.74+px,.60,r+(n-.5)*.7);
  a=smoothstep(1.,.35,s)*smoothstep(0.,.015,s);c=plasma(2.)*w*.7+mix(plasma(0.),plasma(1.),smoothstep(.62,.25,r+(n-.5)*.4))*g*(.10+1.5*n*n*n)+plasma(.3)*e*e*.06;
  for(int i=0;i<3;i++){float x=s*13.-uT*11.+float(i)*2.094+h;c+=plasma(i==1?1.:.1)*ln(abs(y-sin(x)*.82),.03,px)*(.75+.65*cos(x));}}
 else if(k<2.5){ // 震波環：兩道細線，像墨線一樣有斷有連
  float b=vn(vec3(sin(s*6.2832)*2.4+h*7.,cos(s*6.2832)*2.4,h*3.+uT*.7)),d=vn(vec3(sin(s*6.2832)*9.+h*3.,cos(s*6.2832)*9.,h+uT));a=smoothstep(.18,.34,b);
  c=plasma(2.)*ln(abs(y),.13*smoothstep(.1,.6,b),px)*.8+plasma(t)*ln(abs(y-.5),.07,px)*step(.42,d)*.9+plasma(t)*e*e*.16;}
 else if(k<3.5){ // 地上的裂紋：白熾的細芯、往外紫、最外面青，光一波一波往外推
  float p=.62+.38*sin(s*9.-uT*13.+h*2.),z=y+(vn(vec3(s*46.,h*3.,1.))-.5)*.5*(1.-s*.4);a=smoothstep(1.,.75,s)*p;c=plasma(2.)*ln(abs(z),.13,px)*.95*t+plasma(1.)*ln(abs(z),.30,max(px,.08))*.75+plasma(.1)*e*e*.20;}
 else if(k<4.5){float x=abs(s*2.-1.);a=1.;c=plasma(2.)*ln(abs(y),.34*(1.-x)*(1.-x),px)*(1.-x*x)*1.3+plasma(t)*e*e*pow(1.-x,1.6)*.45;} // 十字閃光
 else if(k<5.5){ // 槍身外焰：會跳的細電光
  float b=vn(vec3(s*16.-uT*13.,h*5.,uT*6.)),d=vn(vec3(s*41.-uT*9.,h*9.,uT*9.)),z=y-(b-.5)*1.5-(d-.5)*.5;t=min(t,1.1);a=smoothstep(0.,.12,s)*smoothstep(1.,.9,s)*smoothstep(.12,.5,b);
  c=plasma(2.)*ln(abs(z),.08,px)*.6+plasma(t)*ln(abs(z),.24,max(px,.1))*.7+plasma(t)*e*e*.08;}
 else{ // 飛行尾跡：頭白、中間紫、尾巴深藍，裡面是拉長的光絲
  vec3 z=mix(vec3(.05,.10,.75),plasma(s*2.),smoothstep(0.,.55,s));a=s*sqrt(s);c=z*e*e*.18;
  for(int i=0;i<3;i++){float j=float(i);c+=z*ln(abs(y-sin(s*(7.+3.*j)+uT*(5.+j)+h*2.+j*2.1)*(.2+.27*j)*(1.2-s)),.10-.02*j,px)*(1.1-.25*j);}}
 gl_FragColor=vec4(c*a*vR.y,1.);}