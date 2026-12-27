precision highp float;varying vec2 vUv;uniform sampler2D t,b;uniform float uBloom,uExpo,uCA,uAsp,uTime,uDim;uniform float uSharp;uniform vec2 uGrade,uPx;uniform vec3 uFlash,uHush;uniform vec4 uLens[3],uPinch,uRush,uInk,uCut;uniform vec3 uGlass;uniform sampler2D tE,tDof;uniform vec2 uDof;uniform float uAd,uOut,uMB;uniform mat4 uMV;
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
   vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)))+uGlass.z)*43758.5453);}
   void main(){vec2 uv=vUv;vec2 A=vec2(uAsp,1.);float core=1.,rim=0.,frg=0.;
    // 次元斬：畫面沿著線錯開；裂開時線的兩側碎成一片片玻璃，各自折射、各自恢復
    if(uCut.w>0.||uGlass.y>0.){vec2 T=vec2(cos(uCut.z),sin(uCut.z)),N=vec2(-T.y,T.x),d=(uv-uCut.xy)*A;float y=dot(d,N),x=dot(d,T),sg=y<0.?-1.:1.,z=abs(y);vec2 mv=T*sg*uCut.w*(.35+.65*exp(-z*3.));
     if(uGlass.y>0.){float w=.36*uGlass.y;if(z<w){float q=pow(z/w,.55);vec2 g=vec2(x*9.+z*sg*(7.+4.*sg)*(T.x*T.y>0.?-1.:1.),z/w*1.5*sg),c=floor(g),id=c;float a=9.,b=9.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 n=c+vec2(i,j),r=n+h2(n)-g;float l=abs(r.x)+abs(r.y)*.6+.5*abs(r.x+r.y);if(l<a){b=a;a=l;id=n;}else b=min(b,l);}
      vec2 k=h2(id+7.);float on=smoothstep(0.,.1,(1.-uGlass.x)*1.3-.3-k.x*.6*(.4+q))*step(q+.4*k.y,1.1),f=1.-uGlass.x;
      mv+=((k-.5)*.13+N*sg*.03*k.x)*uGlass.y*on*(.3+uGlass.x);rim=(smoothstep(.07,.0,b-a)*.8*k.x*(1.-q)*(1.-q)+.07*k.y*k.y*k.y)*on*f*f;frg=on*.0022*uGlass.y;}}
     uv+=mv/A;}
    for(int i=0;i<3;i++){vec4 L=uLens[i];if(L.w<=0.)continue;vec2 d=(uv-L.xy)*A;float r=length(d)/L.z;core*=mix(1.,smoothstep(.7,1.5,r),L.w);
      float k=smoothstep(.9,1.7,r)*exp(-r*.42)*L.w;float a=k*1.1;vec2 q=d*(1.-k*.85);q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;uv=L.xy+q/A;}
    if(uPinch.w!=0.){vec2 d=(uv-uPinch.xy)*A;float r=length(d)/uPinch.z;uv+=d/A*uPinch.w*exp(-r*r);}
    vec2 o=(uv-.5)*uCA+frg*vec2(cos(uCut.z),sin(uCut.z));vec3 c=vec3(texture2D(t,uv+o).r,texture2D(t,uv).g,texture2D(t,uv-o).b);
    // 動態模糊：鏡頭轉動加上往前衝的放射狀拉伸；艦體周圍留一圈清楚
    float bl=0.;if(uMB>0.){vec4 q=uMV*vec4(uv*2.-1.,1.,1.);vec2 v=uv-(q.xy/q.w*.5+.5)+(uv-.5)*uRush.w;vec2 e=(uv-uRush.xy)*A;v*=.55*uMB*smoothstep(uRush.z*.8,uRush.z*1.5,length(e));float l=length(v*A);v*=min(1.,.035/max(l,1e-5));l=min(l,.035);bl=smoothstep(.0012,.004,l);
     if(bl>0.){float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 s=c;for(int i=0;i<${GFX.blur||1};i++)s+=min(texture2D(t,uv-v*((float(i)+j)/${GFX.blur||1}.-.5)*2.).rgb,12.);c=mix(c,s/${GFX.blur+1}.,bl);}}
    if(uDof.x>0.){vec4 q=texture2D(tDof,uv);float s=smoothstep(.25,.75,q.a);c=mix(c,uDof.y>.5?mix(q.rgb,c,s):q.rgb+c*(1.-q.a),uDof.x);bl=max(bl,uDof.x*(uDof.y>.5?1.-s:q.a));}
    // 銳化：與四鄰平均比較，壓縮高光避免白邊
    vec3 nb=texture2D(t,uv+vec2(uPx.x,0.)).rgb+texture2D(t,uv-vec2(uPx.x,0.)).rgb+texture2D(t,uv+vec2(0.,uPx.y)).rgb+texture2D(t,uv-vec2(0.,uPx.y)).rgb;nb*=.25;c=max(c+clamp((c-nb)/(1.+nb),-.25,.25)*uSharp*(1.-bl)*(1.+c),0.);c+=texture2D(b,uv).rgb*uBloom*core+rim*vec3(.55,.8,1.15);
    c=c*uExpo*uDim*mix(1.,texture2D(tE,vec2(.5)).r,uAd);if(uHush.z>0.)c*=mix(vec3(1.),vec3(.24,.29,.38),uHush.z*smoothstep(.07,.45,length((vUv-uHush.xy)*A)));vec2 v=vUv-.5;{float q=dot(v*A,v*A);c*=1.+uFlash*1.15;c+=uFlash*(.10+.95*exp(-q*9.)+3.*max(max(uFlash.r,uFlash.g)-.55,0.));}c=agx(c)*(1.-dot(v,v)*.27);
    c=clamp((c-.42)*uGrade.x+.42,0.,1.);c=clamp(mix(vec3(dot(c,vec3(.3,.59,.11))),c,uGrade.y),0.,1.);
    // 黑白閃：攝影機被恆星等級的閃光瞬間過曝，底片只剩極黑與極白。第一張只有光源燒白、其餘全黑；第二張天空整片燒白，景物剩下黑色剪影
    if(uInk.z>.5){float r=length((vUv-uInk.xy)*A)/sqrt(min(uAsp,1.)),V=dot(texture2D(t,vUv).rgb,vec3(.3,.59,.11)),M=0.;for(int i=0;i<6;i++){float g=float(i)*1.0472+.4;M+=min(dot(texture2D(t,vUv+vec2(cos(g),sin(g))/A*.0022).rgb,vec3(.3,.59,.11)),3.);}V=min(mix(min(V,3.),M/6.,.6),M*.3);
     float burn=exp(-r*r*90.)*1.6+exp(-r*7.)*.5,g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+uInk.w)*43758.5453)-.5;
     float f=uInk.z<1.5?smoothstep(.36,.74,V*(.16+1.*exp(-r*3.4))+burn):max(1.-smoothstep(.022,.085,V),smoothstep(.35,1.05,burn));c=vec3(clamp(f+g*.05,0.,1.))*vec3(.985,.995,1.);}
    if(uOut>.5){gl_FragColor=vec4(c,dot(c,vec3(.299,.587,.114)));return;}
    c+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;gl_FragColor=vec4(c,1.);}