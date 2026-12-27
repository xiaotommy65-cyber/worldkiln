varying vec3 vP;varying float vB,vF;uniform sampler2D tC,tS;uniform vec3 uSunC,uAmb,uRock,uSand,uDeep,uShoal,uHot,uLeaf;uniform vec4 uMix;uniform float uLot,uShade;
uniform sampler2DArray tM,tMc;uniform vec4 uSkin,uTree;uniform float uGls;
float ggx(float nh,float a){float d=nh*nh*(a*a-1.)+1.;return a*a/(d*d);}
// 地表材質（ground-mat.frag）：24 公尺一張，再用 131 公尺轉個方向疊一次，才看不出重複。xy 坡度 z 高低 w 深淺
vec4 stuff(float l,vec2 q,vec2 dx,vec2 dy,float fine){const mat2 R=mat2(.8,.6,-.6,.8);vec4 b=textureGrad(tM,vec3(R*q/131.,l),R*dx/131.,R*dy/131.);b.xy=(b.xy-.5)*R;
 if(fine<=0.)return vec4(b.xy*.8,b.zw);vec4 a=textureGrad(tM,vec3(q/24.,l),dx/24.,dy/24.);a.xy-=.5;return vec4(a.xy*fine+b.xy*.7,mix(b.z,a.z*.65+b.z*.35,fine),mix(b.w,a.w*(.42+b.w*1.16),fine));}
