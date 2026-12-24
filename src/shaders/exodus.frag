varying vec2 vQ;varying vec4 vK;varying float vH,vA;uniform vec3 uSunC;uniform float uT;${NOISE}
// 尾煙側對鏡頭時是極細的三角形，抗鋸齒會在三角形外面取樣，內插值可能衝到幾百：進來先全部夾住，否則會算出上萬的亮度
void main(){vec4 K=clamp(vK,0.,1.);float A=clamp(vA,0.,1.),H=clamp(vH,0.,9.);if(A<=0.)discard;float ev=K.w;
 if(K.z>.5){float d=length(vQ),c=exp(-d*d*13.)+.10*exp(-d*d*3.);c*=1.-smoothstep(.75,1.,d);vec3 k=mix(vec3(2.3,2.,1.5),vec3(3.3,2.3,1.35)*(.85+.15*sin(uT*31.+K.y*90.)),ev);gl_FragColor=vec4(k*c*A,0.);return;}
 float x=clamp(vQ.x,0.,1.),y=clamp(vQ.y,-1.,1.),n=ev>.5?vn(vec3(x*x*26.+K.y*50.,y*1.6,K.y*9.)):.6,b=(1.-y*y);b*=b;
 // 越高空氣越薄，尾煙散得越淡
 float a=ev>.5?(.42+.58*n)*pow(1.-x,1.05)*exp(-H*1.7):.20*(1.-x);a*=b*A;
 vec3 c=uSunC*(.045+.80*K.x)*mix(vec3(.80,.86,.95),vec3(1.),n)+vec3(.010,.014,.022);
 float f=ev*exp(-x*17.)*b*A;gl_FragColor=vec4(c*a+vec3(3.4,1.35,.38)*f+(1.-ev)*vec3(.95,.72,.42)*a*(1.-.7*K.x),a);}
