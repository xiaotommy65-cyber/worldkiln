precision highp float;varying vec2 vUv;uniform sampler2D t;uniform vec2 uSz,uPx;uniform float uTime;
// 放大到螢幕原生解析度：平坦處用雙線性；有邊緣時沿著邊緣把取樣核拉長、跨邊緣的方向縮短，斜線才不會變成階梯
#define T(x,y) texture2D(t,b+vec2(x,y)*uPx)
void main(){vec2 pp=vUv*uSz-.5,ip=floor(pp),f=pp-ip,b=(ip+.5)*uPx;vec4 F=T(0.,0.),G=T(1.,0.),J=T(0.,1.),K=T(1.,1.);
 float lo=min(min(F.a,G.a),min(J.a,K.a)),hi=max(max(F.a,G.a),max(J.a,K.a));vec3 c=mix(mix(F.rgb,G.rgb,f.x),mix(J.rgb,K.rgb,f.x),f.y);
 if(hi-lo>.02){vec4 B=T(0.,-1.),C=T(1.,-1.),E=T(-1.,0.),H=T(2.,0.),I=T(-1.,1.),L=T(2.,1.),N=T(0.,2.),O=T(1.,2.);
  vec2 g=vec2(G.a-E.a,J.a-B.a)*(1.-f.x)*(1.-f.y)+vec2(H.a-F.a,K.a-C.a)*f.x*(1.-f.y)+vec2(K.a-I.a,N.a-F.a)*(1.-f.x)*f.y+vec2(L.a-J.a,O.a-G.a)*f.x*f.y;
  float l=length(g),k=clamp(l/(hi-lo+.02),0.,1.);k*=k;g=l>1e-4?g/l:vec2(1.,0.);vec2 z=vec2(1.+(1./max(abs(g.x),abs(g.y))-1.)*k,1.-.5*k);float lob=.5-.29*k,cut=1./lob,W=0.;vec3 s=vec3(0.);
  #define A(P,U_,V_) {vec2 o=vec2(U_,V_)-f;o=vec2(dot(o,g),dot(o,vec2(-g.y,g.x)))*z;float d=min(dot(o,o),cut),u=.4*d-1.,v=lob*d-1.;u=1.5625*u*u-.5625;v=u*v*v;s+=P.rgb*v;W+=v;}
  A(F,0.,0.)A(G,1.,0.)A(J,0.,1.)A(K,1.,1.)A(B,0.,-1.)A(C,1.,-1.)A(E,-1.,0.)A(H,2.,0.)A(I,-1.,1.)A(L,2.,1.)A(N,0.,2.)A(O,1.,2.)
  c=clamp(s/W,min(min(F.rgb,G.rgb),min(J.rgb,K.rgb)),max(max(F.rgb,G.rgb),max(J.rgb,K.rgb)));}
 c+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;gl_FragColor=vec4(c,1.);}
