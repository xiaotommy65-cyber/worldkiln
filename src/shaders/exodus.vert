// 路線與尾煙全在這裡算：aN＝出發點與出發時間，aT＝往哪個方向轉、飛多久，aK＝弧長、高度、亂數、種類（0 撤離船 1 航班）
attribute vec4 aN,aT,aK;uniform float uT;uniform vec2 uRes;uniform vec3 uSun;varying vec2 vQ;varying vec4 vK;varying float vH,vA;
vec3 at(float s){float a,h;if(aK.w<.5){a=aK.x*s*s;h=aK.y*pow(s,1.6)+3.2*pow(max(s-.52,0.),2.2);}else{a=aK.x*s;h=aK.y*4.*s*(1.-s);}
 return(aN.xyz*cos(a)+aT.xyz*sin(a))*(1.0012+h);}
void main(){float life=aT.w,age=uT-aN.w,ev=1.-aK.w,W=mix(3.2,life*.42,ev),x=position.x;vQ=position.xy;vA=0.;vH=0.;vK=vec4(0.);
 if(age<0.||age>life+W){gl_Position=vec4(2.,2.,2.,1.);return;}
 float e=position.z>.5?age:age-x*x*W,s=clamp(e/life,0.,1.);vec3 p=at(s),v=(modelViewMatrix*vec4(p,1.)).xyz;
 if(v.z>-.012){gl_Position=vec4(2.,2.,2.,1.);return;}
 float r=length(p),big=.75+1.5*aK.z*aK.z*aK.z,px=2.*-v.z/(projectionMatrix[1][1]*uRes.y),day=dot(p/r,uSun);
 // 地面還是黑夜時，升得夠高的尾煙已經照得到太陽
 float lit=smoothstep(-.10,.06,day+sqrt(max(1.-1./(r*r),0.)));
 vH=r-1.;vK=vec4(lit,aK.z,position.z,ev);vA=smoothstep(0.,.25,age)*(age>life?0.:1.);
 if(position.z>.5){float w=max(.0011*big*mix(.6,1.,ev),px*(ev>.5?1.25+big*.75:1.5));w=min(w,px*22.);v.xy+=vec2(x,position.y)*w*(ev>.5?2.1:1.6);vA*=1.-smoothstep(.86,1.,s);}
 else{vec3 q=(modelViewMatrix*vec4(at(clamp((e+.06*life/8.)/life,0.,1.02)),1.)).xyz;vec2 t=q.xy/-q.z-v.xy/-v.z;float l=length(t);t=l>1e-6?t/l:vec2(0.,1.);
  float w=ev>.5?big*(.0010+x*(.0055+vH*.05)):.0006+x*.0012,f=px*(ev>.5?.62+big*.32:.62);
  vA=(1.-smoothstep(life*.92,life+W,age))*min(1.,w/f)*(e<0.?0.:1.);w=min(max(w,f),px*70.);v.xy+=vec2(-t.y,t.x)*position.y*w;}
 gl_Position=projectionMatrix*vec4(v,1.);}
