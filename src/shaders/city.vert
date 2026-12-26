precision highp float;${UNI}
attribute vec4 iA,iB,iC;attribute vec3 aN;uniform float uRise,uGrow,uStorey,uPx,uWear;
varying vec3 vP,vN,vUp;varying vec4 vF;flat varying vec4 vK;varying vec3 vE;
// iA、iB、iC 的意思寫在 sim/city.ts 的 STRIDE。vF：牆面上的橫、直位置，這一塊從上到下的比例，離地多高（後兩個以外都是樓層單位）；vK：外牆種類、亂數、亮窗比例、毀損；vE：飛車的顏色或熱度（負的是結凍）
vec2 at(vec3 p){return vec2(fract(atan(p.z,-p.x)/6.2831853),1.-acos(clamp(p.y,-1.,1.))/3.14159265);}
void main(){vec3 P=position;float sk=floor(iC.y+.001),sd=(iC.y-sk)/.98;vE=vec3(0.);
 if(sk>6.5){ // 飛車：沿著大圓在兩個市區之間來回，迎面是白燈、背面是紅燈。離遠了維持一個像素左右的大小，亮度跟著淡
  float t=fract(iA.w+uTime*iC.z);if(sd>.5)t=1.-t;float q=t*iB.w;vec3 u=iA.xyz*cos(q)+iB.xyz*sin(q),f=(iB.xyz*cos(q)-iA.xyz*sin(q))*(sd>.5?-1.:1.),s=cross(f,u);
  vec3 c=u*(1.004+iC.x*smoothstep(0.,.07,t)*smoothstep(1.,.93,t))+s*abs(iC.w)*(1.+step(0.,iC.w));vec3 v=uCam-c;float L=length(v),z=max(.32*uStorey,L*uPx*.62),k=.32*uStorey/z;
  if(dent(at(u)).b>.25||u.y>uHeal||dot(u,v)<-.05)z=0.;vP=c+(f*P.z*3.6+s*P.x+u*(P.y-.5)*.8)*z;vN=u;vUp=u;vF=vec4(0.);vK=vec4(sk,sd,0.,0.);
  vE=(dot(f,v)>0.?vec3(1.,.93,.80)*2.6:vec3(1.,.13,.06)*1.7)*mix(.35,1.,k);gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.);return;}
 vec3 n=iA.xyz;vec2 uv=at(n);vec3 d=dent(uv);if(n.y>uHeal)d=vec3(0.);
 float s=max(length(n.xz),1e-4);vec3 E=vec3(n.z,0.,-n.x)/s,N=cross(n,E);float cy=cos(iA.w),sy=sin(iA.w);vec3 X=E*cy-N*sy,Z=E*sy+N*cy;
 // 被炸到：先歪、再矮成一截廢墟；坑裡什麼都不剩。衝擊波掃過時會晃
 float hit=smoothstep(.10,.55,max(d.r,d.g*1.6)+(sd-.5)*.22),low=step(iC.w,-.001),rise=mix(1.,uRise,low)*uGrow,H=iB.z*rise*mix(1.,.10+.22*fract(sd*7.3),hit),y0=iB.w*rise*(1.-hit),ln=iC.z+hit*(fract(sd*13.7)-.5)*.9;
 for(int i=0;i<${NW};i++){if(i>=uAny.z)break;if(uWB[i].w<=0.)continue;float x=(acos(clamp(dot(n,uWA[i].xyz),-1.,1.))-uWA[i].w)/uWB[i].w;ln+=exp(-x*x)*.10*min(length(uWB[i].rgb),2.)*(fract(sd*5.1)-.3);}
 float gone=step(.30,d.g);for(int i=0;i<8;i++){if(i>=uAny.x)break;if(uBore[i].w>0.&&acos(clamp(abs(dot(n,uBore[i].xyz)),-1.,1.))<uBore[i].w*1.1)gone=1.;}
 float tp=mix(1.,iC.x,P.y),sink=iB.w<=0.?.0022:0.;vec3 q=vec3(P.x*iB.x*tp,P.y*(H+sink)-sink,P.z*iB.y*tp);float cl=cos(ln),sl=sin(ln);q=vec3(q.x*cl+q.y*sl,q.y*cl-q.x*sl,q.z);
 float h=textureLod(tA,uv,uWear>0.?2.8:0.).a,g=1.+(h-.3)*(uWear>0.?.034:.022)-d.g*.05;if(gone>.5||H<=0.)q=vec3(0.,-.05,0.);
 vP=n*(g+y0+q.y)+X*q.x+Z*q.z;for(int i=0;i<3;i++){if(uBH[i].w<=0.)continue;vec3 b=uBH[i].xyz-vP;float l=length(b);vP+=b/l*uBH[i].w*.075*exp(-l*l*9.);}
 float bat=(1.-iC.x)*(abs(aN.x)*iB.x+abs(aN.z)*iB.y)*.5/max(iB.z,1e-5);vec3 m=normalize(vec3(aN.x,aN.y+(aN.y>.5?0.:bat),aN.z));m=vec3(m.x*cl+m.y*sl,m.y*cl-m.x*sl,m.z);vN=X*m.x+n*m.y+Z*m.z;vUp=n;
 vF=vec4(vec2(aN.y>.5?P.x*iB.x:(abs(aN.x)>.5?P.z*iB.y:P.x*iB.x),aN.y>.5?P.z*iB.y:P.y*H+y0)/uStorey,P.y,(y0+P.y*H)/uStorey);
 vK=vec4(sk,sd,abs(iC.w),max(hit,smoothstep(.05,.4,d.b)));vE.x=glow(uv).r*step(n.y,uHeal);for(int i=0;i<6;i++){if(i>=uAny.y||n.y>uHeal)break;if(uFz[i].w>0.&&acos(clamp(dot(n,uFz[i].xyz),-1.,1.))<uFz[i].w-.035)vE.x=-1.;}vE.y=aN.y;vE.z=max(iB.x,iB.y)*.5/uStorey;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.);}
