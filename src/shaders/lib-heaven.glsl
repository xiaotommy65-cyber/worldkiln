// 天空怎麼上色：底圖一格約三分之一度，直接放大會糊，所以先照細節圖把它推歪，再乘上細細的明暗、撒上星點。空的地方接近黑，但留一點很淡的星塵（uDeep 越大越黑）
uniform samplerCube tK;uniform float uDeep;
vec3 deep(vec3 c){float l=dot(c,vec3(.3,.5,.2));return mix(vec3(l),c,mix(.52,1.15,max(smoothstep(.03,.16,l),clamp((c.r-c.b)*2.5/(l+.004),0.,1.))))*smoothstep(-.025,.03+.09*uDeep,l)*(.7+1.05*smoothstep(.04,.4,l));}
vec2 skyUv(vec3 n){return vec2(atan(n.z,-n.x)/6.2831853,1.-acos(clamp(n.y,-1.,1.))/3.14159265);}
vec3 heaven(vec3 n,sampler2D t0,sampler2D t1,float k){vec4 D=textureCube(tK,n);vec2 e=D.gb-.5;vec2 u=skyUv(normalize(n+vec3(e.x,e.y,-e.x-e.y)*.026));vec4 S=mix(texture2D(t0,u),texture2D(t1,u),k);
 float l=dot(S.rgb,vec3(.3,.5,.2)),h=smoothstep(.0,.22,S.a),v=1.-S.a;return mix(deep(S.rgb)*(.18+1.9*D.a*D.a+.5*D.a)+vec3(.0032,.0046,.0078)*max(2.-uDeep,0.)*(.3+1.8*D.a*D.a),S.rgb*(.42+1.7*D.a*D.a+.4*D.a),h)+vec3(.82,.91,1.)*D.r*(.012+2.4*l*l+.4*l)*v;}
