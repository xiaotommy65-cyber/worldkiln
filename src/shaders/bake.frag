precision highp float;varying vec2 vUv;uniform int uType,uPass;uniform vec3 uSeed,uTint;uniform float uVar;
${NOISE}
vec3 dirOf(vec2 u){float t=3.14159265*(1.-u.y),p=u.x*6.2831853;return vec3(-cos(p)*sin(t),cos(t),sin(p)*sin(t));}
float edge(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),r=g+h33(i+g)-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}
 return sqrt(b)-sqrt(a);}
float crackle(vec3 p){vec3 w=vec3(vn(p*5.),vn(p*5.+9.),vn(p*5.-9.))-.5;
 return clamp(min(edge(p*4.2+w*.9)*1.5,edge(p*11.+w*1.6)*1.7+.07),0.,1.);}
float crat(vec3 p,float s,float dn){vec3 x=p*s,i=floor(x),f=x-i;float h=0.; // 隕石坑：盆地＋坑緣
 for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){vec3 g=vec3(a,b,c),k=h33(i+g+uSeed*1.7);if(fract(k.x*91.7)>dn)continue;float R=.16+.34*k.y*k.y,d=length(g+.2+.6*k-f)/R;if(d>1.9)continue;
  h+=d<1.?(d*d-1.)*.75*R+.3*R*smoothstep(.6,1.,d):.3*R*exp((1.-d)*5.);}return h;}