// 同一處的色偏與粗糙度：深淺 w 已經由 stuff 算好，這裡只借顏色的比例。遠處看不出來，不讀
vec4 tint(float l,vec2 q,vec2 dx,vec2 dy,float fine,float w){if(fine<=0.)return vec4(vec3(w),.86);vec4 a=textureGrad(tMc,vec3(q/24.,l),dx/24.,dy/24.);return vec4(w*mix(vec3(1.),a.rgb/max(dot(a.rgb,vec3(.3,.6,.1)),.02),fine),mix(.86,a.a,fine));}
void main(){vec3 v=vP-cameraPosition;float D=length(v);vec3 V=-v/D;vec2 p=vP.xz;float px=D*.0011/max(abs(V.y),.12);
 vec4 S;if(vF>0.)S=texture2D(tS,p/(CELL*RING));if(vF<1.){vec2 g,u=p/(FC*FN)+.5;float e=1./FN;g=vec2(texture2D(tF,u+vec2(e,0.)).x-texture2D(tF,u-vec2(e,0.)).x,texture2D(tF,u+vec2(0.,e)).x-texture2D(tF,u-vec2(0.,e)).x)/(2.*FC);S=mix(vec4(g,1.,.8),S,vF);}
 vec2 fu=p/(FC*FN)+.5;vec4 F=texture2D(tF,fu);float big=length(S.xy),ro=mix(.07,1.,smoothstep(.06,.75,big))*uMix.w*(1.-.96*F.z);
 vec2 g=S.xy;float near=smoothstep(1500.,300.,D),n1=.5,n2=.5,hi=0.;
 for(int i=0;i<2;i++){vec4 G=uGr[i];vec4 t=texture2D(tN,vec2(G.z*p.x-G.w*p.y,G.w*p.x+G.z*p.y)/G.x);vec2 s=t.gb*ro*G.y/G.x;g+=vec2(G.z*s.x+G.w*s.y,-G.w*s.x+G.z*s.y);if(i==0)n1=t.a;else n2=t.a;hi+=(t.r-.5)*(i==0?.5:.6);}
 float st=length(g),rk=smoothstep(uMix.x,uMix.x+.42,st+(n1-.5)*.55);
 // 顏色的大勢來自太空看到的那張圖
 vec4 C=texture2D(tC,fu+(vec2(n1,n2)-.5)*.0032);vec3 al=C.rgb*C.rgb;float lu=dot(al,vec3(.3,.6,.1)),mx=max(al.r,max(al.g,al.b)),sat=(mx-min(al.r,min(al.g,al.b)))/(mx+.01);al=max(mix(vec3(lu),al,.82),.004);
 // 這裡鋪什麼：亮又沒有顏色的是雪，偏綠的是草，暖色的是沙，其他照這顆星球的底（uSkin.x）
 float snow=smoothstep(.34,.52,lu)*smoothstep(.42,.22,sat),green=uSkin.y*smoothstep(-.02,.012,al.g-al.r*.94)*(1.-snow),shore=0.,rd=0.,ct=smoothstep(.20,.58,F.z)*(1.-C.a)*smoothstep(.32,.18,big+(n1-.5)*.1);
#ifdef SEA
 shore=smoothstep(7.,2.,vB+(n1-.5)*7.)*(1.-rk);
#endif
 float A=shore>.5||(uSkin.y>0.&&green<.35&&snow<.5)?2.:snow>.5?4.:green>.35?0.:uSkin.x,fz=.5,wet=0.;vec3 dX=dFdx(vP),dY=dFdy(vP);float fine=smoothstep(900.,350.,D);
 vec3 soil=mix(uRock*1.25,vec3(lu)*vec3(1.35,1.02,.72),.4);
 // 會長草的星球：底下一律是草，土疊在上面，兩種照各自的高低咬合，才不會有一刀切的邊
 float turf=uSkin.y>0.&&shore<.5&&snow<.5?1.-smoothstep(.02,.78,green+(n2-.5)*.7+(n1-.5)*.3):-1.;if(turf>=0.)A=0.;
 if(ct>.5)A=5.;
 vec4 M=stuff(A,p,dX.xz,dY.xz,fine),Mc=tint(A,p,dX.xz,dY.xz,fine,M.w);
 vec3 c0=al;if(A==0.){c0=mix(mix(al,vec3(lu)*vec3(1.08,1.02,.55),.55),uLeaf*(1.2+lu*4.),.24);c0=mix(c0*vec3(1.42,1.10,.72),c0*vec3(.72,.86,.72),smoothstep(.30,.72,n2+(M.w-.5)*.6));}else if(A==4.)c0=max(al,vec3(lu*.8+.12))*.92;else if(A==2.)c0=shore>.5?uSand:mix(al,uSand*(.5+lu),.35);
 vec3 nx=c0*Mc.rgb*2.;
 // 草皮掀開的地方是土；坡陡到留不住土的地方是岩層。兩種材質的交界照各自的高低咬在一起，不是淡出淡入
 float bw=0.,B=-1.;if(ct<=.5){if(rk>.01){B=3.;bw=rk*uMix.y;}else{B=1.;bw=(A==0.?.62:A==4.?.18:.45)*smoothstep(.50,.72,n2+(n1-.5)*.7+st*.8);if(A==1.)bw=0.;if(turf>=0.){bw=max(turf,bw*.8);soil=mix(soil*.95,al,.45);}}}
 if(bw>.01){vec2 q=p,qx=dX.xz,qy=dY.xz;if(B==3.&&st>.55){if(abs(g.x)+(n1-n2)*st*.7>abs(g.y)){q=vP.zy;qx=dX.zy;qy=dY.zy;}else{q=vP.xy;qx=dX.xy;qy=dY.xy;}}
  vec4 K=stuff(B,q,qx,qy,fine),Kc=tint(B,q,qx,qy,fine,K.w);vec3 k0=soil;if(B==3.){float y=vP.y/52.+(n1-.5)*1.3+n2*.5,f=fract(y);float band=hs(ivec2(floor(y),5),3).x;k0=mix(uRock,al*1.1,.18)*(.72+.75*mix(band,hs(ivec2(floor(y)+1.,5),3).x,smoothstep(.82,1.,f)));k0*=mix(1.,.60,smoothstep(.10,.0,f)*smoothstep(.4,.8,st)*fine);}
  float m=smoothstep(B==1.?.22:.36,B==1.?.78:.64,bw+(K.z-M.z)*.38*step(bw,.985));M=mix(M,K,m);nx=mix(nx,k0*Kc.rgb*2.,m);Mc=mix(Mc,Kc,m);}
 // 林地：地上是落葉與樹蔭；樹的替身也沒有了的遠處，直接用樹冠的顏色與起伏代替
 float wd=0.,cn=0.;if(uTree.x>0.&&A!=5.){vec2 w=hs(ivec2(floor(p/170.)),77);wd=smoothstep(.25,.7,textureLod(tN,p/1300.,2.).a*1.3-.28)*smoothstep(.75,.45,big)*smoothstep(3.,9.,vP.y)*smoothstep(uTree.z,uTree.z*.6,vP.y)*uTree.x*(1.-ct);
  cn=wd*smoothstep(uTree.w*.55,uTree.w,D);float tw=texture2D(tN,p/210.).r;vec3 lf=mix(uLeaf,vec3(dot(uLeaf,vec3(.4,.5,.1)))*vec3(1.12,1.05,.55),.45);nx=mix(nx,nx*vec3(.52,.50,.42),wd*.8*(1.-cn));nx=mix(nx,lf*(.35+1.1*tw*tw)*1.1,cn*smoothstep(.15,.45,tw+wd*.5));}
 fz=M.z;al=nx*(.80+.22*n1+.24*n2);g+=M.xy*mix(.75,1.15,rk)*smoothstep(3200.,500.,D);al*=1.+hi*.35;
#ifdef SEA
 wet=smoothstep(2.4,.3,vB+(n1-.5)*1.5);al*=mix(1.,.42,wet); // 浪打到的地方是濕的
#endif
 vec3 n=normalize(vec3(-g.x,1.,-g.y));float gl=wet*.8;vec3 em=vec3(0.);float lamp=0.,occ=1.;
 // 街道：和房子同一組格子。中間是柏油、旁邊高起來的是人行道，路口有斑馬線
 if(ct>.01){vec2 q=p/uLot,f=abs(fract(q)-.5)*uLot,ed=uLot*.5-f,sg=fract(q)-.5;vec2 bv=step(mod(floor(q+.5),4.),vec2(.5));ed-=6.*bv; // 每四條路有一條寬的大道
 vec2 id=hs(ivec2(floor(q)),7);float R=min(ed.x,ed.y),aw=clamp(px*1.2,.03,2.);
  rd=1.-smoothstep(4.-aw,4.+aw,R);float walk=(1.-smoothstep(6.6-aw,6.6+aw,R))*(1.-rd),curb=smoothstep(.32+aw,.0,abs(R-4.15))*smoothstep(420.,120.,D);
  bool alongX=ed.y<ed.x;float s1=alongX?p.x:p.y,cross=alongX?ed.y:ed.x,far=alongX?ed.x:ed.y,ln=0.;float fl=smoothstep(900.,250.,D);
  if(far>8.5)ln=smoothstep(.16+aw,.16,abs(cross))*step(.45,fract(s1/7.));else if(far>4.6&&far<7.4)ln=step(.5,fract(cross/1.15))*step(cross,3.7)*smoothstep(500.,120.,D);
  ln=max(ln,smoothstep(.10+aw,.10,abs(cross-3.55))*step(8.5,far)*.7);
  if((alongX?bv.y:bv.x)>.5&&far>8.5)ln=max(ln,smoothstep(.12+aw,.12,abs(abs(cross+6.)-.35))); // 大道中央的雙線
  vec3 lot=mix(vec3(.20,.195,.185),vec3(.13,.13,.128),id.x)*(.8+.4*id.y);if(id.x>.80)lot=mix(vec3(.055,.062,.022),vec3(.085,.075,.030),n2*step(.001,uLeaf.g))*(.6+1.1*n1);vec2 sl=abs(fract(p/1.6)-.5);float joint=smoothstep(.47,.495,max(sl.x,sl.y))*smoothstep(130.,40.,D);
  vec3 pv=mix(lot,vec3(.27,.262,.25)*(1.-.45*joint),walk);pv=mix(pv,vec3(.050,.051,.054),rd);pv=mix(pv,vec3(.36,.355,.34),curb);pv*=M.w*1.5+.28;pv=mix(pv,vec3(.58,.56,.50)*(.5+M.w),ln*fl*rd*.85*smoothstep(.22,.42,M.w+n1*.2));
  pv*=mix(1.,.62,smoothstep(1.6,.0,abs(R-3.2))*rd*(.4+n2)); // 路邊積的灰
  // 房子只立到九百公尺，更遠的用屋頂的顏色代替，從高處看才是一整片城市
  vec2 rf=hs(ivec2(floor(q)),300);float fa=smoothstep(5200.,6300.,max(abs(p.x-uAt.x),abs(p.y-uAt.y)))*(1.-rd)*step(rf.x,smoothstep(.10,.75,F.z)*.92);vec2 h2=hs(ivec2(floor(q)),61),in2=step(abs(sg),vec2(.33));
  pv=mix(pv,mix(vec3(.16,.155,.15),vec3(.07,.085,.10),step(.45,h2.x))*(.6+h2.y),fa*in2.x*in2.y);float cw=smoothstep(.5,.58,ct+(M.w-.5)*.1);al=mix(al,pv,cw);gl=cw*(rd*.5+.12);
  // 夜裡：路燈在路面上照出一圈圈的光，路面反著光
  if(uNight>0.){float a=(abs(fract(s1/20.)-.5))*20.,b2=cross-4.8,l=exp(-(a*a+b2*b2)*.030)*step(6.,far)*(.75+.5*n2)+.10;lamp=uNight*cw*(1.-smoothstep(9.,16.,R))*l*mix(1.,1.5,rd*M.w);}
  // 樓腳與轉角：天空被樓擋住，越靠近牆越暗
  vec2 m4=mod(floor(q),4.),be=step(m4,vec2(.5))-step(vec2(2.5),m4),r3=hs(ivec2(floor(q)),300),r4=hs(ivec2(floor(q)),309);if(r3.x<smoothstep(.10,.75,F.z)*.92){vec2 wd2=27.*(.68+.32*r4)*.5,o=max(abs(sg*uLot-be*4.)-wd2+4.*abs(be),0.);occ=mix(1.,.42+.58*smoothstep(0.,9.,length(o)),cw*smoothstep(2500.,800.,D));}}
 // 被轟炸過的地方：焦黑，縫裡還是紅的
 if(C.a>.02){al=mix(al,vec3(.022,.019,.018)*(.6+fz),smoothstep(.05,.6,C.a+(fz-.5)*.2)*.92);em+=vec3(2.4,.42,.05)*smoothstep(.55,.95,C.a)*smoothstep(.60,.78,n1*.5+M.w*.5)*(.6+.4*sin(uT*1.3+n2*20.));}
 vec2 cw=p*.00011+uT*vec2(.0009,.0004)+uSun.xz*.09;float cl=1.-.62*uShade*smoothstep(.50,.68,texture2D(tN,cw).a*.65+texture2D(tN,cw*2.7+.4).a*.35); // 雲影
 float nl=max(dot(n,uSun),0.),sh=S.z*cl;if(nl>0.)sh*=shade(vP,.0012+.002*(1.-nl));
 float sky=.5+.5*n.y;float oc=S.w*occ*smoothstep(-.35,.42,fz)*mix(1.,.55,wd*smoothstep(900.,200.,D));vec3 c=al*(uSunC*nl*sh*mix(.72,1.,smoothstep(.12,.4,fz))+uAmb*sky*oc+uSunC*.10*max(uSun.y,.2)*oc+vec3(1.,.66,.34)*lamp*1.5)+em;
 // 反光：每一點的粗糙度不同，濕的、磨平的地方才亮；天空也會映上去
 {float ro=mix(Mc.a,.32,max(gl*.7,wet*.8));ro=clamp(ro,.2,1.);vec3 h=normalize(uSun+V);float nv=max(dot(n,V),.05),vh=max(dot(V,h),0.),a=ro*ro,k=(ro+1.)*(ro+1.)*.125,G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.),F=.04+.96*pow(1.-vh,5.);c+=uSunC*sh*nl*min(ggx(max(dot(n,h),0.),a)*G*F,4.)*.32;c+=airCol(reflect(-V,n))*(.04+.5*pow(1.-nv,5.)*(1.-ro))*(1.-ro*.6)*oc*uGls*(1.-.75*ct);}
