varying vec3 vP,vN,vL;varying vec4 vK;varying vec2 vC;uniform vec3 uSunC,uAmb,uRock,uCityC,uLeaf;uniform sampler2D tS;uniform sampler2DShadow tSh;uniform mat4 uShM;uniform float uShOn;
float shd(vec3 p){vec3 q=(uShM*vec4(p,1.)).xyz;if(uShOn<.5||max(abs(q.x-.5),abs(q.y-.5))>.48)return 1.;return texture(tSh,vec3(q.xy,q.z-.003));}
uniform vec3 uMe;
void main(){vec3 v=vP-cameraPosition;
#ifdef NEAR
#ifdef TOWN
#define GAP 17.
#else
#define GAP 8.
#endif
 // 擋在鏡頭和機甲中間的房子、樹：變成網點，看得到機甲
 {vec3 m=uMe+vec3(0.,11.,0.)-cameraPosition;float L=length(m),t=dot(v,m)/L,r=length(v-m*(t/L));if(t<L-7.&&r<GAP){float k=smoothstep(GAP,GAP*.53,r)*smoothstep(L-7.,L-16.,t)*1.1;ivec2 q=ivec2(gl_FragCoord.xy)&3;if(k>float((q.x*5+q.y*9+(q.x^q.y)*3)&15)/16.+.03)discard;}}
#endif
 vec3 n=normalize(vN),V=-normalize(v),al,em=vec3(0.);float D=length(v),gls=0.,ao=1.;vec3 jt=vec3(0.);
#ifdef TOWN
 float br=vK.w,top=step(.6,n.y);vec2 f=vec2(abs(n.x)>abs(n.z)?vL.z:vL.x,vL.y);float w=mix(3.4,5.2,step(.5,vK.x)),px=D*.0011;
 vec3 wall=mix(vec3(.30,.29,.27),vec3(.13,.15,.17),step(.45,vK.x));wall=mix(wall,vec3(.24,.17,.12),step(.8,vK.y));wall*=.7+.6*vK.y;
 vec2 g=f/vec2(w,3.8),i=floor(g),q=abs(fract(g)-.5);float fd=smoothstep(w*.9,w*.25,px),wn=mix(.45,(1.-smoothstep(.30,.34,q.x))*(1.-smoothstep(.27,.31,q.y)),fd)*(1.-top)*step(1.5,vL.y)*step(vL.y,vC.x-3.);
 vec2 h=hs(ivec2(i)+ivec2(vK.xy*900.),3);jt=vec3(h.x-.5,h.y-.5,h.x-h.y);float on=step(.80,h.x)*(1.-br);al=mix(wall,vec3(.035,.05,.065),wn);gls=wn*(1.-br);al=mix(al,vec3(.12,.118,.112),top);
 em=uCityC*wn*mix(.28,on,fd)*(.10+.35*h.y)*.6;al=mix(al,vec3(.10,.092,.085)*(.5+h.y),br*.85);ao=smoothstep(-6.,22.,vL.y)*.6+.4;em*=1.-br;
 if(vC.y>.5&&vL.y>vC.x-2.5&&top<.5)em+=uCityC*.9*(1.-br); // 高塔頂端一圈燈
#else
 al=vK.w>1.5?uRock*(.6+.7*vK.x):vK.w>.5?vec3(.09,.06,.04):uLeaf*(.55+.9*vK.x)*(.55+.6*vL.y);ao=clamp(.45+vL.y*.7,.4,1.);
#endif
 float nl=max(dot(n,uSun),0.);
#ifndef TOWN
 if(vK.w<.5)nl=nl*.6+.4*max(dot(normalize(n+vec3(0.,.8,0.)),uSun),0.);
#endif
 float sh=texture2D(tS,vP.xz/(CELL*RING)).z;if(D<520.)sh*=shd(vP+n*.5);
 vec3 c=al*(uSunC*nl*sh+uAmb*(.55+.45*n.y)*ao+uSunC*.05*ao)+em;
 if(gls>0.){vec3 R=reflect(-V,normalize(n+jt*.03));float fr=.06+.94*pow(1.-max(dot(n,V),0.),5.);c+=gls*(airCol(vec3(R.x,abs(R.y),R.z))*fr*.8+uSunC*sh*pow(max(dot(R,uSun),0.),900.)*3.);}
 gl_FragColor=vec4(haze(c,v,vP.y),1.);}
