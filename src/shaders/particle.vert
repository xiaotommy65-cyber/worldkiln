attribute vec4 aA,aB,aC;varying vec2 q;varying vec4 vC;varying float vA,vS;void main(){float k=aC.w,t=aA.w;vec4 m=viewMatrix*vec4(aA.xyz,1.);vec3 v=mat3(viewMatrix)*aB.xyz;
    float z=aB.w*(k<.5?1.-t*.6:k<1.5?.45+t*1.5:k<2.5?.5+t*2.3:k<3.5?1.-.25*t:1.);float D=max(-m.z,1e-4);z=min(z,D*(k<.5||k>3.5?.012:k<2.5?.16:.5));vec2 d=v.xy; // 離鏡頭太近的粒子限制在畫面上的大小，低空開火才不會被火花淹沒
    float s=length(d);d=s>1e-4?d/s:vec2(1.,0.);
    float st=(k<.5||k>3.5)?1.+min(s*5.5,10.)*smoothstep(.02,.5,D+.12):1.;m.xy+=d*position.x*z*st+vec2(-d.y,d.x)*position.y*z;if(k>.5&&k<3.5)m.z+=min(z*.6,.3);
    q=position.xy;vC=aC;if(k<2.5)vC.rgb*=smoothstep(.015,.14,D);vA=t;vS=fract(aB.w*913.7)*40.;gl_Position=projectionMatrix*m;}