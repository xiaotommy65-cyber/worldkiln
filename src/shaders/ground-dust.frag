varying vec2 q;varying vec4 vQ;varying vec3 vC,vP;uniform vec3 uSunC,uAmb;
void main(){float r=length(q);if(r>1.)discard;float n=texture2D(tN,q*.17+vQ.y*vec2(7.,3.)+vQ.x*.03).a*.6+texture2D(tN,q*.43+vQ.y*5.).a*.4;
 float a=smoothstep(1.,.15,r+(n-.5)*1.1*(.5+vQ.x))*vQ.w*.7;if(a<.004)discard;vec3 v=vP-cameraPosition;vec3 c=vC*(uSunC*(.30+.35*n)+uAmb*.8);a*=smoothstep(1.5,14.,length(v));gl_FragColor=vec4(haze(c,v,vP.y),a);}
