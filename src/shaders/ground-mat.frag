// 地表的材質，一張大約 24 公尺見方、可以無縫重複。全部當場算出來，不必下載：
// 0 草地 1 碎石土 2 沙 3 岩層 4 雪 5 路面。先畫高度與深淺（STEP 0），再從高度算出坡度（STEP 1）
// 每種材質各編一支（LAY），併成一支的話 Windows 的驅動要編很久
// 成品：rg 坡度、b 高度（低的地方暗）、a 深淺（乘在太空地圖的顏色上，0.5 是不變）
varying vec2 vUv;
#if STEP==1
uniform sampler2D tH;
void main(){ivec2 c=ivec2(gl_FragCoord.xy);int n=textureSize(tH,0).x;
#define H(i,j) texelFetch(tH,(c+ivec2(i,j))&(n-1),0).x
 vec2 g=vec2(H(1,0)-H(-1,0),H(0,1)-H(0,-1))*2.+vec2(H(1,1)-H(-1,1)+H(1,-1)-H(-1,-1),H(1,1)-H(1,-1)+H(-1,1)-H(-1,-1));vec4 t=texelFetch(tH,c,0);
 float w=0.;for(int i=0;i<12;i++){float a=float(i)*2.4,r=1.5+float(i)*1.1;w+=H(int(cos(a)*r),int(sin(a)*r));}w=t.x-w/12.; // 比周圍低的縫隙暗一點
 gl_FragColor=vec4(clamp(g*float(n)/8.*.022+.5,0.,1.),clamp(t.x,0.,1.),clamp(t.y+clamp(w*1.6,-.22,.12),0.,1.));}
#elif STEP==2
uniform sampler2D tH;void main(){float a=texelFetch(tH,ivec2(gl_FragCoord.xy),0).a;gl_FragColor=vec4(vec3(a),RO);} // 自己畫的材質沒有色偏，粗糙度整片一樣
#elif STEP==3
// 掃描來的材質（tools/bake-scan.py）：由上到下是顏色、坡度與高低、粗糙度
uniform sampler2D tH;uniform float uZ;vec4 px(ivec2 c,int k){ivec2 z=textureSize(tH,0);int q=max(z.x/int(uZ),1);vec4 s=vec4(0.);for(int j=0;j<q;j++)for(int i=0;i<q;i++)s+=texelFetch(tH,ivec2(c.x*q+i,c.y*q+j+z.x*k),0);return s/float(q*q);}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 k=px(c,2),n=px(c,1);vec3 t=k.rgb*k.rgb*1.5;
#ifdef TINT
 gl_FragColor=vec4(t,px(c,0).r);
#else
 gl_FragColor=vec4(n.rgb,dot(t,vec3(.3,.6,.1)));
#endif
}
#else
vec2 hw(ivec2 c,ivec2 n,int s){return hs((c%n+n)%n,s);} // 繞回來，才能無縫重複
vec2 hw(ivec2 c,int n,int s){return hw(c,ivec2(n),s);}
float no(vec2 p,int n,int s){p*=float(n);ivec2 i=ivec2(floor(p));vec2 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hw(i,n,s).x,hw(i+ivec2(1,0),n,s).x,u.x),mix(hw(i+ivec2(0,1),n,s).x,hw(i+ivec2(1,1),n,s).x,u.x),u.y);}
float fb(vec2 p,int n,int s,int o){float a=.5,v=0.,w=0.;for(int i=0;i<o;i++){v+=a*no(p,n,s+i*7);w+=a;a*=.55;n*=2;}return v/w;}
// 格子裡各放一點：x 最近那點的距離、y 到隔壁那格邊界的距離、zw 那一格的亂數
vec4 cell(vec2 p,ivec2 n,int s,out vec2 d0){p*=vec2(n);ivec2 i=ivec2(floor(p));vec2 f=fract(p);float a=9.,b=9.;vec2 r=vec2(0.);d0=vec2(0.);
 for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 h=hw(i+ivec2(x,y),n,s),v=vec2(x,y)+.12+.76*h-f;float d=dot(v,v);if(d<a){b=a;a=d;d0=v;r=hw(i+ivec2(x,y),n,s+50);}else b=min(b,d);}
 a=sqrt(a);b=sqrt(b);return vec4(a,b-a,r);}
