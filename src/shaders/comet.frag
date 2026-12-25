precision highp float;varying vec3 vS;varying float vK,vF,vW;uniform vec3 uIon,uDust;uniform float uTime,uK,uSeed;${NOISE}
void main(){vec3 c,v=vS;if(vK>.5)v.y/=vW;float y=v.y*v.y; // 寬度一路變，除回來紋路才不會一節一節的

 if(vK<.5){float r=length(vS.xy);if(r>1.)discard;float s=r/vS.z;c=uDust*(exp(-r*r*26.)*1.6*vS.z+exp(-r*5.)*.55)*(1.-r)+uIon*exp(-r*3.2)*.22*(1.-r)+exp(-r*r*(s>r?42.:90.))*vec3(.9);}
 else if(vK<1.5){float n=fbm(vec3(v.y*5.+uSeed,v.x*5.-uTime*.05,uSeed),4),k=fbm(vec3(v.y*17.,v.x*2.2-uTime*.03,uSeed+9.),3);c=uIon*(exp(-y*30.)*.5+exp(-y*4.)*.55*smoothstep(.30,.72,n*.5+k*.5)*1.9)*pow(1.-vS.x,1.5)*(1.-y)*.62;}
 else{float k=vn(vec3(v.y*9.+v.x*4.,v.x*3.,uSeed)),n=fbm(vec3(v.y*2.+uSeed,v.x*4.-uTime*.01,2.),3);c=uDust*exp(-y*3.2)*(1.-y)*pow(1.-vS.x,1.9)*(.30+.34*n+.22*k*smoothstep(.1,.6,vS.x));}
 gl_FragColor=vec4(c*vF*uK,1.);}
