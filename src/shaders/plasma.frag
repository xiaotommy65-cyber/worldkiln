precision highp float;varying vec4 vR;varying vec3 vK;varying vec2 q;uniform float uT;uniform vec3 uSunV;uniform sampler2D tF,tB;${PLASMA}${RAMP}
// vR：種類、強度、熱度、號碼；vK：長寬比、進度、正面看的比例。q.x 沿著帶子 0–1，q.y 橫向 -1–1
// tF 是流體模擬烤出來的紋理（R 細絲、G 雲團、B 亮脈），tB 是噴發的連續畫面。見 tools/bake-vfx.py
// 訣竅：形狀由大塊的羽化決定，明暗由紋理決定，亮的地方要比暗的地方亮好幾倍，邊緣讓紋理去咬，才不會像一條塗了漸層的管子
vec3 tint(float t){return t<0.?hot(clamp(-t*.36,0.,1.25))*1.5:plasma(t);}
vec3 F(vec2 u){return texture2D(tF,u).rgb;}
void main(){float k=vR.x,h=vR.w,s=q.x,y=q.y,t=vR.z,L=vK.x,e=max(1.-y*y,0.),a=1.,al=0.,px=max(fwidth(y),1e-4);vec3 c;vec2 o=vec2(h*.37,h*.61);
 if(k<.5||k>4.5&&k<6.5){ // 離子氣體、能量場、尾跡：同一種流動的細絲，差在多密、往哪流
  float w=k<.5?.022:k<5.5?.05:.03,z=k>5.5?-1.:1.;vec2 u=vec2(s*L*w-uT*z*(k<.5?.4:.6),y*(k<.5?.24:.2))+o;vec3 g=F(u*.55),f=F(u+vec2(0.,(g.g-.5)*.22));
  float v=f.r*(.45+1.1*g.g),m=smoothstep(.12,.75,e*(.42+.85*g.g)+.25*f.r-.12);
  a=k<.5?smoothstep(0.,.35,s)*smoothstep(1.,.93,s):k<5.5?smoothstep(0.,.35,s)*smoothstep(1.,.93,s)*(.35+.9*s*s):s*s;if(k>4.5&&k<5.5)t*=.55+.6*s;
  c=(tint(t<0.?t:min(t*.4+v*v*1.1,2.))*pow(v,3.)*1.9+tint(t*.2)*(.05+.22*g.g)*e)*m;
  if(k>4.5)c+=tint(t)*exp(-y*y*40.)*(.10+1.1*v*v)*(k>5.5?1.2:.35);}
 else if(k<1.5){ // 光柱：內核死白，外面是高速往上沖的細絲，邊緣被亂流咬得參差
  float v=uT*2.6;vec3 g=F(vec2(s*L*.02-v*.8,y*.22)+o),f=F(vec2(s*L*.045-v*1.5,y*.42+(g.g-.5)*.12)+o);float z=abs(y)*(1.+.6*(g.g-.5)),r=f.r*(.5+g.g);
  a=smoothstep(1.,.1,s)*smoothstep(0.,.01,s);c=tint(t)*smoothstep(.17,.07,z+(f.r-.5)*.09)*(1.+.5*f.r)+tint(t*.35+r*.7)*pow(r,2.4)*exp(-z*z*9.)*e*2.1+tint(t*.45)*exp(-z*z*30.)*.30+tint(t*.08)*e*e*e*(.05+.34*g.g*g.g);}
 else if(k<2.5){ // 音爆環：前緣是一條銳利的亮線，後面拖著被扯開的水氣
  float r=floor(max(L*.05,1.)+.5);vec3 g=F(vec2(s*r*2.,y*.10-uT*.08)+o),f=F(vec2(s*r*2.+(g.g-.5)*.03,y*.035)+o*1.7);float b=(y+1.)*.5;
  c=(tint(t)*.5+.2)*(exp(-pow((y-.78-.30*(g.g-.5))/max(.035,px*1.2),2.))*smoothstep(.42,.85,g.g)*.40+pow(b,3.)*smoothstep(.98,.6,y)*(.10+f.r*.5)*g.g*g.g*.6);}
 else if(k<3.5){ // 裂紋：地底透上來的冷白強光，縫很細，光暈貼著地面散開
  vec3 g=F(vec2(s*L*.06,y*.10)+o),f=F(vec2(s*L*.21,y*.3)+o);float z=y+(g.g-.5)*.55+(f.g-.5)*.32;a=smoothstep(1.,.45,s);c=plasma(2.)*exp(-z*z/max(.0016*(1.15-s),px*px*.35))*(.3+.7*t)*smoothstep(.25,.75,f.g+.25*(1.-s))*1.3+plasma(1.2)*g.b*exp(-y*y*6.)*e*.8*t+plasma(.6)*exp(-y*y*14.)*e*.3*t*(.3+g.r)+plasma(.1)*e*e*e*.35;}
 else if(k<4.5){ // 鏡頭耀斑：一條水平的細光，中間白、兩端拖出湛藍
  float x=abs(s*2.-1.),v=pow(1.-x,3.);c=plasma(2.)*exp(-y*y/max(.012,px*px))*v*1.1+plasma(1.)*exp(-y*y*22.)*e*v*.5+plasma(.15)*exp(-y*y*9.)*e*pow(1.-x,1.4)*.5;}
 else if(k<7.5){ // 吸積盤：內圈快、外圈慢，紋理被扯成一圈圈細絲；兩層輪流重來，轉再久也不會糊掉
  float b=(y+1.)*.5,om=.5/pow(.25+b,1.5),sp=.42*log(b+.12),v=0.,G=0.;for(int i=0;i<2;i++){float p=fract(vK.y*.35+float(i)*.5),w=1.-abs(p*2.-1.);vec2 u=vec2(s*2.+sp+om*p*1.6+float(i)*.37,b*.34);vec3 g=F(u*vec2(1.,.8)+o),f=F(u+vec2(0.,(g.g-.5)*.16)+o);v+=mix(f.g,f.r,.38)*w;G+=g.g*w;}
  float d=smoothstep(.0,.10,b)*pow(1.-b,1.5)*smoothstep(.3,.95,G+.5*(1.-b)),sd=1.+.55*cos(6.2832*(s+.1));
  c=tint(min(t*(1.35-b)+v*.5,2.))*d*(pow(v,2.6)*2.3+.05)*sd+tint(min(t+.5,2.))*exp(-pow((b-.09)/.04,2.))*.35*sd;}
 else if(k<8.5){ // 噴發的雲：模擬好的連續畫面，兩格之間淡入，再用細紋理咬出解析度以外的細節
  float f=clamp(vK.y,0.,.999)*31.,i=floor(f);vec2 u=clamp(vec2(y*.5+.5,1.-s),.006,.994);vec2 dx=dFdx(u)/8.,dy=dFdy(u)/8.;float T=vK.z>.5?4.:0.;
  #define CELL(n) textureGrad(tB,vec2((mod(n,8.)+u.x)/8.,1.-(T+floor(n/8.)+u.y)/8.),vec2(dx.x,-dx.y),vec2(dy.x,-dy.y)).rgb
  vec3 b=mix(CELL(i),CELL(min(i+1.,31.)),f-i);if(max(b.r,b.g)<.012)discard;vec3 n=F(u*1.1+o-vec2(0.,uT*.02)),m=F(u*3.1+o*1.3+(n.g-.5)*.12);float w=n.g*.5+m.g*.4+m.r*.1,H=max(b.r*1.25-(1.-w)*.45*(1.-b.r),0.);
  al=smoothstep(.10,.95,b.g*1.35-(1.-w)*.55*(1.-b.g*.6));float lit=b.b*(.55+.9*w);
  c=tint(t<0.?t*(.3+H):min(t*(.05+H*H*1.0),2.))*H*H*(.2+1.5*w*w)*1.15*smoothstep(-.05,.35,abs(t));vec3 sm=mix(vec3(.035,.042,.055),vec3(.52,.50,.49),clamp(lit*lit*2.2,0.,1.));c+=sm*al*(.25+.75*uSunV.x);al*=vR.y;if(vK.z<.5){float g=smoothstep(0.,.05,s);c*=g;al*=g;}}
 else if(k<9.5){ // 貼地推開的塵：前緣濃、後面散，被太陽照亮
  float r=floor(max(L*.06,1.)+.5),b=(y+1.)*.5;vec3 g=F(vec2(s*r,y*.14-vK.y*.12)+o),f=F(vec2(s*r*2.,y*.27+(g.g-.5)*.12-vK.y*.2)+o*2.);float w=g.g*.55+f.g*.38+f.r*.07;
  al=smoothstep(.12,.62,w*1.1+.4*b*b-.2)*smoothstep(0.,.5,b)*smoothstep(1.,.70,b+(g.g-.5)*.35)*.9;c=mix(vec3(.05,.055,.065),vec3(.42,.40,.38),clamp(w*1.5-.35,0.,1.)*uSunV.x)*al+tint(t)*al*w*w*w*2.*max(t,-t);al*=vR.y;}
 else if(k<10.5){ // 一顆小太陽：翻騰的表面，邊緣往外滲光
  vec2 p=vec2(s*2.-1.,y);float r=length(p);vec3 g=F(p*.12+o+uT*.05),f=F(p*.3*(1.+.4*r*r)+o-uT*.08+(g.g-.5)*.1);float d=smoothstep(.40,.34,r+(g.g-.5)*.06);c=tint(min(t*.6+.8*f.r,2.))*d*(.35+1.1*f.r)+tint(t*.5)*exp(-r*r*9.)*max(1.-r*r,0.)*(.12+.8*f.r*g.g)+tint(t*.15)*pow(max(1.-r,0.),3.)*.3;}
 else{ // 閃電：白熱的通道細如髮絲，亮度一節一節不均勻，外面是被照亮的空氣。vK.y 是往尾端收細幾成
  float T=floor(uT*22.);vec3 f=F(vec2(s*L*.011+T*.137,h*.31)),g=F(vec2(s*L*.035-uT*.6,y*.12)+o);float m=1.-vK.y*s,z=(y+(f.g-.5)*.36+(f.r-.5)*.14)/max(m,.2),z2=z*z;
  c=plasma(2.)*exp(-z2/max(.0011,px*px*.55))*(.55+1.5*f.r)+plasma(.9)*exp(-z2*110.)*(.22+.5*g.r)+plasma(.12+t*.2)*pow(e,2.5)*(.05+.22*g.g*g.r+.12*exp(-z2*14.));
  a=smoothstep(0.,.012,s)*mix(1.,smoothstep(1.,.55,s),vK.y)*m;}
 gl_FragColor=vec4(c*a*vR.y,al);}
