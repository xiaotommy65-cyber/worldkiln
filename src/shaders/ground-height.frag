// 腳下 16 公里的細高度圖，一格 16 公尺。先照底圖的大勢，再刻出順著坡往下的溝：每一點只看自己附近就算得出來，
// 不必像真的水流那樣等整片地算完，所以能一條一條邊走邊補，走回來也一模一樣
uniform vec2 uMid;uniform vec3 uCarve;
#ifdef PATCH
void main(){ivec2 c=ivec2(uMid)+ivec2(gl_FragCoord.xy);gl_FragColor=cellAt(c);} // 給 CPU 讀的一小塊
#else
// 雜訊與它的坡度
vec3 nd(vec2 p,int s){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.),d=30.*f*f*(f*(f-2.)+1.);ivec2 c=ivec2(i);float a=hs(c,s).x,b=hs(c+ivec2(1,0),s).x,e=hs(c+ivec2(0,1),s).x,g=hs(c+ivec2(1,1),s).x,k=a-b-e+g;
 return vec3(a+(b-a)*u.x+(e-a)*u.y+k*u.x*u.y,d*(vec2(b-a,e-a)+k*u.yx));}
void main(){vec2 c=uMid+mod(floor(gl_FragCoord.xy)-uMid+RING*.5,RING)-RING*.5,p=(c+.5)*CELL,g;vec4 v=field(p,g);float h=v.x,dry=1.-smoothstep(.08,.5,v.y),town=v.z*smoothstep(.34,.16,length(g));
 // 丘陵：底圖最細只到一百多公尺，中間的起伏補在這裡。平原淺、山地深，城市幾乎整平
 float high=smoothstep(.02,.22,length(g)),amp=uCarve.y*mix(.30,1.,high)*(1.-.85*town);float L=2100.;vec2 q=p;
 for(int i=0;i<5;i++){vec3 n=nd(q/L,i*13+3);h+=(n.x-.5)*amp*L/1050.;g+=n.yz*amp/1050.;L*=.49;}
 // 溝壑：在坡面上畫順著坡往下的條紋，坡越陡刻得越深；每加一層就更新坡度，小溝才會彎進大溝
 float on=uCarve.x*dry*(1.-.9*town),l=1050.;
 for(int i=0;i<5;i++){float s=length(g);vec2 sd=vec2(-g.y,g.x)/(s+1e-4),x=p/(l*1.55),o=floor(x),f=x-o,w=f*f*(3.-2.*f),z=vec2(0.);ivec2 oc=ivec2(o);
  for(int k=0;k<4;k++){ivec2 e=ivec2(k&1,k>>1);vec2 r=hs(oc+e,i*29+200),m=mix(1.-w,w,vec2(e));float a=(dot(f-vec2(e),sd)*1.55+(r.x-.5)*.5)*6.2831853;z+=m.x*m.y*vec2(cos(a),sin(a));}
  float m=length(z),a=l*.085*min(s,.8)*on;z/=max(m,.55);h+=a*(z.x-.25-.35*z.x*z.x);g-=sd*(a*z.y*6.2831853/l);l*=.5;}
 float s=length(g),ro=mix(.07,1.,smoothstep(.06,.75,s))*uCarve.z;ro=mix(ro,.02,town*.96);ro*=smoothstep(0.,1.,abs(h-1.5)/14.+.12); // 海邊與街上是平的
 float hi=floor(h*.125)*8.;gl_FragColor=vec4(hi,h-hi,ro,town);}
#endif