void main(){
 vec3 p=dirOf(vUv),q=p*1.55+uSeed;float lat=abs(p.y);
 vec3 w=vec3(fbm(q*1.3,4),fbm(q*1.3+7.7,4),fbm(q*1.3-5.1,4))-.5;
 if(uPass==2){ // 雲：把取樣點繞幾個氣旋中心旋轉
  vec3 c=p;for(int i=0;i<6;i++){vec3 a=normalize(h33(uSeed+float(i)*3.7)-.5);float d=1.-dot(c,a);
   float t=(i%2==0?1.:-1.)*2.6*exp(-d*70.);c=c*cos(t)+cross(a,c)*sin(t)+a*dot(a,c)*(1.-cos(t));}
  vec3 u=vec3(c.x,c.y*1.9,c.z)*2.1+uSeed*2.;vec3 k=vec3(fbm(u,4),fbm(u+5.,4),fbm(u-5.,4))-.5;
  float v=fbm(u*1.4+k*2.2,8),m=fbm(c*1.7+uSeed,3);
  gl_FragColor=vec4(smoothstep(.49,.8,v+(m-.5)*.5),fbm(u*6.+k,5),0.,1.);return;}
 float c=fbm(q+w*1.5,8)+(uType==0?uVar*.05:0.),ck=crackle(p+uSeed);vec3 al;float h,wat=0.,pop=0.,city=0.;
 float clus=smoothstep(.5,.68,fbm(p*5.5+uSeed*2.,4)),pts=pow(vn(p*170.),5.)*2.4+pow(vn(p*90.+5.),7.)*2.;
 float road=smoothstep(.72,.95,rdg(p*13.+w*2.,3));
 if(uType==0){
  float land=smoothstep(.498,.508,c),e=max(c-.5,0.)*4.,mt=rdg(q*2.6+w,7),mo=fbm(q*2.3+30.,5);
  float dry=smoothstep(.47,.6,mo+.12-abs(lat-.38)*.8),ice=smoothstep(.79,.83,lat+(fbm(p*6.,5)-.5)*.22);
  vec3 sea=mix(vec3(.004,.022,.055),vec3(.012,.125,.15),pow(smoothstep(.36,.5,c),3.));
  vec3 g=mix(vec3(.028,.075,.03),vec3(.11,.125,.04),fbm(p*22.,4));
  vec3 l=mix(g,vec3(.40,.25,.12)*(.75+.5*fbm(p*16.,4)),dry);l=mix(l,vec3(.2,.155,.12),smoothstep(.35,.7,mt*e*1.7));
  l=mix(l,vec3(.78,.83,.87),smoothstep(.75,.95,mt*(.5+e)+lat*.35));l*=.72+.5*fbm(p*50.,4);
  al=mix(sea,l,land);al=mix(al,vec3(.76,.85,.9)*(.85+.2*fbm(p*30.,3)),ice);
  h=mix(.3,.36+e*.5+mt*e*.55,land);h=mix(h,.42+.05*fbm(p*20.,4),ice);wat=(1.-land)*(1.-ice);
  float liv=land*(1.-ice)*(1.-dry*.75)*exp(-e*1.1);pop=liv*(.05+clus);city=liv*(clus*(pts+road*.5)+pts*.10);
 }else if(uType==1){
  float mt=rdg(q*3.+w,7),sea=1.-smoothstep(.435,.45,c);float riv=1.-smoothstep(.02,.14,ck+(mt-.4)*.3);
  al=mix(vec3(.032,.024,.024),vec3(.15,.045,.024),smoothstep(.4,.7,fbm(q*2.4+9.,6)));al=mix(al,vec3(.2,.15,.12),smoothstep(.6,.9,mt)*.6);
  al*=.6+.7*fbm(p*42.,4);wat=max(sea*(.55+.45*smoothstep(.12,.0,ck)),riv*.75*smoothstep(.62,.45,c));
  h=.3+(c-.43)*1.1*(1.-sea)+mt*.28*(1.-sea);
  float liv=(1.-sea)*(1.-riv)*smoothstep(.5,.75,c);pop=liv*(.05+clus);city=liv*clus*(pts*1.2+road*.4);
 }else if(uType==2){
  float mt=rdg(q*2.4+w*2.,7),f=fbm(q*2.+w*2.,7);
  al=mix(vec3(.18,.36,.47),vec3(.72,.82,.86),smoothstep(.36,.62,f));al=mix(al,vec3(.33,.22,.2),smoothstep(.72,.92,rdg(q*1.7+w*2.6,5))*.55);
  al=mix(al,vec3(.05,.2,.29),(1.-smoothstep(.0,.09,ck))*.6);al*=.5+.24*fbm(p*36.,4);wat=(1.-smoothstep(.38,.44,f))*.8;
  h=.3+f*.35+mt*.25-(1.-smoothstep(0.,.1,ck))*.09;
  float liv=smoothstep(.75,.35,lat)*smoothstep(.42,.55,f);pop=liv*(.05+clus);city=liv*clus*(pts*1.3+road*.45);
 }else if(uType==3){ // 荒岩：熔岩平原、多尺度隕石坑
  float f=fbm(q*1.7+w*2.,7),m=smoothstep(.5,.62,fbm(q*.9+11.,4)),k=crat(p,3.,.55)+crat(p,7.,.6)*.5+crat(p,16.,.7)*.25+crat(p,34.,.7)*.12;
  al=mix(vec3(.21,.175,.15),vec3(.07,.065,.068),m)*(.55+.8*f);al*=1.+clamp(k*2.2,-.55,.8);al=mix(al,vec3(.34,.29,.24),smoothstep(.62,.85,rdg(q*2.+w,6))*.4);al*=.72+.45*fbm(p*50.,4);
  h=clamp(.42+f*.2+k*.75,0.,1.);float liv=(1.-m*.6)*smoothstep(.55,.7,fbm(q*2.+3.,4));pop=liv*(.02+clus);city=liv*clus*pts*.5;
 }else{ // 氣態巨行星：剪切帶狀雲與風暴
  float t=p.y+(fbm(vec3(p.x,p.y*3.,p.z)*2.2+uSeed,5)-.5)*.15,b1=fbm(vec3(t*7.,uSeed.x,1.),4),b2=fbm(vec3(t*24.,uSeed.y,2.),3),sw=fbm(vec3(p.x*3.,t*26.,p.z*3.)+w*3.+uSeed,6);
  vec3 pa=.5+.5*cos(6.2832*(uSeed.z*.17+vec3(0.,.1,.22)));al=mix(vec3(.27,.14,.07),vec3(.62,.49,.35),smoothstep(.32,.68,b1));al=mix(al,vec3(.74,.67,.56),smoothstep(.5,.72,b2)*.6);al*=mix(vec3(1.),pa*1.2+.3,.55);al*=.62+.75*sw;
  for(int i=0;i<5;i++){vec3 k=h33(uSeed+float(i)*5.1),a=k-.5;a.y*=.7;a=normalize(a);vec3 d=p-a;float r=length(vec3(d.x,d.y*2.1,d.z))/(.05+.13*k.z*k.z);al=mix(al,mix(vec3(.66,.31,.17),vec3(.8,.74,.64),step(.6,k.x))*(.7+.45*sin(r*14.+sw*9.)),smoothstep(1.,.55,r)*.75);al*=1.-.3*exp(-pow((r-1.05)*6.,2.));}
  h=.3;pop=.02+clus*smoothstep(.45,.6,b1);city=pop*pts*.35;
 }
 if(uPass==0)gl_FragColor=vec4(sqrt(clamp(al*uTint,0.,1.)),clamp(h+(h31(vec3(gl_FragCoord.xy,7.))-.5)/255.,0.,1.));
 else if(uPass==1)gl_FragColor=vec4(min(city,1.),wat,min(pop,1.),ck);
 else gl_FragColor=vec4(clamp((fbm(p*15.,4)-.5)*1.7+.5,0.,1.),rdg(p*18.,3),min(pop,1.),1.);
}