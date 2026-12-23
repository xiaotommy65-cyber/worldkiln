attribute vec4 aA,aB,aC;varying vec2 q;varying vec4 vC;varying float vA,vS;void main(){float k=aC.w,t=aA.w;vec4 m=viewMatrix*vec4(aA.xyz,1.);vec3 v=mat3(viewMatrix)*aB.xyz;
    float z=aB.w*(k<.5?1.-t*.6:k<1.5?.45+t*1.5:k<2.5?.5+t*2.3:k<3.5?1.-.25*t:1.);vec2 d=v.xy;float s=length(d);d=s>1e-4?d/s:vec2(1.,0.);
    float st=(k<.5||k>3.5)?1.+min(s*5.5,10.):1.;m.xy+=d*position.x*z*st+vec2(-d.y,d.x)*position.y*z;if(k>.5&&k<3.5)m.z+=min(z*.6,.3);
    q=position.xy;vC=aC;vA=t;vS=fract(aB.w*913.7)*40.;gl_Position=projectionMatrix*m;}