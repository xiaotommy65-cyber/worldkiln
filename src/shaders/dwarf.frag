uniform vec4 uX;void main(){vec3 d=normalize(vR),c=vec3(0.);float od=dot(uO,d),al=0.,im2=max(dot(uO,uO)-od*od,0.),ts=im2<1.&&od<0.?-od-sqrt(1.-im2):1e9,im=sqrt(im2);
 vec3 e1=normalize(cross(uAx,vec3(0.,0.,1.))),e2=cross(uAx,e1);
 // 殘骸環：被潮汐扯碎的行星。細溝、塵埃、幾塊還沒散光的碎塊拖著弧形的尾巴
 float dn=dot(d,uAx),t=-dot(uO,uAx)/(abs(dn)<1e-4?1e-4:dn);if(t>0.&&t<ts){vec3 P=uO+d*t;float R=length(P);if(R>11.&&R<64.){float x=(R-11.)/53.,A=atan(dot(P,e2),dot(P,e1)),w=9./pow(R,1.5),dens=0.,cl=0.;
   for(int i=0;i<2;i++){float ph=fract(uTime/40.+float(i)*.5),a=A-w*(ph-.5)*40.;vec2 k=vec2(cos(a),sin(a));float n=fbm(vec3(k*R*.16,R*1.1+float(i)*9.),5)*.62+.38*vn(vec3(k*2.2,R*3.1));dens+=n*(1.-abs(ph*2.-1.));}
   float gr=.55+.45*vn(vec3(R*1.9,3.,1.)),gap=smoothstep(.02,.05,abs(x-.34))*smoothstep(.01,.03,abs(x-.62));dens=smoothstep(.30,.72,dens)*gr*gap*smoothstep(0.,.05,x)*smoothstep(1.,.62,x);
   for(int i=0;i<4;i++){float r0=20.+float(i)*8.7,a=A-uTime*9./pow(r0,1.5)-float(i)*2.1;a=a-6.2831853*floor(a/6.2831853);float a2=a>5.6?0.:a,tl=a>5.6?exp(-(6.2831853-a)*40.):exp(-a*2.1),z=(R-r0-sin(a2*3.)*a2*.25)/(.35+a2*.55);cl+=tl*exp(-z*z)*(.5+.8*vn(vec3(a*13.,R*2.5,float(i))));}
   float o=clamp((dens*.85+cl)*min(1./max(abs(dn),.12),3.),0.,1.);vec3 lit=mix(vec3(.66,.50,.37),vec3(.46,.54,.68),smoothstep(.1,.8,x))*(.30+1.1*pow(max(dot(d,-normalize(P)),0.),3.)+.5*exp(-x*3.))*(18./(R*.55+9.));
   c+=lit*o*(.55+.6*dens+1.1*cl);al=o*.82;}}
 // 拋出去的外殼：厚而稀薄的氣體。亮度看視線穿過殼層多長，所以中間透、靠邊緣最亮，再往外散開；外圈偏紅、內圈偏青，帶著放射狀的細絲
 for(int k=0;k<2;k++){float r=uX.x*(k==0?1.:.66),sq=k==0?.80:.62;vec3 ax=k==0?uAx:normalize(uAx+vec3(.5,-.1,.3)),o=uO/r,v=d;o+=ax*dot(o,ax)*(sq-1.);v+=ax*dot(v,ax)*(sq-1.);float a=dot(v,v),b=dot(o,v),g=b*b-a*(dot(o,o)-1.);if(g<=0.)continue;g=sqrt(g);
  vec3 pe=o-v*b/a;float bi=length(pe),fk=float(k)*7.;vec3 ur=pe/max(bi,.02);float ray=fbm(ur*4.6+fk,4),ray2=vn(ur*21.+fk),ins=dot(o,o)<1.?.55:1.;
  for(int s=0;s<2;s++){float tt=(-b+(s==0?-g:g))/a;if(tt<=0.||tt*r>ts)continue;vec3 P=o+v*tt,Q=P*1.7+(vec3(vn(P*2.6+fk),vn(P*2.6+7.),vn(P*2.6-7.))-.5)*.9;float f=fbm(Q+fk,5),z=rdg(Q*1.6+fk,5),bb=bi*(1.02+.34*f*(.5+ray)),lim=.05*smoothstep(1.,.75,bi)+smoothstep(.18,.74,bb)*smoothstep(1.,.70,bb),e=smoothstep(.22,.75,f)*(.35+1.1*z*z)*(.45+.9*ray+.35*ray2);
   c+=mix(k==0?vec3(.95,.13,.12):vec3(.06,.46,.50),k==0?vec3(1.,.50,.24):vec3(.34,.86,.78),clamp(z*1.3*(1.2-bb),0.,1.))*e*lim*(k==0?.62:.70)*ins*(1.-al);}}
 c+=vec3(.55,.75,1.15)*(exp(-im*.8)*.45+.05/(1.+im*.35))*(ts<1e8?.25:1.)*smoothstep(60.,20.,im);
 if(!(dot(c,c)<1e6))c=vec3(0.);gl_FragColor=vec4(c,al);}
