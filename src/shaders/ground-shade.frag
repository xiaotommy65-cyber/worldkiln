// 每一格的坡度（xy）、山影（z：太陽照不照得到）、露天程度（w：谷底暗）。走動時分成十六條輪流重算
uniform vec2 uMid;
void main(){vec2 c=uMid+mod(floor(gl_FragCoord.xy)-uMid+RING*.5,RING)-RING*.5;ivec2 o=ivec2(c);
#define H(a,b) cellAt(o+ivec2(a,b)).x
 float h=H(0,0),lit=0.,sky=0.;vec2 g=vec2(H(1,0)-H(-1,0),H(0,1)-H(0,-1))/(2.*CELL),e=RING*.5-2.-abs(c-uMid);
 vec2 d=normalize(uSun.xz+1e-5);float t=uSun.y/max(length(uSun.xz),1e-3),k=1.3;
 for(int i=0;i<24;i++){vec2 q=c+d*k,a=abs(q-uMid);if(max(a.x,a.y)>RING*.5-2.)break;float m=k*CELL,b=cellAt(ivec2(floor(q+.5))).x;lit=max(lit,(b-h-t*m)/(m*.055+5.));k*=1.21;}
 for(int i=0;i<6;i++){float a=float(i)*1.0472,s=0.;vec2 r=vec2(cos(a),sin(a));for(int j=0;j<3;j++){float q=j==0?2.5:j==1?8.:26.;s=max(s,(cellAt(ivec2(c+r*q+.5)).x-h)/(q*CELL));}sky+=1./(1.+s*s*2.2+s*.6);}
 gl_FragColor=vec4(g,1.-smoothstep(-.2,1.,lit),sky/6.);}
