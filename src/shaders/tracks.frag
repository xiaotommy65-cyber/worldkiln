precision highp float;varying vec2 q,vS;varying vec3 vC;varying float vD,vK;uniform float uTime;
void main(){if(vK>.5){float r=length(q);if(r>1.)discard;float b=vK-1.,e=max(r-vD,0.)/(1.-vD);
  gl_FragColor=vec4(vC*mix(exp(-r*r*5.)-.0067,.34*exp(-e*4.5)*(1.-e)*smoothstep(-.25,.6,dot(q/max(r,1e-3),vS)),b),1.);return;}
 float p=fract(vD*1.9099-uTime*.12),g=smoothstep(.86,1.,p)*smoothstep(1.,.985,p);gl_FragColor=vec4(vC*exp(-q.y*q.y*3.5)*(1.+1.6*g),1.);}
