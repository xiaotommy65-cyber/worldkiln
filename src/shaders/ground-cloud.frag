// 立體的雲。NOISE：先烤一塊 64 格見方、可以重複的立體雜訊。之後把整圈天空的雲畫成一張全景圖，
// 一次只畫一小塊、兩秒畫完一輪，兩張輪流淡接，所以每幀幾乎不花時間。
// 存的不是顏色：r 照到太陽幾成、g 照到天空幾成、b 多遠、a 多厚，太陽走動時顏色當場就跟著變
#ifdef NOISE
uniform float uZ;
vec3 h3(ivec3 c,int n,int s){c=ivec3(mod(vec3(c),float(n)));vec2 a=hs(ivec2(c.x+c.z*57,c.y+c.z*113),s),b=hs(ivec2(c.y-c.z*31,c.x+c.z*71),s+7);return vec3(a,b.x);}
float pn(vec3 p,int n,int s){ivec3 i=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float r=0.;for(int k=0;k<8;k++){ivec3 o=ivec3(k&1,(k>>1)&1,k>>2);vec3 g=h3(i+o,n,s)*2.-1.,w=mix(1.-u,u,vec3(o));r+=dot(g,f-vec3(o))*w.x*w.y*w.z;}return r;}
float wo(vec3 p,int n,int s){ivec3 i=ivec3(floor(p));vec3 f=fract(p);float m=9.;for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec3 o=ivec3(x,y,z);vec3 d=vec3(o)+h3(i+o,n,s)-f;m=min(m,dot(d,d));}return 1.-min(sqrt(m),1.);}
void main(){vec3 p=vec3(gl_FragCoord.xy/64.,uZ);float a=0.,k=.5;int n=4;for(int i=0;i<3;i++){a+=k*pn(p*float(n),n,i*19+3);k*=.5;n*=2;}
 float w=wo(p*4.,4,91)*.62+wo(p*8.,8,97)*.26+wo(p*16.,16,101)*.12,e=wo(p*8.,8,131)*.62+wo(p*16.,16,137)*.38;gl_FragColor=vec4(clamp(mix(.5+a*1.1,1.,0.)*.55+w*.62-.12,0.,1.),e,.5+a,1.);}
#else
precision highp sampler3D;uniform sampler3D tV;uniform vec3 uEye;uniform vec4 uSky;uniform float uCl;varying vec2 vUv;
// uSky：雲底、雲厚（公尺）、風走了多遠、隨機起點
float dens(vec3 p,float h,bool fine){vec2 q=p.xz+vec2(uSky.z,uSky.z*.4)+h*vec2(420.,160.);
 float w=texture2D(tN,q/52000.).a,c=clamp((w-.5)*1.5+uCl*1.05-.12,0.,1.),b=texture(tV,vec3(q,p.y*1.25)/9000.).r;
 float hi=mix(.35,1.,c),sh=smoothstep(0.,.10,h)*smoothstep(hi,hi*.45,h),d=clamp((b*sh-(1.-c)*.86)/max(c*.86+.14,.05),0.,1.)*c;
 if(d<=0.||!fine)return d;float e=texture(tV,vec3(q,p.y)/1700.).g*.7+texture(tV,vec3(q.yx,p.y)/610.).g*.3;e=mix(1.-e,e,clamp(h*5.,0.,1.));return clamp((d-e*.34*(1.-d))/.8,0.,1.);}
void main(){vec2 u=vUv;float q=(u.x-.5)*6.2831853,el=u.y*u.y*1.5707963;vec3 d=vec3(sin(q)*cos(el),sin(el),cos(q)*cos(el));
 const float R=2.5e5;float b=R*d.y,r0=uSky.x,r1=uSky.x+uSky.y,t0=sqrt(b*b+2.*R*r0)-b,t1=min(sqrt(b*b+2.*R*r1)-b,t0+14000.);
 const int N=44;float dt=(t1-t0)/float(N),t=t0+dt*fract(uSky.w+hs(ivec2(gl_FragCoord.xy),5).x),T=1.,sun=0.,sky=0.,far=0.,wt=0.;vec3 L=normalize(vec3(uSun.x,max(uSun.y,.10),uSun.z));
 for(int i=0;i<N;i++){vec3 p=d*t;float y=p.y+dot(p.xz,p.xz)/(2.*R),h=(y-r0)/uSky.y;p=vec3(p.x+uEye.x,y,p.z+uEye.z);float s=dens(p,h,true);
  if(s>.004){float od=0.,m=70.;for(int j=0;j<5;j++){vec3 l=p+L*m*(1.+float(j));float k=(l.y-r0)/uSky.y;if(k>1.)break;od+=dens(l,k,j<2)*m*1.1;m*=1.55;}
   float g=s*.020,a=exp(-g*dt),x=od*.020,li=max(exp(-x),exp(-x*.22)*.42)*(1.-.55*exp(-s*5.-h*3.)),w=T*(1.-a);sun+=w*li;sky+=w*(.35+.65*smoothstep(0.,.9,h));far+=w*t;wt+=w;T*=a;if(T<.015)break;}
  t+=dt;}
 gl_FragColor=vec4(sun,sky,wt>0.?far/wt/40000.:1.,1.-T);}
#endif
