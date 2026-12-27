// 分層配色：種類的小數是顏色（.0 骨白、.1 冰藍、.2 琥珀、.3 鈦、.4 火控橘），底下墊一點暗，亮雲與黑太空都看得清楚；危險時整組轉橘。直接畫在最後的畫布上，不受自動降解析度影響
precision highp float;
uniform float uDp,uTime;uniform vec2 uS,uMid;
varying vec2 vP;varying vec4 vK,vA,vE;varying float vO,vF,vT,vB,vS,vH;
const float TAU=6.2831853;
float hash(float x){return fract(sin(x*91.7+3.1)*4375.85);}
void main(){
 float t=floor(vK.x+.5),d=1e3,b=1.,AA=.75/uDp;vec2 p=vP*vS;float q=length(p),a=atan(p.y,p.x);
 if(t==6.){ // 面罩裡的螢幕亮起來：從兩片甲的接縫往上下打開，一欄一欄稍有先後
  float r=abs(p.y)/uS.y,R=vF*vF*1.02-hash(floor(p.x/5.))*.05*(1.-vF)-.004;if(r<R)discard;
  float e=(exp(-(r-R)*70.)*.5+exp(-(r-R)*uS.y*.5)*1.3)*step(.01,vF);gl_FragColor=vec4(vec3(.62,.84,1.)*e+vec3(.003,.008,.016)*(.7+.3*sin(p.y*2.2)),1.);return;}
 if(t==0.){float A=mod(a-vA.z,TAU),w=vA.w*vB,D=A>w?min(A-w,TAU-A):0.,r=abs(q-vA.x*vS)-vA.y*.5;d=length(max(vec2(r,D*q),0.))+min(r,0.);
  float u=clamp(A/vA.w,0.,1.);if(vE.y<0.)u=1.-u;b=u<vF?1.:.2;}
 else if(t==1.){float c=TAU/vE.x,A=mod(a-vA.z,TAU),w=vA.w*vB,z=a-vT,i=floor(z/c),L=vA.y,h=vE.y*c*.5;if(vE.y==0.){h=.55/q;if(mod(i,5.)<.5)L*=1.9;}
  {float n=fract(vK.y)*100.;if(abs(floor(A/vA.w*floor(n+.5))-floor(vK.y))>.5)discard;}float r=q-vA.x*vS;d=max(max(-r,r-L),(abs(mod(z,c)-c*.5)-h)*q);float f=w>6.2?1.:smoothstep(0.,.10,A)*smoothstep(w,w-.10,A);b=f*(A/vA.w<vF?1.:.22);}
 else if(t==2.){vec2 h=vec2(vA.x*vB,vA.y),e=abs(p-vA.zw+vec2(vA.x-h.x,0.))-h;d=length(max(e,0.))+min(max(e.x,e.y),0.);b=(p.x-vA.z+vA.x)/(2.*vA.x)<vF?1.:.2;}
 else if(t==4.){float s=vA.z,y=p.y+vT*s,i=floor(y/s+.5),L=mod(i,5.)<.5?2.:mod(i,5.)<1.5?1.:1.,x=vA.w>0.?p.x+vA.x:vA.x-p.x;d=max(abs(y-i*s)-.55,max(-x,x-L*vA.x));
  float z=abs(p.y)/(vA.y*max(vB,.01));b=smoothstep(1.,.55,z)*(L>1.5?.95:.55);}
 else if(t==5.){float r=q/vS;if(r>1.)discard;vec3 n=vec3(p/vS,sqrt(1.-r*r));float y=vF*2.5-1.25,c=cos(uTime*.35),s=sin(uTime*.35);
  vec2 g=vec2(atan(n.x*c+n.z*s,n.z*c-n.x*s),asin(clamp(n.y*.95+n.z*.3,-1.,1.)))*TAU*.9549;vec2 w=max(fwidth(g),1e-4);vec2 e=abs(fract(g-.5)-.5)/w;d=min(e.x,e.y)/uDp-.3;if(w.x>1.)d=e.y/uDp-.3;
  float k=y-n.y;b=(k>0.?exp(-k*3.2):0.)*smoothstep(0.,.12,n.z)*.75;float l=exp(-abs(k)*70.);gl_FragColor=vec4((vec3(.62,.86,1.)*l*.8+vec3(.10,.36,.80)*(k>0.?exp(-k*7.):0.)*.16+vec3(.55,.82,1.)*(1.-smoothstep(-AA,AA,d))*b)*vO,0.);return;}
 else if(t==7.){float A=vP.x*57.29578,S=vP.y,f=fwidth(S)*uDp,y=S/f,i=floor(A+.5),L=mod(i,10.)<.5?15.:mod(i,5.)<.5?9.:4.5;float fx=max(fwidth(A),1e-5)*uDp;
  d=min(abs(y)-.4,max(max(-y,y-L),abs(A-i)/fx-.45));vec2 m=gl_FragCoord.xy/uDp-vec2(uMid.x,uS.y-uMid.y);b=smoothstep(.12,.52,length(m)/min(uS.x,uS.y));if(b<.01)discard;}
 float c=1.-smoothstep(-AA,AA,d),D=max(d,0.),z=t==1.?.45:1.,g=exp(-D/3.2)*.42*z,s=exp(-D/3.)*.42*z;
 if(vB<1.)b*=.55+.45*step(.4,fract(vB*5.));
 float k=floor(fract(vK.x+.05)*10.);vec3 W=k<.5?vec3(1.,.975,.93):k<1.5?vec3(.42,.76,1.):k<2.5?vec3(1.,.74,.38):k<3.5?vec3(.80,.74,.64):vec3(1.,.50,.22),H=k<.5?vec3(.20,.21,.22):k<1.5?vec3(.03,.32,.82):k<2.5?vec3(.52,.24,.04):k<3.5?vec3(.13,.12,.10):vec3(.95,.22,.03);W=mix(W,vec3(1.,.54,.36),vH);H=mix(H,vec3(1.,.2,.05),vH);
 gl_FragColor=vec4((W*c+H*g)*b,max(c*.85*b,s*(.3+.7*b)*step(.02,b)))*vO;
}
