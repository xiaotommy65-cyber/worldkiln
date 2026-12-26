// 塵土：借特效工廠模擬好的雲（blast.webp 下半張），每一團轉不同角度，隨著年紀往後播，才有真的翻捲
varying vec2 q;varying vec4 vQ;varying vec3 vC,vP;uniform vec3 uSunC,uAmb;uniform sampler2D tBl;
void main(){float r=dot(q,q);if(r>1.)discard;float F=10.+20.*sqrt(vQ.x),i=floor(F);vec2 w=q;if(vQ.y>.5)w.x=-w.x;vec2 u=clamp(.5+w*mix(.30,.48,F/31.),.006,.994);float L=clamp(log2(max(length(dFdx(u)),length(dFdy(u)))*192.),0.,4.);
 #define PIC(n) textureLod(tBl,vec2((mod(n,8.)+u.x)/8.,1.-(4.+floor(n/8.)+u.y)/8.),L).rgb
 vec3 b=mix(PIC(i),PIC(min(i+1.,31.)),F-i);float a=b.g*smoothstep(1.,.5,r)*vQ.w*.75;if(a<.004)discard;vec3 v=vP-cameraPosition;a*=smoothstep(3.,26.,length(v));
 vec3 c=vC*(uSunC*(.10+.75*b.b*b.b+.10*q.y)+uAmb*.8);gl_FragColor=vec4(haze(c,v,vP.y),a);}
