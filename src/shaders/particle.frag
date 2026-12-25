precision highp float;varying vec2 q;varying vec4 vC;varying float vA,vS;${NOISE}
// 省電畫質不捲動
#define CURL ${GFX.detail?1:0}
#if CURL
// 同一格雜訊順便算出坡度（x＝數值，yz＝坡度），不必為了旋度多取樣
vec3 vd(vec3 x){vec3 i=floor(x),f=fract(x),u=f*f*(3.-2.*f);vec2 g=6.*f.xy*(1.-f.xy);
 float a=mix(h31(i),h31(i+vec3(0,0,1)),u.z),b=mix(h31(i+vec3(1,0,0)),h31(i+vec3(1,0,1)),u.z),c=mix(h31(i+vec3(0,1,0)),h31(i+vec3(0,1,1)),u.z),d=mix(h31(i+vec3(1,1,0)),h31(i+vec3(1,1,1)),u.z),k=a-b-c+d;
 return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y,g*vec2(b-a+k*u.y,c-a+k*u.x));}
#endif
void main(){float r=dot(q,q),k=vC.w,f=1.-vA;if(r>1.)discard;vec3 c=vC.rgb;bool cold=c.b>c.r*2.&&c.g>c.r*1.2;
    if((k<.5||k>4.5)&&c.b>c.r*1.2){float w=1.-q.x*q.x,d=q.y*q.y,p=fwidth(q.y);w=max(.16*w*w,p*.6);float g=exp(-d/(w*w))*(1.-q.x*q.x);gl_FragColor=vec4((c*g*1.1+vec3(.9,1.,1.15)*g*g*g*f+c*(exp(-r*6.)-.0025)*.2)*mix(vec3(1.),vec3(.12,.42,1.),vA)*f,0.);return;} // 電漿碎光：中間一道細亮芯、外圍很快羽化的光點
    if(k<.5||k>3.5){float a=exp(-r*4.5)-.011;if(k<.5||k>4.5)c*=mix(vec3(1.),cold?vec3(.14,.34,.8):k<.5?vec3(1.,.32,.08):vec3(.8,.12,.02),k<.5?vA:sqrt(vA));gl_FragColor=vec4(c*a*f,0.);return;}
    if(k>2.5){float a=1.-sqrt(r);gl_FragColor=vec4(c*a*a*a*f*f,0.);return;}
    vec2 w=q; // 火與煙沿著雜訊的等高線流（旋度，不會往中間擠），越燒捲得越開
#if CURL
    vec3 l=vd(vec3(q*2.4,vS+vA*1.6));w+=vec2(l.z,-l.y)*(.1+.3*vA);float n=l.x;
#else
    float n=vn(vec3(q*1.7,vS+vA*1.6));
#endif
    n=n*.65+vn(vec3(w*4.,vS+vA*2.))*.35;float a=smoothstep(1.,.15,sqrt(r)+(n-.5)*.9)*smoothstep(1.,.75,r);
    if(k<1.5){float e=vn(vec3(w*3.1+vS,vA*3.))*.6+vn(vec3(w*7.3-vS,vA*4.))*.4,h=clamp(1.15-vA*1.25+(e-.5)*1.5-r*.35,0.,1.25);vec3 z=mix(vec3(.10,.035,.02),mix(vec3(1.05,.26,.045),vec3(1.25,.95,.62),smoothstep(.55,1.15,h)),smoothstep(.08,.55,h));if(cold)z=vec3(z.b,mix(z.g,z.r,.4),z.r);gl_FragColor=vec4(c*z*(.25+1.1*h)*a*f*.62,a*f*.62);}else{a*=f*min(vA*8.,1.)*.42;gl_FragColor=vec4(c*a,a);}}