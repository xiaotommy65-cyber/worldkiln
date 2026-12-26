// 降落時畫一次：把太空看到的星球貼圖攤平成腳下 80 公里的地圖。MAP 是顏色，平常是 (高度公尺, 海, 城市, 焦黑)
varying vec2 vUv;uniform sampler2D tA,tB,tD;uniform vec3 uN,uE,uS;uniform float uHurt,uGlobe;uniform vec4 uSea,uLift;
void main(){vec2 m=(vUv-.5)*FC*FN;float l=length(m),r=l/uGlobe;vec3 d=normalize(uN*cos(r)+(uE*m.x+uS*m.y)*(l>0.?sin(r)/l:0.));
 vec2 u=vec2(fract(atan(d.z,-d.x)/6.2831853),1.-acos(clamp(d.y,-1.,1.))/3.14159265);
 vec3 k=uHurt>0.?textureLod(tD,vec2(u.x,1.-u.y),0.).rgb:vec3(0.);
#ifdef MAP
 vec3 c=textureLod(tA,u,0.).rgb;gl_FragColor=vec4(c,max(k.r,k.b*.6));
#else
 vec2 e=vec2(.6)/vec2(textureSize(tA,0));vec4 b=textureLod(tB,u,0.);float h=0.;
 for(int i=0;i<4;i++)h+=.25*textureLod(tA,u+e*vec2(i&1,i>>1)*2.-e,0.).a; // 貼圖的高度只有 256 階，取四點平均才不會一階一階的
 float sea=uSea.z*smoothstep(.25,.6,b.g)*(1.-smoothstep(uSea.x,uSea.y,h)),y=max(h-uSea.y,-uLift.w)*uLift.x+5.;
 y=mix(y,-46.,sea)-k.g*uLift.y;
 gl_FragColor=vec4(y,sea,smoothstep(.20,.62,max(b.r,b.b*uLift.z))*(1.-sea)*(1.-smoothstep(.02,.2,k.g)),max(k.r,k.b*.6));
#endif
}
