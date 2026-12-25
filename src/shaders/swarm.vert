precision highp float;precision highp int;
// 每一顆的位置都由「編號＋種子＋經過的時間」直接算出來：不存狀態、不上傳資料，時間倒著走就會飛回去
uniform vec4 uO[SLOTS],uN[SLOTS],uC[SLOTS];uniform float uNum[SLOTS],uSeed,uT,uNova,uPer,uSolid;uniform vec3 uR1,uR2,uSunW,uSunC;uniform vec2 uRes;varying vec2 q;varying vec4 vC;
vec3 rnd3(int n,float s){uvec3 v=uvec3(uint(n),uint(s*65535.),uint(n)*7u+3u)*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return vec3(v>>8u)/16777216.;}
vec3 abc(vec3 p){return vec3(sin(p.z)+cos(p.y),sin(p.x)+cos(p.z),sin(p.y)+cos(p.x));} // 沒有源頭的旋流：把粒子捲成絲，不會擠成一團
vec3 heat(float h){return mix(mix(vec3(.55,.05,.008),vec3(1.5,.42,.06),smoothstep(.05,.45,h)),vec3(1.7,1.3,.8),smoothstep(.5,1.,h));}
void main(){int id=gl_InstanceID;float s0=uSeed;vec3 P=vec3(0.),V=P;vec4 c=vec4(0.);float z=0.,t=uT;q=position.xy;gl_Position=vec4(2.,2.,2.,1.);
 if(uNova>.5){vec3 a=rnd3(id,s0),b=rnd3(id+1048576,s0);float cz=a.x*2.-1.,an=a.y*6.2831853,k=.5;vec3 d=vec3(sqrt(max(1.-cz*cz,0.))*vec2(cos(an),sin(an)),cz).xzy,sd=vec3(s0*31.,s0*17.,s0*53.);
  if(b.x<.62){ // 火花：往外的速度跟著方向起伏，噴成一束一束的長指
   vec3 d2=normalize(d+.24*abc(d*2.7+sd)),g=abc(d2*4.7+sd.yzx);float f=smoothstep(-1.4,2.2,g.x+.45*abc(d2.zxy*9.+sd).y),v=mix(.2,1.,sqrt(a.z))*(.35+2.5*f*f),e=exp(-k*t);
   P=d*(.45+.5*b.y)+d2*v*(1.-e)/k;V=d2*v*e;P+=abc(P*1.7+sd+t*.2)*.045*v*(1.-e);
   float L=b.z>.86?9.+16.*a.z:1.3+3.4*b.z,x=t/L,h=exp(-t*(.35+.6*b.y));if(x>=1.)return;c=vec4(heat(h)*(1.-x)*(.35+1.3*h),0.);z=mix(.003,.0075,a.z*a.z);
  }else if(b.x<.78){ // 赤道光環後面拖著的一片亮屑，和 novaRing 同一個平面、同一個速度
   float R=1.-exp(-1.1*t),r=.6+4.*R*(1.-.62*a.x*a.x),w=an+.05*sin(an*7.+s0*9.);vec3 e=uR1*cos(w)+uR2*sin(w),up=cross(uR1,uR2);P=e*r+up*(b.y-.5)*(.05+.16*R*a.x);V=e*4.4*exp(-1.1*t)*(1.-.62*a.x*a.x);
   float x=t/(1.6+4.*b.z),h=exp(-t*.7);if(x>=1.)return;c=vec4(mix(heat(h*.8),vec3(1.4,.9,1.15),h*.75)*(1.-x)*(.3+.9*h),0.);z=.0045;
  }else{ // 岩塵：會擋光，被太陽照亮，慢慢捲開
   vec3 d2=normalize(d+.42*abc(d*2.1+sd));float v=.12+.95*a.z*smoothstep(-1.8,2.,abc(d2*3.3+sd.zxy).x),e=exp(-.32*t);P=d*(.35+.6*b.y)+d2*v*(1.-e)/.32;V=vec3(0.);P+=abc(P*1.5+sd-t*.1)*.12*v*(1.-e);
   float x=t/(6.+16.*b.z);if(x>=1.)return;float o=smoothstep(.05,.9,t)*(1.-x),w=.5+.5*dot(normalize(P),uSunW),h=exp(-dot(P,P)*.55-t*.3);c=vec4((vec3(.17,.13,.11)*uSunC*(.12+w*w)+vec3(1.3,.4,.09)*h)*o,.55)*vec4(vec3(.55),o);z=.004+.011*b.y*b.y;}
 }else{int j=id/int(uPer);if(j>=SLOTS)return;float n=float(id-j*int(uPer));t=uO[j].w;if(t<0.||n>=uNum[j])return;s0=uN[j].w;vec3 a=rnd3(id,s0),b=rnd3(id+1048576,s0),N=uN[j].xyz,X=normalize(cross(N,abs(N.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),Y=cross(N,X);float s=uC[j].w,an=a.x*6.2831853,k=.7,L=(.5+2.1*b.z*b.z)*(.8+.2*s),x=t/L;if(x>=1.)return;
  an+=.32*sin(an*5.+s0*40.)+.16*sin(an*11.+s0*90.); // 方位聚成一條一條，像真的濺射
  bool cu=b.x<.45;float el=cu?.72+.22*b.y:mix(.25,1.5,b.y),v=cu?mix(.55,1.05,sqrt(a.z)):mix(.2,1.75,a.z*a.z);v*=length(uO[j].xyz)*(.55+.3*s);
  vec3 d=(X*cos(an)+Y*sin(an))*cos(el)+N*sin(el);float e=exp(-k*t),G=uSolid*1.7;P=uO[j].xyz+d*v*(1.-e)/k-N*G*(t/k-(1.-e)/(k*k));V=d*v*e-N*G*(1.-e)/k;P+=abc(P*9.+s0*50.)*.012*s*(1.-e);if(uSolid>.5&&dot(P,P)<.99)return;
  c=vec4(uC[j].rgb*mix(vec3(1.),vec3(1.,.32,.08),x)*(1.-x)*.62,0.);z=mix(.0016,.0042,a.z*a.z)*s;}
 vec4 m=viewMatrix*vec4(P,1.);float D=-m.z;if(D<.012)return;vec2 v2=(mat3(viewMatrix)*V).xy;z=min(z,D*.009);
 float px=D/(projectionMatrix[1][1]*uRes.y),w=max(z,px*1.1);c*=min(1.,z/w*1.25)*smoothstep(.015,.2,D); // 比一個像素還小的畫成一個像素、變暗，才不會閃爍
 float l=length(v2);vec2 e=l>1e-4?v2/l:vec2(1.,0.);float st=c.a>0.?1.:1.+min(l*5.,9.)*smoothstep(.02,.5,D);m.xy+=e*position.x*w*st+vec2(-e.y,e.x)*position.y*w;vC=c;gl_Position=projectionMatrix*m;}
