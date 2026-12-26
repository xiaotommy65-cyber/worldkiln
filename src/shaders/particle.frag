precision highp float;varying vec2 q;varying vec4 vC;varying float vA,vS;
uniform sampler2D tB;
void main(){float r=dot(q,q),k=vC.w,f=1.-vA;if(r>1.)discard;vec3 c=vC.rgb;bool cold=c.b>c.r*2.&&c.g>c.r*1.2;
    if((k<.5||k>4.5)&&c.b>c.r*1.2){float w=1.-q.x*q.x,d=q.y*q.y,p=fwidth(q.y);w=max(.16*w*w,p*.6);float g=exp(-d/(w*w))*(1.-q.x*q.x);gl_FragColor=vec4((c*g*1.1+vec3(.9,1.,1.15)*g*g*g*f+c*(exp(-r*6.)-.0025)*.2)*mix(vec3(1.),vec3(.12,.42,1.),vA)*f,0.);return;} // 電漿碎光：中間一道細亮芯、外圍很快羽化的光點
    if(k<.5||k>3.5){float a=exp(-r*4.5)-.011;if(k<.5||k>4.5)c*=mix(vec3(1.),cold?vec3(.14,.34,.8):k<.5?vec3(1.,.32,.08):vec3(.8,.12,.02),k<.5?vA:sqrt(vA));gl_FragColor=vec4(c*a*f,0.);return;}
    if(k>2.5){float a=1.-sqrt(r);gl_FragColor=vec4(c*a*a*a*f*f,0.);return;}
    // 火與煙：特效工廠模擬好的雲（vfx.ts 的 blast），每一團轉不同角度、左右翻面，隨著年紀往後播。比當場算四層雜訊便宜，也有真的翻捲
    float F=k<1.5?3.+20.*sqrt(vA):13.+18.*vA,i=floor(F),A=vS*1.7;vec2 w=mat2(cos(A),sin(A),-sin(A),cos(A))*q;if(fract(vS*3.7)>.5)w.x=-w.x;
    vec2 u=clamp(.5+w*mix(.24,.48,F/31.),.006,.994);
    #define CELL(n) textureLod(tB,vec2((mod(n,8.)+u.x)/8.,1.-(4.+floor(n/8.)+u.y)/8.),L).rgb
    float L=clamp(log2(max(length(dFdx(u)),length(dFdy(u)))*192.),0.,4.);
    vec3 b=CELL(i);if(k>1.5)b=mix(b,CELL(min(i+1.,31.)),F-i); // 火燒得快，看不出跳格，少讀一次
    if(b.g<.01)discard;float a=b.g*smoothstep(1.,.7,r);
    if(k<1.5){float h=clamp((b.r*1.1+b.g*.55)*(1.25-1.2*vA),0.,1.25);vec3 z=mix(vec3(.10,.035,.02),mix(vec3(1.05,.26,.045),vec3(1.25,.95,.62),smoothstep(.55,1.15,h)),smoothstep(.08,.55,h));if(cold)z=vec3(z.b,mix(z.g,z.r,.4),z.r);gl_FragColor=vec4(c*z*(.2+1.5*h*h)*a*f*.8,a*f*.7);}
    else{a*=f*min(vA*8.,1.)*.48;gl_FragColor=vec4(c*(.45+3.2*b.b*b.b)*a,a);}}
