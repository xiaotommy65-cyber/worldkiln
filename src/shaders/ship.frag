precision highp float;varying float vM,vB;varying vec3 vO,vW,vS;uniform vec3 uSunW,uSunC,uFill,uFd;uniform float uCh,uTh,uTime;uniform vec2 uFk;${NOISE}${METAL}
// 塗裝：石墨白陶瓷底、窯綠漆、石墨機件、橘色識別漆。大塊板子各有深淺，接縫是細而暗的線，邊角磨出底層金屬
void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),V=-normalize(vW);if(dot(n,V)<0.)n=-n;bool mech=vB>7.5&&vB<19.5||vB>24.5;float id=floor(vM+.5);
 vec3 q=vO*(mech?vec3(26.,30.,26.):vec3(38.,38.,21.))+vB*1.7;float k=h31(floor(q)),gr=vn(vO*46.+vB*5.)*.6+vn(vO*150.)*.4,st=vn(vO*(mech?vec3(190.,26.,190.):vec3(190.,190.,22.)));
 vec3 f=abs(fract(q)-.5),w=fwidth(q);float ln=0.;for(int i=0;i<3;i++){float a=1.-smoothstep(.022,.022+w[i]*1.2,.5-f[i]);ln=max(ln,a*(1.-smoothstep(.10,.35,w[i])));}
 float chip=smoothstep(.70,.76,gr*.8+st*.25),ro=.46,F0=.06,met=0.;vec3 al=vec3(.36,.362,.345)*(.80+.26*k)*(.84+.24*gr);
 if(id==1.){al=vec3(.026,.150,.126)*(.82+.3*k);ro=.20;F0=.07;}if(id==5.){al=vec3(.17,.18,.19)*(.7+.5*st);ro=.30;F0=.5;met=.8;}if(id==6.){al=vec3(.62,.135,.018)*(.84+.22*k);ro=.30;}
 if(mech&&id==0.)al*=.90;chip*=id==5.?0.:id==0.?.5:.85;al=mix(al,vec3(.20,.205,.21),chip);F0=mix(F0,.42,chip);ro=mix(ro,.36,chip);met=max(met,chip*.6);ro+=(gr-.5)*.16;
 // 貼近看（第一人稱）才出現的第二層：小蓋板、鉚釘與刮痕
 {float z=smoothstep(.10,.02,max(w.x,max(w.y,w.z)));if(z>0.){vec3 u=q*4.3+k*7.,g=abs(fract(u)-.5);float c2=h31(floor(u)+9.),l2=step(.62,c2)*(1.-smoothstep(.0,.05,.5-max(g.x,max(g.y,g.z)))),rv=smoothstep(.13,.09,length(fract(q*vec3(6.,6.,6.)).xz-.5))*step(.86,h31(floor(q*6.)));al*=1.-z*(.45*l2+.38*rv);al*=1.+z*((c2-.5)*.22+(vn(vO*vec3(700.,700.,60.))-.5)*.34);ro+=z*(vn(vO*300.)-.5)*.2;}}
 // 接縫與內側變暗：艦身越靠近主梁越少光，機甲靠近關節處也是
 float ao=mech?mix(.58,1.,smoothstep(.004,.030,length(vO.xz)+abs(vO.y)*.45)):mix(.62,1.,smoothstep(.010,.052,length(vO.xy)));ao*=1.-.62*ln;
 float nl=max(dot(n,uSunW),0.),nv=max(dot(n,V),.02),sh=selfSh(vS,nl);vec3 h=normalize(uSunW+V),R=reflect(-V,n);float nh=max(dot(n,h),0.),a=max(ro*ro,.03),fr=F0+(1.-F0)*pow(1.-nv,5.)*(1.-ro*.6);
 vec3 dif=al*(1.-met)*(uSunC*nl*sh*2.15+uFill*(pow(max(.5+.5*dot(n,uFd),0.),2.)*1.15+.06)*ao+vec3(.062,.070,.082)*(.6+.4*ao)+vec3(.15,.155,.16)*nv*ao),tint=mix(vec3(1.),al*2.6+.25,met);
 vec3 c=dif+uSunC*min(ggx(nh,a)*fr*nl*sh*.42,7.)*tint+envLight(R,ro)*fr*tint*mix(.45,1.,ao)*(1.-ro*.35);
 if(id==2.){float hk=abs(vB-2.)<.5?uFk.x:abs(vB-3.)<.5?uFk.y:1.;c=vec3(1.9,.55,.09)*((.55+.25*sin(uTime*3.+vO.z*60.))*(.35+.65*hk)+uCh*3.2*hk);}if(id==3.)c=vec3(.7,1.5,1.7)*(.12+uTh*(.6+uTh*2.2));if(id==4.)c=mix(vec3(.02,.03,.035)+envLight(R,.05)*fr,vec3(1.7,1.15,.6),step(.35,fract(vO.x*260.)));
 if(id==7.)c=vec3(2.9,.95,.16)*(1.+uCh);if(id>7.5)c=mix(vec3(.55,2.6,2.2),vec3(3.2,4.2,4.),pow(max(dot(n,V),0.),1.5));
 gl_FragColor=vec4(c,1.);}
