precision highp float;varying vec3 vO,vN,vV;uniform vec3 uC;uniform float uTime;uniform float uNr;${NOISE}
// 先算每一點的溫度，再換成顏色：熱的地方偏白、冷的地方是這顆恆星最濃的色。對流胞、磁力線紋、黑子、光斑、邊緣昏暗都只改溫度
vec3 heat(float t){return pow(uC,vec3(mix(17.,3.2,smoothstep(.0,1.05,t))))*mix(.10,1.55,t*t);}
void main(){float m=max(dot(normalize(vN),normalize(vV)),0.),T=uTime;
 if(uNr<.01){gl_FragColor=vec4(uC*(.35+.65*pow(m,.6))*4.,1.);return;}
 vec3 a=vec3(vn(vO*4.+T*.03),vn(vO*4.+9.-T*.025),vn(vO*4.+21.))-.5,w=vO+a*.30+(vec3(vn(vO*13.+T*.06),vn(vO*13.+5.),vn(vO*13.-T*.05))-.5)*.07;
 float cell=1.-abs(vn(w*30.+vec3(0.,T*.22,0.))*2.-1.),fine=1.-abs(vn(w*82.-vec3(T*.4,0.,0.))*2.-1.),big=fbm(w*3.2+vec3(T*.02,0.,-T*.015),5),str=rdg(vec3(w.x*9.,w.y*21.,w.z*9.)+a*7.+T*.02,4);
 float belt=smoothstep(.62,.38,abs(vO.y))*smoothstep(.05,.16,abs(vO.y)),sp=fbm(w*7.5+vec3(3.,0.,T*.006),4)*.72+.30*belt,pen=smoothstep(.70,.775,sp),um=smoothstep(.775,.815,sp),act=smoothstep(.55,.72,sp)*(1.-pen);
 float t=.30+.50*big+.20*cell*cell+.10*fine+.24*(str-.42);t+=act*.42*pow(str,1.5)*1.6;t=mix(t,.34+.30*str,pen*.85);t=mix(t,.05,um);t*=mix(.50,1.,pow(m,.55));
 float fil=smoothstep(.955,1.,1.-abs(vn(vO*3.1+40.+T*.006+a*.8)*2.-1.))*smoothstep(.50,.62,vn(vO*2.+3.));t*=1.-.55*fil;
 vec3 c=heat(clamp(t,0.,1.25));c+=pow(uC,vec3(9.))*pow(1.-m,4.)*.9;                         // 邊緣一圈色球層的濃色
 gl_FragColor=vec4(mix(uC*(.35+.65*pow(m,.6))*(.7+.4*big)*4.,c,uNr),1.);}
