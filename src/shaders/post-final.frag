precision highp float;varying vec2 vUv;uniform sampler2D t,b;uniform float uBloom,uExpo,uCA,uAsp,uTime,uDim;uniform float uSharp;uniform vec2 uGrade,uPx;uniform vec3 uFlash,uHush;uniform vec4 uLens[3],uPinch,uRush,uInk;uniform sampler2D tE;uniform float uAd,uOut,uMB;uniform mat4 uMV;
   // AgX 色調曲線（Troy Sobotka 的作法、Benjamin Wrensch 的多項式近似）：越亮的顏色越往暖白走，不會卡在螢光色。
   // 輸出已經含螢幕的 gamma，後面不能再做一次 pow(1/2.2)。AGX＝曝光、對比次方、飽和，對著舊曲線的中間調與黑位配出來的；第四個把亮的紅推向金色，否則熔岩、太陽、火焰會變成粉紅
   
#if ${GFX.real}
   const vec4 AGX=vec4(1.5,1.62,1.22,.1); // 極致畫質：像底片，黑得下去、顏色不過頭
#else
   const vec4 AGX=vec4(1.6,1.5,1.35,.1);
#endif

   vec3 agx(vec3 c){c.g+=AGX.w*max(c.r-max(c.g,c.b),0.)*smoothstep(.2,1.6,c.r);
    c=mat3(.842479,.0423282,.0423757,.0784336,.8784686,.0784336,.0792237,.0791661,.879143)*(c*AGX.x);c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);
    vec3 a=c*c,b=a*a;c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;c=pow(max(c,0.),vec3(AGX.y));c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,AGX.z);
    return clamp(mat3(1.196879,-.0528969,-.0529716,-.0980209,1.151903,-.0980435,-.0990297,-.0989612,1.151074)*c,0.,1.);}
   void main(){vec2 uv=vUv;vec2 A=vec2(uAsp,1.);float core=1.;
    for(int i=0;i<3;i++){vec4 L=uLens[i];if(L.w<=0.)continue;vec2 d=(uv-L.xy)*A;float r=length(d)/L.z;core*=mix(1.,smoothstep(.7,1.5,r),L.w);
      float k=smoothstep(.9,1.7,r)*exp(-r*.42)*L.w;float a=k*1.1;vec2 q=d*(1.-k*.85);q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;uv=L.xy+q/A;}
    if(uPinch.w!=0.){vec2 d=(uv-uPinch.xy)*A;float r=length(d)/uPinch.z;uv+=d/A*uPinch.w*exp(-r*r);}
    vec2 o=(uv-.5)*uCA;vec3 c=vec3(texture2D(t,uv+o).r,texture2D(t,uv).g,texture2D(t,uv-o).b);
    // 動態模糊：鏡頭轉動加上往前衝的放射狀拉伸；艦體周圍留一圈清楚
    float bl=0.;if(uMB>0.){vec4 q=uMV*vec4(uv*2.-1.,1.,1.);vec2 v=uv-(q.xy/q.w*.5+.5)+(uv-.5)*uRush.w;vec2 e=(uv-uRush.xy)*A;v*=.55*uMB*smoothstep(uRush.z*.8,uRush.z*1.5,length(e));float l=length(v*A);v*=min(1.,.035/max(l,1e-5));l=min(l,.035);bl=smoothstep(.0012,.004,l);
     if(bl>0.){float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 s=c;for(int i=0;i<${GFX.blur||1};i++)s+=min(texture2D(t,uv-v*((float(i)+j)/${GFX.blur||1}.-.5)*2.).rgb,12.);c=mix(c,s/${GFX.blur+1}.,bl);}}
    // 銳化：與四鄰平均比較，壓縮高光避免白邊
    vec3 nb=texture2D(t,uv+vec2(uPx.x,0.)).rgb+texture2D(t,uv-vec2(uPx.x,0.)).rgb+texture2D(t,uv+vec2(0.,uPx.y)).rgb+texture2D(t,uv-vec2(0.,uPx.y)).rgb;nb*=.25;c=max(c+clamp((c-nb)/(1.+nb),-.25,.25)*uSharp*(1.-bl)*(1.+c),0.);c+=texture2D(b,uv).rgb*uBloom*core;
    c=c*uExpo*uDim*mix(1.,texture2D(tE,vec2(.5)).r,uAd);if(uHush.z>0.)c*=mix(vec3(1.),vec3(.24,.29,.38),uHush.z*smoothstep(.07,.45,length((vUv-uHush.xy)*A)));vec2 v=vUv-.5;{float q=dot(v*A,v*A);c*=1.+uFlash*1.15;c+=uFlash*(.10+.95*exp(-q*9.)+3.*max(max(uFlash.r,uFlash.g)-.55,0.));}c=agx(c)*(1.-dot(v,v)*.27);
    c=clamp((c-.42)*uGrade.x+.42,0.,1.);c=clamp(mix(vec3(dot(c,vec3(.3,.59,.11))),c,uGrade.y),0.,1.);
    // 黑白閃：整張變成墨線稿，集中線指著命中點。第一格黑底白線；第二格白底黑線，中間留電漿的青紫
    if(uInk.z>.5){vec2 d=(vUv-uInk.xy)*A;float r=length(d),g=atan(d.y,d.x)/6.2831853+.5,ln=0.;
     for(int i=0;i<2;i++){float N=i==0?74.:178.,x=g*N,j=mod(floor(x),N),h=fract(sin(j*12.9898+uInk.w+float(i)*7.)*43758.5453),q=fract(h*17.31),w=.5*smoothstep(.22+.5*q,1.25,r)*(i==0?1.:.8);if(h>.42)ln=max(ln,smoothstep(w,w-.09,abs(fract(x)-.5))*step(.02,w));}
     // 墨線：和附近的平均亮度比，亮的留白、暗的塗黑，才會是線稿而不是一大片白
     float V=dot(texture2D(t,vUv).rgb,vec3(.3,.59,.11)),M=0.;for(int i=0;i<8;i++){float q=float(i)*.7854+.3;M+=min(dot(texture2D(t,vUv+vec2(cos(q),sin(q))/A*(i%2==0?.022:.011)).rgb,vec3(.3,.59,.11)),4.);}M*=.125;
     float dr=smoothstep(1.04,1.16,V/(M+.012))*smoothstep(.02,.07,V)+smoothstep(1.3,1.7,V),R=.07;
     for(int i=0;i<2;i++){float N=i==0?31.:53.,x=g*N,j=mod(floor(x),N),h=fract(sin(j*78.233+uInk.w*3.+float(i))*43758.5453);R=max(R,.07+(i==0?.26:.15)*h*h*(1.-abs(fract(x)*2.-1.)));}
     float inkv=clamp(max(max(dr,ln),smoothstep(R,R*.9,r)),0.,1.);
     if(uInk.z<1.5)c=vec3(inkv);else{c=vec3(1.-inkv);c=mix(c,vec3(.42,.22,1.),smoothstep(R*1.75,R*1.62,r));c=mix(c,vec3(.08,.88,1.),smoothstep(R*1.2,R*1.1,r));c=mix(c,vec3(1.),smoothstep(R*.62,R*.54,r));}}
    if(uOut>.5){gl_FragColor=vec4(c,dot(c,vec3(.299,.587,.114)));return;}
    c+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;gl_FragColor=vec4(c,1.);}