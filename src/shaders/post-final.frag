precision highp float;varying vec2 vUv;uniform sampler2D t,b;uniform float uBloom,uExpo,uCA,uAsp,uTime,uDim;uniform float uSharp;uniform vec2 uGrade,uPx;uniform vec3 uFlash;uniform vec4 uLens[3],uPinch;
   vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
   void main(){vec2 uv=vUv;vec2 A=vec2(uAsp,1.);float core=1.;
    for(int i=0;i<3;i++){vec4 L=uLens[i];if(L.w<=0.)continue;vec2 d=(uv-L.xy)*A;float r=length(d)/L.z;core*=mix(1.,smoothstep(.7,1.5,r),L.w);
      float k=smoothstep(.9,1.7,r)*exp(-r*.42)*L.w;float a=k*1.1;vec2 q=d*(1.-k*.85);q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;uv=L.xy+q/A;}
    if(uPinch.w!=0.){vec2 d=(uv-uPinch.xy)*A;float r=length(d)/uPinch.z;uv+=d/A*uPinch.w*exp(-r*r);}
    vec2 o=(uv-.5)*uCA;vec3 c=vec3(texture2D(t,uv+o).r,texture2D(t,uv).g,texture2D(t,uv-o).b);
    // 銳化：與四鄰平均比較，壓縮高光避免白邊
    vec3 nb=texture2D(t,uv+vec2(uPx.x,0.)).rgb+texture2D(t,uv-vec2(uPx.x,0.)).rgb+texture2D(t,uv+vec2(0.,uPx.y)).rgb+texture2D(t,uv-vec2(0.,uPx.y)).rgb;nb*=.25;c=max(c+clamp((c-nb)/(1.+nb),-.25,.25)*uSharp*(1.+c),0.);c+=texture2D(b,uv).rgb*uBloom*core;
    c=c*uExpo*uDim+uFlash;c=aces(c*.92);vec2 v=vUv-.5;c*=1.-dot(v,v)*.55;c=pow(c,vec3(1./2.2));
    c=clamp((c-.42)*uGrade.x+.42,0.,1.);c=clamp(mix(vec3(dot(c,vec3(.3,.59,.11))),c,uGrade.y),0.,1.);
    c+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;gl_FragColor=vec4(c,1.);}