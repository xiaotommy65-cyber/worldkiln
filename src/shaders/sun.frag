precision highp float;varying vec3 vO,vN,vV;uniform vec3 uC;uniform float uTime;uniform float uNr;${NOISE}
// 米粒組織（翻騰的對流胞）、超米粒、黑子本影與半影、光斑、臨邊昏暗
void main(){float m=max(dot(normalize(vN),normalize(vV)),0.),T=uTime;vec3 w=vO+(vec3(vn(vO*5.+T*.05),vn(vO*5.+9.-T*.04),vn(vO*5.+21.))-.5)*.16;
 float g=1.-abs(vn(w*38.+vec3(0.,T*.35,0.))*2.-1.),g2=1.-abs(vn(w*90.-vec3(T*.5,0.,0.))*2.-1.),big=fbm(w*7.+vec3(T*.05,0.,-T*.04),4);
 float belt=smoothstep(.62,.38,abs(vO.y))*smoothstep(.03,.14,abs(vO.y)),sp=fbm(vO*8.5+vec3(3.,0.,T*.008),4)*.75+.33*belt,um=smoothstep(.80,.835,sp),pen=smoothstep(.745,.79,sp);
 float fil=smoothstep(.93,1.,1.-abs(vn(vO*3.4+40.+T*.01)*2.-1.))*smoothstep(.45,.6,vn(vO*2.+3.)),fac=pow(rdg(w*6.+T*.03,4),4.)*(1.-m);
 float I=(.35+.65*pow(m,.6))*(.62+.5*big+.28*g*g+.14*g2)*(1.-.45*pen)*(1.-.62*um)*(1.-.3*fil);vec3 sc=max(pow(uC,vec3(5.2)),uC*uC*vec3(.1,.13,.2)),lim=mix(sc*vec3(1.,.6,.45),sc,pow(m,.5));gl_FragColor=vec4(mix(uC*I*4.4,lim*pow(I,1.8)*1.15,uNr)+sc*fac*mix(2.6,.35,uNr),1.);}