precision highp float;varying float vM,vH;varying vec3 vO,vW,vQ;uniform vec3 uSunW,uSunC,uFill,uFd;uniform float uTime;${NOISE}${METAL}
void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),V=-normalize(vW);if(dot(n,V)<0.)n=-n;float id=floor(vM+.5),k=h31(floor(vO*vec3(38.,38.,22.))),w=vn(vO*70.),st=vn(vO*vec3(180.,180.,24.));
 vec3 al=vec3(.40,.085,.050)*(.76+.3*k)*(.85+.25*st);float ro=.34,F0=.07,met=0.,chip=smoothstep(.62,.70,w);al=mix(al,vec3(.17,.15,.14),chip*.8);F0=mix(F0,.4,chip);         // 氧化紅漆，磨損處露出鋼底
 if(id==1.){al=vec3(.15,.155,.165)*(.7+.5*st);ro=.38;F0=.5;met=.8;}if(id==4.){al=vec3(.40,.345,.24)*(.84+.2*k);ro=.50;}
 al=mix(al,vec3(.62,.80,.92)*(.8+.4*w),vQ.y*.85);ro=mix(ro,.12,vQ.y);al*=1.-.55*vQ.z*smoothstep(.35,.65,w);
 float nl=max(dot(n,uSunW),0.),nv=max(dot(n,V),.02),a=max(ro*ro,.03),fr=F0+(1.-F0)*pow(1.-nv,5.)*(1.-ro*.6);vec3 h=normalize(uSunW+V),R=reflect(-V,n),tint=mix(vec3(1.),al*2.6+.25,met);
 vec3 c=al*(1.-met)*(uSunC*nl*2.2+uFill*(pow(max(.5+.5*dot(n,uFd),0.),2.)*1.15+.10)+vec3(.060,.058,.062)+vec3(.13,.125,.12)*nv)+uSunC*min(ggx(max(dot(n,h),0.),a)*fr*nl*.42,.7)*tint+envLight(R,ro)*fr*tint;
 c+=mix(vec3(.55,.26,.16),vec3(.35,.8,1.1),vQ.y)*pow(1.-nv,3.)*.42;                                                                                         // 輪廓光：在黑暗中也看得出敵人在哪
 if(id==2.)c=vec3(2.6,1.05,.30)*(1.-vQ.y*.85);if(id==3.)c=mix(vec3(1.7,1.25,.45),vec3(4.2,1.3,.35)*(1.2+.5*sin(uTime*40.)),vQ.x)*(1.-vQ.y*.8);
 c+=vec3(1.6,.40,.06)*vQ.z*smoothstep(.60,.80,w)*(.6+.4*sin(uTime*9.+vO.z*50.));c=mix(c,vec3(2.6,2.3,2.),vH*.75);gl_FragColor=vec4(c,1.);}