#ifdef SEA
 if(vB<0.){float dp=-vB; // 水面：淺處看得到底，浪推上岸有白沫
  vec2 w1=p/61.+uT*vec2(.021,.013),w2=p/17.-uT*vec2(.03,-.022),w3=p/190.+uT*vec2(-.006,.008);float fd=smoothstep(2600.,200.,D);vec4 a=texture2D(tN,w1),b=texture2D(tN,w2),e=texture2D(tN,w3);
  vec2 s=(a.gb*.011+e.gb*.012)*mix(.4,1.,fd)+b.gb*.009*fd;vec3 m=normalize(vec3(-s.x,1.,-s.y));float nv=max(dot(m,V),.02),fr=.02+.98*pow(1.-nv,5.);
#ifdef HOT
  vec4 e2=texture2D(tN,p/1130.+uT*.0007);float cr=e2.a*.45+e.a*.35+mix(.5,a.a,fd)*.2,k=smoothstep(.56,.43,cr);c=mix(vec3(.030,.018,.015)*(.5+fz),uHot*(.35+1.7*smoothstep(.50,.36,cr)),k)+uHot*.4*smoothstep(3.,0.,dp);
#else
  vec3 R=reflect(-V,m);R.y=abs(R.y);vec3 se=mix(uShoal,uDeep,1.-exp(-dp*.11)),h=normalize(uSun+V);se*=(uSunC*.32*max(uSun.y,.25)*sh+uAmb*.8);se=mix(c*vec3(.55,.8,.85),se,1.-exp(-dp*.5));
  float ft=dp+(e.a-.5)*3.+sin(uT*.7+n1*9.)*.7,fo=smoothstep(2.6,.4,ft)*smoothstep(.42,.60,b.a+.12)+smoothstep(.70,.80,b.a*.5+a.a*.5)*.25*fd;
  c=mix(se,airCol(R),fr*mix(.75,1.,fd))+uSunC*sh*min(ggx(max(dot(m,h),0.),mix(.16,.07,fd)),60.)*fr*1.6;c=mix(c,uSunC*.30*sh+uAmb*.6,clamp(fo,0.,1.)*.8);
#endif
 }
#endif
 gl_FragColor=vec4(haze(c,v,vP.y),1.);}
