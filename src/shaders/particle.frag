precision highp float;varying vec2 q;varying vec4 vC;varying float vA,vS;${NOISE}void main(){float r=dot(q,q),k=vC.w,f=1.-vA;if(r>1.)discard;vec3 c=vC.rgb;
    if(k<.5||k>3.5){float a=exp(-r*4.5)-.011;if(k<.5)c*=mix(vec3(1.),vec3(1.,.32,.08),vA);gl_FragColor=vec4(c*a*f,0.);return;}
    if(k>2.5){float a=1.-sqrt(r);gl_FragColor=vec4(c*a*a*a*f*f,0.);return;}
    float n=vn(vec3(q*1.7,vS+vA*1.6))*.65+vn(vec3(q*4.,vS+vA*2.))*.35,a=smoothstep(1.,.15,sqrt(r)+(n-.5)*.9)*smoothstep(1.,.75,r);
    if(k<1.5)gl_FragColor=vec4(c*mix(vec3(1.),vec3(.9,.28,.06),smoothstep(0.,.7,vA))*a*f*f*.62,a*f*.45);else{a*=f*min(vA*8.,1.)*.42;gl_FragColor=vec4(c*a,a);}}