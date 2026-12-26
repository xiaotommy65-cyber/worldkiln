// 景深：畫面分成「機體」與「其他」兩層，只糊其中一層。uD：x 半徑（畫面高的幾分之幾）、y 1＝糊遠方 0＝糊機體、z 畫面長寬比
// 糊遠方時只收集不是機體的點，機體的顏色才不會暈到背景上；alpha 放機體的輪廓，合成時用
precision highp float;varying vec2 vUv;uniform sampler2D t,m;uniform vec3 uD;
void main(){float h=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),W=0.,A=0.;vec3 S=vec3(0.);vec2 k=vec2(uD.x/uD.z,uD.x);
 for(int i=0;i<22;i++){float r=sqrt((float(i)+.5)/22.),a=h+float(i)*2.39996;vec2 u=vUv+vec2(cos(a),sin(a))*r*k;float q=texture2D(m,u).r,w=uD.y>.5?1.-q:q;S+=min(texture2D(t,u).rgb,vec3(9.))*w;W+=w;A+=q;}
 if(uD.y>.5)gl_FragColor=W>.4?vec4(S/W,texture2D(m,vUv).r):vec4(texture2D(t,vUv).rgb,1.);else gl_FragColor=vec4(S,A)/22.;}
