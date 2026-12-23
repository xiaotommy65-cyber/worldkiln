precision highp float;varying vec3 vO,vN,vV;uniform vec3 uC;uniform float uTime,uNr,uFl;uniform int uK;${NOISE}
// 先算每一點的溫度，再換成顏色：熱的地方偏白、冷的地方是這顆恆星最濃的色。對流胞、磁力線紋、黑子、光斑、邊緣昏暗都只改溫度
vec3 heat(float t){return pow(uC,vec3(mix(17.,3.2,smoothstep(.0,1.05,t))*mix(1.,.34,smoothstep(0.,.25,uC.b-uC.r))))*mix(.10,1.55,t*t);}
// 紅巨星的對流胞：每一胞都比太陽大，中央湧上來、邊緣沉下去。x 離胞心多近，y 離胞壁多近，z 這一胞的冷熱
vec3 cell(vec3 p,float T){vec3 i=floor(p),f=p-i;float a=9.,b=9.,k=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),h=h33(i+g+.5),r=g+.5+.38*sin(T*(.6+h.z)+h*6.28)-f;float d=dot(r,r);if(d<a){b=a;a=d;k=h.x;}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b)-sqrt(a),k);}
void main(){float m=max(dot(normalize(vN),normalize(vV)),0.),T=uTime;
 if(uNr<.01){gl_FragColor=vec4(uC*(.35+.65*pow(m,.6))*4.,1.);return;}
 if(uK==1){vec3 w=vO+(vec3(vn(vO*3.+T*.02),vn(vO*3.+9.-T*.017),vn(vO*3.+21.))-.5)*.34+(vec3(vn(vO*9.),vn(vO*9.+5.),vn(vO*9.-5.))-.5)*.09;
  vec3 c1=cell(w*2.3,T*.045),c2=cell(w*7.5+4.,T*.10);float wall=smoothstep(.0,.26,c1.y),up=smoothstep(.75,.05,c1.x)*wall,big=fbm(vO*1.3+vec3(0.,T*.004,7.),4),fil=rdg(w*6.+T*.01,5);
  float t=.10+.46*up*(.35+.9*c1.z)+.62*(big-.36);t*=mix(.36,1.,wall);t+=(.17*smoothstep(.55,.0,c2.x)-.07*smoothstep(.30,.0,c2.y))*(.35+up)+.20*(fil-.42)+.20*(rdg(w*19.-T*.02,4)-.42)+.10*(vn(w*70.)-.5);t=clamp(t,0.,1.2)*mix(.30,1.,pow(m,.75));
  vec3 c=mix(vec3(.085,.007,.002),vec3(.62,.085,.016),smoothstep(0.,.42,t));c=mix(c,vec3(1.35,.42,.085),smoothstep(.34,.80,t));c=mix(c,vec3(2.1,1.15,.46),smoothstep(.78,1.15,t));c+=vec3(.55,.06,.014)*pow(1.-m,2.2)*(.4+.9*fil);
  gl_FragColor=vec4(mix(uC*(.35+.65*pow(m,.6))*3.,c,uNr),1.);return;}
 if(uK==2){float b=fbm(vO*2.6+vec3(0.,T*.03,0.),4),g=1.-abs(vn(vO*26.+T*.15)*2.-1.);vec3 c=mix(vec3(.10,.24,.80),vec3(.86,1.12,1.60),clamp(pow(m,.7)*(.42+.48*smoothstep(.25,.72,b)*(.45+.55*g)+.22*g),0.,1.))*mix(.22,.55,pow(m,.6));gl_FragColor=vec4(mix(uC*4.,c,uNr),1.);return;}
 if(uK==3){vec3 w=vO+(vec3(vn(vO*5.),vn(vO*5.+9.),vn(vO*5.-9.))-.5)*.4;vec3 e=cell(w*2.7,0.),e2=cell(w*7.,0.);float ck=smoothstep(.10,.0,e.y)+.55*smoothstep(.09,.0,e2.y),pl=fbm(w*9.,4),p=.55+.45*sin(T*1.7+e.z*6.28);
  vec3 c=mix(vec3(.035,.075,.062),vec3(.17,.30,.24),pl)*(.25+.75*m)*(.7+.6*e.z);c+=mix(vec3(.55,1.75,1.05),vec3(3.2,.75,.62),clamp(uFl,0.,1.))*ck*(.35+.5*p+1.3*uFl);float cap=smoothstep(.80,.97,abs(vO.y));c+=vec3(.5,.95,.7)*cap*(.7+.6*pl);c+=vec3(.25,.8,.5)*pow(1.-m,3.);
  gl_FragColor=vec4(mix(uC*4.,c,uNr),1.);return;}
 vec3 a=vec3(vn(vO*4.+T*.03),vn(vO*4.+9.-T*.025),vn(vO*4.+21.))-.5,w=vO+a*.30+(vec3(vn(vO*13.+T*.06),vn(vO*13.+5.),vn(vO*13.-T*.05))-.5)*.07;
 float cell=1.-abs(vn(w*30.+vec3(0.,T*.22,0.))*2.-1.),fine=1.-abs(vn(w*82.-vec3(T*.4,0.,0.))*2.-1.),big=fbm(w*3.2+vec3(T*.02,0.,-T*.015),5),str=rdg(vec3(w.x*9.,w.y*21.,w.z*9.)+a*7.+T*.02,4);
 float belt=smoothstep(.62,.38,abs(vO.y))*smoothstep(.05,.16,abs(vO.y)),sp=fbm(w*7.5+vec3(3.,0.,T*.006),4)*.72+.30*belt,pen=smoothstep(.70,.775,sp),um=smoothstep(.775,.815,sp),act=smoothstep(.55,.72,sp)*(1.-pen);
 float t=.30+.50*big+.20*cell*cell+.10*fine+.24*(str-.42);t+=act*.42*pow(str,1.5)*1.6;t=mix(t,.34+.30*str,pen*.85);t=mix(t,.05,um);t*=mix(.50,1.,pow(m,.55));
 float fil=smoothstep(.955,1.,1.-abs(vn(vO*3.1+40.+T*.006+a*.8)*2.-1.))*smoothstep(.50,.62,vn(vO*2.+3.));t*=1.-.55*fil;
 vec3 c=heat(clamp(t,0.,1.25));c+=pow(uC,vec3(9.))*pow(1.-m,4.)*.9;                         // 邊緣一圈色球層的濃色
 gl_FragColor=vec4(mix(uC*(.35+.65*pow(m,.6))*(.7+.4*big)*4.,c,uNr),1.);}