// 一團團隆起的草叢或石子：回傳高度與那一顆的亂數
vec3 lump(vec2 p,int n,int s,float keep,float size){vec2 d;vec4 c=cell(p,ivec2(n),s,d);float r=size*(.45+.55*c.w),k=step(c.z,keep),v=1.-c.x*c.x/(r*r);return vec3(k*sqrt(max(v,0.)),c.w,k*step(0.,v));}
// 碎裂的岩塊：每一塊有自己的傾斜，塊與塊之間是裂縫
vec2 slab(vec2 p,ivec2 n,int s,float tilt,float gap){vec2 d;vec4 c=cell(p,n,s,d);return vec2(c.z+dot(d,c.zw-.5)*tilt,smoothstep(0.,gap,c.y));}
void main(){vec2 p=vUv,w=vec2(fb(p,4,900,4),fb(p,4,950,4))-.5;float h=0.,a=.5;
 h=0.;
#if LAY==0
 { // 草地：草叢、草莖的方向、露出來的土
  float big=fb(p,4,1,5),bare=smoothstep(.60,.70,fb(p+w*.05,6,33,5));vec2 q=p+w*.02;vec3 A=lump(q,32,11,.8,.75),B=lump(q+.37,64,12,.9,.8),C=lump(q+.11,128,13,.95,.85);
  float st=no(p+vec2(no(p,64,17),no(p,64,18))*.012,256,19)*.6+no(p,512,20)*.4;h=max(A.x*.34*(.5+.5*A.y),max(B.x*.30,C.x*.24))+st*.42+big*.14;h=mix(h,.10+.12*st,bare);
  a=.30+h*.28+(A.y-.5)*.08*A.z+(B.y-.5)*.09+(big-.5)*.42+(st-.5)*.34;a=mix(a,.50+(st-.5)*.25,bare*.8);}
#elif LAY==1
 { // 碎石土：細土、大小石子、雨水沖出來的小溝
  float f=fb(p+w*.03,8,41,7),r=1.-abs(2.*fb(p+w*.10,5,47,4)-1.);r=smoothstep(.80,.98,r);vec3 A=lump(p+w*.01,24,42,.30,.42),B=lump(p+.2,64,43,.36,.5),C=lump(p+.6,160,44,.45,.6);
  h=.26+f*.30-r*.16;float s=max(A.x*.62,max(B.x*.34,C.x*.16));h=max(h,h*.55+s);a=.40+(f-.5)*.55-r*.08;a=mix(a,.46+.30*A.y,A.z*.85);a=mix(a,.42+.34*B.y,B.z*.7*(1.-A.z));a+=(no(p,512,46)-.5)*.14;}
#elif LAY==2
 { // 沙：風吹的波紋，兩組方向互相打斷
  float u=fb(p,3,61,4),v=fb(p+.4,4,62,4);vec2 q=p+w*.10;float k=.5+.5*sin(6.2831853*(q.y*28.+q.x*5.+u*3.)),m=.5+.5*sin(6.2831853*(q.y*61.-q.x*9.+v*4.)),z=smoothstep(.35,.65,v);k=pow(k,1.7);h=.25+k*.34*z+m*.12*(1.-.6*z)+u*.25+no(p,512,64)*.05;vec3 A=lump(p,48,65,.05,.35);h=max(h,h+A.x*.2);
  a=.42+(k-.4)*.14*z+(u-.5)*.30+(no(p,512,66)-.5)*.13;a=mix(a,.30,A.z*.6);}
#elif LAY==3
 { // 岩層：大塊裂成小塊，每一塊的傾斜不同；縫裡積著碎屑
  float f=fb(p,16,74,6),r=fb(p+w*.06,5,75,5),r2=fb(p+w*.1,9,79,5);vec2 e=vec2(fb(p,24,76,4),fb(p,24,77,4))-.5,q=p+w*.10+e*.035;
  vec2 A=slab(q,ivec2(4,10),71,1.5,.10),B=slab(q+w*.04,ivec2(13,30),72,1.6,.16),C=slab(q+e*.03,ivec2(40,76),73,1.6,.25);float y=(q.y+(r-.5)*.30)*18.,lay=fract(y),st=hw(ivec2(floor(y)),64,78).x;
  float ga=smoothstep(.35,.60,r2),gb=smoothstep(.62,.42,r);A.y=mix(1.,A.y,ga);B.y=mix(1.,B.y,gb); // 裂縫斷斷續續，不是滿地的網
  h=A.x*.36+B.x*.20+C.x*.10+f*.34+lay*.10*st;h=h*.92*mix(.70,1.,A.y)*mix(.80,1.,B.y)*mix(.92,1.,C.y);a=.30+(A.x-.5)*.10+(B.x-.5)*.10+(C.x-.5)*.06+f*.38+(r-.5)*.30;a*=mix(.66,1.,A.y)*mix(.82,1.,B.y);a+=smoothstep(.56,.70,r2)*.12+(no(p,512,70)-.5)*.10;}
#elif LAY==4
 { // 雪：風壓出來的鱗狀紋
  float u=fb(p+w*.05,5,81,4),r=1.-abs(2.*fb(vec2(p.x+w.x*.15,p.y),10,82,4)-1.);r=pow(r,3.);h=.3+r*.30+u*.35+no(p,256,83)*.05;a=.50+(u-.5)*.12+(r-.4)*.07+(no(p,512,84)-.5)*.05;}
#else
 { // 路面：細碎的骨材、裂縫、補丁與油漬
  float g=no(p,512,91)*.6+no(p,256,92)*.4,st=fb(p+w*.08,5,93,6);vec2 d;vec4 c=cell(p+w*.05,ivec2(7),94,d);float ck=smoothstep(.022,.006,c.y)*smoothstep(.52,.62,fb(p,6,95,3)),pt=step(.80,hw(ivec2(floor(p*8.)),8,96).x)*step(.06,min(fract(p.x*8.),fract(p.y*8.)))*step(max(fract(p.x*8.),fract(p.y*8.)),.94);
  h=.5+(g-.5)*.16-ck*.25-pt*.05;a=.46+(g-.5)*.20+(st-.5)*.45-ck*.15-pt*.09;}
#endif
 gl_FragColor=vec4(h,a,0.,1.);}
#endif
