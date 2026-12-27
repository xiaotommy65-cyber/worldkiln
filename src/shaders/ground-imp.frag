// 把一棵樹從側面拍成一張小圖，給遠處的替身用：r 明暗、gb 朝哪（左右、上下）、a 有沒有東西
varying vec2 vUv;varying vec3 vN,vL;varying float vT;uniform sampler2D tLf;
void main(){float k;vec3 n=normalize(vN);if(vT>.5)k=.35;else{vec4 t=texture2D(tLf,vUv);if(t.a<.42)discard;k=.12+1.75*t.r;
#if TREE==1
 k*=.75;if(!gl_FrontFacing)n*=vec3(-1.,1.,-1.);
#else
 k*=.80*clamp(.25+length(vL-vec3(0.,.5,0.))*1.6,.3,1.)*1.15;
#endif
 }gl_FragColor=vec4(k*.5,n.xy*.5+.5,1.);}
