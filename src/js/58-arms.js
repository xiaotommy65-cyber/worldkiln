/* ───────────── 9–12 號武器：旋管機砲、地殼震盪樁、日冕導流錨、自律獵機群 ─────────────
   共用的小零件：armPart（樁與獵機的外殼）、tracers（曳光彈，機砲與獵機共用同一池）、nick（一小發的彈孔）。
   每把武器各有一個持續效果函式；同一把武器連續開火時沿用同一個，不會愈疊愈多。 */
const ARM_F=`precision highp float;varying vec3 vW;varying float vM;uniform vec3 uSunW,uSunC;${RAMP}
void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),v=normalize(cameraPosition-vW),u=normalize(vW);int m=int(vM+.5);if(m==4){gl_FragColor=vec4(hot(.86)*.55,1.);return;}if(m==5){gl_FragColor=vec4(.55,1.5,1.7,1.);return;}
 vec3 c=m==0?vec3(.56,.555,.525):m==1?vec3(.05,.075,.07):m==2?vec3(.30,.305,.31):m==3?vec3(.70,.165,.018):vec3(.06,.34,.27);float d=max(dot(n,uSunW),0.),b=max(-dot(n,u),0.),h=pow(max(dot(n,normalize(uSunW+v)),0.),m==2?60.:26.),f=pow(1.-max(dot(n,v),0.),3.);
 gl_FragColor=vec4(c*(uSunC*d*1.55+.10+b*vec3(.20,.24,.28)+.10*max(dot(n,v),0.))+uSunC*h*(m==2?1.1:.32)*step(0.,dot(n,uSunW))+f*vec3(.10,.13,.15),1.);}`;
// 外殼：add 收幾何、材質編號（0 石白 1 石墨 2 鋼 3 橘漆 4 熾熱 5 噴口 6 窯綠）與位置
function armPart(build){const P=[],M=[],m4=new THREE.Matrix4(),e=new THREE.Euler(),q=new THREE.Quaternion(),v=new V3(),one=new V3(1,1,1),add=(g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{if(g.index)g=g.toNonIndexed();m4.compose(new V3(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),one);const a=g.attributes.position;for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(m4);P.push(v.x,v.y,v.z);M.push(m)}};
 build(add,(m,S,...a)=>add(mecha.loft(S),m,...a),(a,b,h,n=12)=>new THREE.CylinderGeometry(a,b,h,n));const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('aM',new THREE.Float32BufferAttribute(M,1));return g}
const armMat=()=>new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uSunW:{value:SUN},uSunC:U.uSunC},vertexShader:`attribute float aM;varying vec3 vW;varying float vM;void main(){vM=aM;mat4 M=modelMatrix;
#ifdef USE_INSTANCING
M=M*instanceMatrix;
#endif
vec4 w=M*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:ARM_F});
// 持續效果只掛一份；星球切換時清單會被清空，所以每次都重新確認
const hold=fn=>{if(!entities.includes(fn))entities.push(fn)};
const deny=()=>game.mode!=='play'||rig.mode==='warp';
// 離鏡頭多近：低空時火光與模型都要跟著縮小
const nearK=(w,a=.12,b=1.2)=>lerp(.17,1,sstep(a,b,camera.position.distanceTo(w)));
// 一小發：小彈孔加幾點火星，成本要夠低才能每秒打十幾發
function nick(n,r,base,o={}){const w=toWorld(n),s=nearK(w),ice=surf.iced(n)?1.7:1,R=scars.stamp(n,{r:r*TUNE.crater,depth:.42,heat:1,jag:.5,dark:1.9,...o});R.area*=ice;R.deep*=ice;damage(R,base*ice);
 for(let i=0;i<5;i++){const d=rvec(.42).addScaledVector(w,rnd(.3,1.15)).multiplyScalar(s);parts.emit(K.SPARK,w.x,w.y,w.z,d.x,d.y,d.z,rnd(.25,.7),rnd(.003,.006),4.6,2.4,.7)}
 parts.emit(K.FIRE,w.x*1.004,w.y*1.004,w.z*1.004,w.x*.2*s,w.y*.2*s,w.z*.2*s,rnd(.16,.3),r*2.1*s,2.8,1.25,.35);if(Math.random()<.35)parts.emit(K.SMOKE,w.x*1.004,w.y*1.004,w.z*1.004,w.x*.16*s,w.y*.16*s,w.z*.16*s,rnd(.6,1.3),r*2.4*s,.055,.046,.042);return w}

/* 曳光彈：頭亮尾暗的短線。離鏡頭越遠畫得越粗，畫面上才一直看得到 */
const tracers={MAX:90,list:[],m:new THREE.Matrix4(),q:new THREE.Quaternion(),up:new V3(0,1,0),s:new V3(),d:new V3(),tick:0,
 mesh:new THREE.InstancedMesh(new THREE.CylinderGeometry(.55,.18,1,6,1,true).translate(0,-.5,0),new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`varying float t;varying vec3 vN,vV;void main(){t=position.y+1.;mat4 M=modelMatrix*instanceMatrix;vec4 w=M*vec4(position,1.);vN=normalize(mat3(M)*vec3(normal.x,0.,normal.z));vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`varying float t;varying vec3 vN,vV;${RAMP}void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),1.5);gl_FragColor=vec4(hot(.30+.75*t*t)*f*t*t*1.1,1.);}`}),90),
 // o：A 起點、n 落點（星球座標）或 f 敵人、sz 粗細、hit(w,o) 命中時做什麼
 add(o){if(this.list.length>=this.MAX)return;o.p=o.A.clone();o.t=0;const w=o.f?o.f.w:toWorld(o.n);o.w=w.clone();o.D=.09+.055*Math.min(2.6,o.A.distanceTo(w));this.list.push(o);hold(this.run)},
 run:dt=>tracers.step(dt),
 step(dt){const L=this.list,M=this.mesh;if(deny()){L.length=0;M.count=0;return false}let k=0;
  for(let i=L.length-1;i>=0;i--){const o=L[i];o.t+=dt;if(o.f)foes.chase(o,o.w);else o.w.copy(toWorld(o.n));const x=Math.min(1,o.t/o.D);
   if(x>=1){L[i]=L[L.length-1];L.pop();o.hit(o.w,o);if(deny()){L.length=0;M.count=0;return false}continue}
   const d=this.d.subVectors(o.w,o.A),l=d.length()||1e-6;d.divideScalar(l);if(o.bow){const b=4*x*(1-x)*o.bow;o.p.copy(o.A).lerp(o.w,x).addScaledVector(o.b,b)}else o.p.copy(o.A).lerp(o.w,x);const c=o.p.distanceTo(camera.position),r=(o.sz||1)*clamp(c*(.003+.0008*Math.min(2,c)),.0002,.012),len=Math.min(l*x,Math.min(.34,l*.26)*(o.sz||1));this.m.compose(o.p,this.q.setFromUnitVectors(this.up,d),this.s.set(r,Math.max(.001,len),r));M.setMatrixAt(k++,this.m)}
  M.count=k;M.instanceMatrix.needsUpdate=true;if(!L.length)return false}};
tracers.mesh.count=0;tracers.mesh.frustumCulled=false;tracers.mesh.renderOrder=5.5;scene.add(tracers.mesh);

/* 9 旋管機砲：按住掃射。轉速越高打得越準，每六發夾一發熾熱彈，坑比較大也比較痛 */
const gun={n:0,idle:9,spin:0,snd:null,run:dt=>gun.step(dt),
 step(dt){this.idle+=dt;const on=this.idle<.16&&!deny();this.spin=clamp(this.spin+(on?dt*.9:-dt*1.6),0,1);if(on){this.snd||=sfx.play('gatling',{loop:true,gain:.6});this.snd.set?.(.82+.3*this.spin);fx.shake=Math.max(fx.shake,.05+.06*this.spin)}else if(this.snd){this.snd.stop(.12);this.snd=null}
  if(!on&&this.spin<=0||deny()){this.snd?.stop(.1);this.snd=null;this.spin=0;return false}}};
function gatling(n){const g=gun,F=n.foe||foes.find(input.x,input.y,1.7),A=ship.bow(),w=F?F.w:toWorld(n),L=A.distanceTo(w),z=ship.rs,big=++g.n%6===0;g.idle=0;hold(g.run);const e=new V3(1,0,0).applyQuaternion(ship.g.quaternion);A.addScaledVector(e,(g.n%2?1:-1)*.007*z);
 ship.ch=Math.max(ship.ch,.3);if(ship.m>.5)mecha.jolt(big?.16:.07);
 const j=F?null:w.clone().add(rvec(L*.034*(1.35-g.spin))).normalize();
 tracers.add({A,f:F||null,n:j?toLocal(j):null,sz:big?1.7:1,hit:F?(w,o)=>{if(foes.live(o.f)){foes.hurt(o.f,big?26:11);foes.sparks(w,big?9:3)}}:(w,o)=>{if(big){nick(o.n,.021,.34,{depth:.8,rays:7,rayLen:.8});fx.light(o.n,{h:.08,c:[4.5,2.1,.6],d:.25,f:26});burst(w,{debris:2,smoke:1,s:.5*nearK(w),v:.8*nearK(w)})}else nick(o.n,.0115,.10);foes.blast(w,HIT.round);if(clock-gun.tk>.09){gun.tk=clock;sfx.play('missile',{gain:big?.22:.12,rate:rnd(2.1,2.7),pan:clamp(w.x*.5,-1,1)})}}});
 parts.emit(K.GLOW,A.x,A.y,A.z,0,0,0,.045,rnd(.03,.045)*z*(big?1.5:1),2.8,1.3,.36);if(g.n%2){const d=e.multiplyScalar((g.n%4>1?1:-1)*.5*z).addScaledVector(A,0);parts.emit(K.SPARK,A.x,A.y,A.z,d.x+rnd(-.1,.1)*z,rnd(.1,.4)*z,d.z,rnd(.25,.5),.003*z,2.2,1.4,.5)}}
gun.tk=0;

/* 10 地殼震盪樁：釘進地殼，錘三下。每一下都讓裂縫往外竄、分岔，最後從中心開始沿線一路噴發 */
const PILE=armPart((add,L,cy)=>{add(cy(.10,.0,.62,8),2,0,-.62,0);add(cy(.125,.10,.10,8),4,0,-.27,0);for(let i=0;i<3;i++)add(cy(.115,.115,.05,12),2,0,-.19+i*.075,0);L(1,[[-.02,.17,.17,.4],[.05,.21,.21,.4],[.34,.21,.21,.4],[.40,.17,.17,.4]]);L(0,[[.08,.235,.13,.3],[.30,.235,.13,.3]]);L(0,[[.08,.13,.235,.3],[.30,.13,.235,.3]]);L(3,[[.31,.238,.133,.3],[.335,.238,.133,.3]]);L(3,[[.31,.133,.238,.3],[.335,.133,.238,.3]]);
 add(cy(.085,.085,.34,12),2,0,.55,0);L(1,[[.70,.15,.15,.4],[.74,.19,.19,.4],[.90,.19,.19,.4],[.95,.13,.13,.4]]);add(cy(.06,.06,.02,12),5,0,.955,0);for(let i=0;i<4;i++){const a=i*PI/2+PI/4;L(1,[[-.10,.028,.05,.4],[.16,.022,.032,.4]],Math.sin(a)*.27,.04,Math.cos(a)*.27,0,a,0);L(6,[[-.02,.034,.012,.3],[.12,.028,.010,.3]],Math.sin(a)*.315,.04,Math.cos(a)*.315,0,a,0)}});
const piles=new Pool(()=>{const m=new THREE.Mesh(PILE,armMat());scene.add(m);return m});
function quake(n){if(n.foe)return shock(n);const run=rig.mode==='flight',g=piles.get(),D=run?.26:.62,BEAT=run?.2:.42,STEP=.009,LONG=run?.85:3.25,GAP=run?.12:.062,cp=camera.position.clone(),A=ship.bow(),P=new V3(),up=new V3(0,1,0),L=A.clone(),br=[],nodes=[],w0=toWorld(n);let om=0,t=0,beat=-1,grow=0,acc=0,k=0,last=0;ship.kick(1);whoosh();
 const e1=tangent(n);if(run){_s.set(0,0,-1).applyQuaternion(camera.quaternion).addScaledVector(n,-_s.dot(n));if(_s.lengthSq()>1e-3)e1.copy(_s).normalize()} // 飛行中裂縫往前方竄，噴發才會發生在眼前
 const e2=new V3().crossVectors(n,e1),a0=rnd(0,TAU);for(let i=0;i<6;i++){const a=run?(i-2.5)*.17+rnd(-.06,.06):a0+(i+rnd(-.25,.25))/6*TAU;br.push({p:n.clone(),d:e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2,Math.sin(a)),L:rnd(.34,.62),s:0,c:rnd(-.05,.05),k:0,on:true});const o=br[i];o.ax=new V3().crossVectors(n,o.d).normalize()} // ax：這條裂縫大致沿哪個大圓前進
 const size=w=>.15*clamp(camera.position.distanceTo(w)/1.5,.06,1),q=new V3();
 const step=(b,R)=>{const h=clamp(b.c+=rnd(-.09,.09)*(run?.3:1),-.22,.22)+rnd(-.42,.42)*(run?.55:1);b.c=clamp(b.c,-.22,.22);q.crossVectors(b.p,b.d);b.d.multiplyScalar(Math.cos(h)).addScaledVector(q,Math.sin(h)).addScaledVector(q.crossVectors(b.ax,b.p),run?.22:.05);b.p.addScaledVector(b.d,STEP).normalize();b.d.addScaledVector(b.p,-b.d.dot(b.p)).normalize();b.s+=STEP;b.L-=STEP;const x=clamp(b.L/.4,0,1);
  const r=scars.stamp(b.p,{r:lerp(.0062,.0094,x)*TUNE.crater,depth:.55,heat:1,jag:.35,dark:1.7});R.area+=r.area;R.deep+=r.deep;R.kill+=r.kill;if((b.k+=STEP)>GAP&&nodes.length<(run?110:44)){b.k=0;nodes.push({n:b.p.clone(),s:b.s,x})}
  if(br.length<(run?9:24)&&b.L>.08&&Math.random()<.062){const s=(Math.random()<.5?-1:1)*rnd(.5,1);q.crossVectors(b.p,b.d);br.push({p:b.p.clone(),d:b.d.clone().multiplyScalar(Math.cos(s)).addScaledVector(q,Math.sin(s)),L:b.L*rnd(.5,.85),s:b.s,c:0,k:0,on:true});const o=br[br.length-1];o.ax=run?b.ax:new V3().crossVectors(b.p,o.d).normalize()}if(b.L<=0)b.on=false};
 entities.push(dt=>{if(deny()){piles.put(g);return false}t+=dt;const w=toWorld(n),z=size(w);if(run&&dt>0){om+=(Math.min(3,cp.distanceTo(camera.position)/dt)-om)*.3;cp.copy(camera.position)} // 玩家掠過地面的速度
  if(t<D){const x=t/D;bez(P,A,arc(A,w,.35),w.clone().multiplyScalar(1.02),x*x*(1.4-.4*x));g.position.copy(P);g.quaternion.setFromUnitVectors(up,w);if(x<.8)g.rotateY(t*14);g.scale.setScalar(z*lerp(.35,1,x));for(let i=0;i<4;i++){_s.lerpVectors(L,P,i/4);parts.emit(K.FIRE,_s.x+w.x*z*.7,_s.y+w.y*z*.7,_s.z+w.z*z*.7,0,0,0,rnd(.12,.3),rnd(.010,.018)*nearK(P),2.6,1.3,.45)}L.copy(P);return}
  const T=t-D,b=Math.min(3,Math.floor(T/BEAT));if(b>beat){beat=b;if(run&&!b)for(const o of br)o.L=(.45+om*2)*rnd(.75,1.25);if(b<3){grow=1;sfx.play('quake',{gain:.8+.15*b,rate:1.1-.08*b,prio:true,pan:clamp(w.x*.5,-1,1)});fx.punch(.42+.12*b,.03,.03);fx.wave(n,{d:1.1,max:.45+.25*b,w:.018,c:[1.9,.95,.35]});fx.light(n,{h:.14,c:[7,3.2,1],d:.4,f:14});burst(w,{sparks:46,smoke:9,debris:12,v:.95*nearK(w),s:.8*nearK(w),glow:.22*nearK(w)});damage(scars.stamp(n,{r:(.028+.008*b)*TUNE.crater,depth:.6,heat:1,jag:.5,dark:2}),.5);if(deny())return}}
  // 每錘一下往下沉一截，頂端的錘頭先抬起再砸下
  const sink=Math.min(3,b)+sstep(0,.12,T-b*BEAT)*(b<3?1:0),lift=b<3?sstep(.22,BEAT,T-b*BEAT)*.10:0;g.position.copy(w).multiplyScalar(1+z*(.62-.17*Math.min(3,sink)+lift));g.quaternion.setFromUnitVectors(up,w);const tr=sstep(LONG*.45,LONG,T);g.scale.setScalar(z);if(tr>0)g.position.addScaledVector(rvec(1),z*.03*tr);
  // 裂縫：剛錘完竄得最快，之後慢慢爬
  grow*=Math.exp(-dt*2.6);acc+=dt*(run?90+om*250:23+74*grow);if(T<LONG&&acc>=1){const R={area:0,deep:0,kill:0};let m=0;while(acc>=1){acc-=1;for(let i=br.length-1;i>=0;i--)if(br[i].on&&m++<70)step(br[i],R)}damage(R,dt*.5);for(const b of br)if(b.on&&Math.random()<dt*9){const c=toWorld(b.p),s=nearK(c),d=rvec(.2).addScaledVector(c,rnd(.3,.9)).multiplyScalar(s);parts.emit(K.SPARK,c.x,c.y,c.z,d.x,d.y,d.z,rnd(.3,.8),rnd(.003,.006),4.6,2.4,.8)}if(deny())return}
  fx.shake=Math.max(fx.shake,.07+.16*tr);
  if(T<LONG)return;
  // 連鎖噴發：從中心往外，越遠越晚
  if(!k){k=1;piles.put(g);nodes.sort((a,b)=>a.s-b.s);if(run){const s0=om*(D+LONG)-.05;while(nodes.length>8&&nodes[0].s<s0)nodes.shift();for(const o of nodes)o.s-=s0}impact(run&&nodes[0]?nodes[0].n:n,run?HIT.sting:HIT.quake);sfx.play('erupt',{gain:1.1,prio:true,pan:clamp(w.x*.5,-1,1)});if(deny())return false}
  while(k<=nodes.length&&nodes[k-1].s<(T-LONG)*(run?.75+om:.42)){const o=nodes[k-1],c=toWorld(o.n),s=nearK(c)*(run?.7:1),R=scars.stamp(o.n,{r:lerp(.018,.036,o.x)*rnd(.8,1.2)*TUNE.crater,depth:.75,heat:1,jag:.6,dark:1.9,rays:7,rayLen:.9});damage(R,.085);foes.blast(c,HIT.vent);burst(c,{sparks:16,fire:5,smoke:3,debris:3,v:1.05*s,s:.62*s,glow:k%2?.16*s:0});if(k%2)jet(o.n,rnd(.5,1.1),.34*s);if(k%3===0){fx.light(o.n,{h:.10,c:[7,3.2,1],d:.5,f:16});fx.punch(.10)}if(clock-last>.13){last=clock;sfx.play('missile',{gain:.34,rate:rnd(.8,1.15),pan:clamp(c.x*.6,-1,1)})}k++;if(deny())return false}
  if(k>nodes.length)return false})}
// 打敵人：在敵群裡張開，連送三波震盪，被掃到的會失去平衡
function shock(n){const g=piles.get(),A=ship.bow(),P=new V3(),up=new V3(0,1,0),D=.5;let t=0,b=0;ship.kick(1);whoosh();
 entities.push(dt=>{t+=dt;if(deny()){piles.put(g);return false}const w=spot(n),a=foes.a,x=Math.min(1,t/D);if(x<1){P.copy(A).lerp(w,x*x);g.position.copy(P);g.quaternion.setFromUnitVectors(up,_s.subVectors(A,w).normalize());g.rotateY(t*12)}else{g.position.copy(w);g.rotateY(dt*9)}g.scale.setScalar(.20*Math.max(.1,a)*lerp(.6,1,x));
  while(b<3&&t>D+b*.26){b++;{const V=foes.live(n.foe)?_s.subVectors(w,g.userData.w||w).divideScalar(Math.max(dt,1e-3)).clone():new V3(),c=new V3().subVectors(w,camera.position).normalize(),e=tangent(c),f=new V3().crossVectors(c,e);for(let i=0;i<96;i++){const q=i/48*TAU,v=(2+.5*b)*a*rnd(.92,1.04)*(i>47?.62:1);parts.emit(K.MOTE,w.x,w.y,w.z,V.x+(e.x*Math.cos(q)+f.x*Math.sin(q))*v,V.y+(e.y*Math.cos(q)+f.y*Math.sin(q))*v,V.z+(e.z*Math.cos(q)+f.z*Math.sin(q))*v,rnd(.28,.42),rnd(.016,.03)*a,2.4,1.05,.3)}foes.sparks(w,12)}for(const o of foes.list)if(o.w.distanceTo(w)<(.7+.2*b)*a)o.stag=Math.max(o.stag,1.5);foes.boom(w,(.7+.2*b)*a,72,b===3?1.1:.35);fx.punch(.25,.02,.02);sfx.play('quake',{gain:.65,rate:1.35-.1*b})}
  g.userData.w=w.clone();if(t>D+.62){piles.put(g);g.userData.w=null;return false}})}

/* 11 日冕導流錨：從恆星扯下一股扭在一起的電漿。路徑繞著星球彎過去，所以背光面也打得到。
   準心移到哪裡，它就拖著重量慢慢甩過去；沒人管它時自己蛇行 */
const FN=11;
const ropes=new Pool(()=>{const g=new THREE.InstancedBufferGeometry(),s=new THREE.PlaneGeometry(1,1,1,90).translate(0,.5,0);g.index=s.index;g.setAttribute('position',s.attributes.position);g.setAttribute('aI',new THREE.InstancedBufferAttribute(Float32Array.from({length:FN},(_,i)=>i),1));g.instanceCount=FN;
 const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{uS:{value:new V3(1,0,0)},uH:{value:new V3(0,1,0)},uM:{value:new V3(0,0,1)},uR:{value:1},uF:{value:6},uZ:{value:1},uHead:{value:0},uTail:{value:0},uN:{value:1},uTime:U.uTime},
  vertexShader:`attribute float aI;uniform vec3 uS,uH,uM;uniform float uR,uF,uZ,uTime;varying vec2 q;varying float vD,vI;
vec3 path(float t){float e=1.-pow(1.-t,2.2),r=uR+(uF-uR)*pow(1.-t,1.9);return normalize(mix(uS,uH,e)+uM*4.*e*(1.-e)*(1.+.12*sin(uTime*1.7+t*6.)))*r;}
void main(){float t=position.y;vec3 p=path(t),n=normalize(path(t+.004)-path(t-.004)),e=normalize(cross(n,vec3(.31,.93,.19))),f=cross(n,e);float k=fract(aI*.618+.13),o=step(7.5,aI),h=aI*2.399+t*mix(15.,7.,o)*(1.+.3*k)-uTime*mix(3.4,1.6,o),fat=pow(sin(3.14159*clamp(t,.02,1.)),.7);
 float R=uZ*(aI<.5?0.:mix(.030+.050*k,.12+.10*k,o))*(fat+.10)*(1.+.35*sin(t*23.+uTime*2.+aI*4.));p+=(e*cos(h)+f*sin(h))*R;vec3 v=cameraPosition-p;vD=length(v);vI=aI;
 float w=uZ*(aI<.5?.30:mix(.034+.030*k,.022,o))*(.30+.70*fat);w=max(w,vD*.0016);q=vec2(position.x*2.,t);gl_Position=projectionMatrix*viewMatrix*vec4(p+normalize(cross(n,v))*position.x*w,1.);}`,
  fragmentShader:`precision highp float;varying vec2 q;varying float vD,vI;uniform float uHead,uTail,uTime,uN;${NOISE}${RAMP}
void main(){float x=abs(q.x),t=q.y,n=vn(vec3(q.x*1.4+vI*7.,t*34.-uTime*5.,vI*3.)),m=vn(vec3(q.x*3.+vI*5.,t*110.-uTime*13.,uTime));float a=smoothstep(uHead,uHead-.05,t+(n-.5)*.05)*smoothstep(uTail-.02,uTail+.06,t+(n-.5)*.08)*smoothstep(.16*uN,.75*uN,vD)*smoothstep(0.,.08,t);if(a<.004)discard;
 if(vI<.5){gl_FragColor=vec4(hot(.30)*exp(-x*x*5.)*smoothstep(1.,.7,x)*.055*(.4+n)*a,1.);return;}
 float gap=smoothstep(.26,.60,n*.65+m*.35),c=exp(-x*x*(4.+5.*m))*gap;float T=.24+.62*c*(.55+.6*m)+.16*smoothstep(.86,1.,t);gl_FragColor=vec4(hot(T)*c*(vI>7.5?.42:.62)*smoothstep(1.,.75,x)*a,1.);}`}));m.frustumCulled=false;m.renderOrder=5.2;scene.add(m);return m});
function flare(n){const F=n.foe,m=ropes.get(),u=m.material.uniforms,IN=.8,SW=F?1.5:2.8,OUT=.45,A=ship.bow(),snd=sfx.play('flare',{gain:F?.8:1.05,prio:true}),o={f:F||null},end=new V3(),bow=Math.random()<.5?-1:1,c=n.clone(),dir=tangent(n),go2=dir.clone(),g0=new V3(),pr=n.clone(),dq=new V3();let t=0,hitT=false,acc=0;ship.kick(1);
 // 路徑往旁邊鼓出的方向在出手時就定好，落點繞著星球走時整條才不會突然甩到另一側
 const M=new V3();{const h=(F?F.w:toWorld(n)).clone().normalize(),d=clamp(h.dot(SUN),-1,1),T=h.clone().addScaledVector(SUN,-d);if(T.lengthSq()<.02)T.copy(tangent(SUN));T.normalize();M.copy(T).multiplyScalar(.12+.62*(1-d)/2).addScaledVector(new V3().crossVectors(SUN,T),bow*.30)}
 const lay=w=>{const l=w.length();u.uS.value.copy(SUN);u.uH.value.copy(w).divideScalar(l);u.uM.value.copy(M);u.uR.value=l;u.uF.value=l+5;u.uN.value=clamp(camera.position.distanceTo(w)*.8,.03,1)};
 end.copy(F?F.w:toWorld(n));lay(end);
 // 錨：一點亮光拖著尾巴往恆星飛去
 for(let i=0;i<34;i++){const d=SUN.clone().multiplyScalar(rnd(1.5,5)*ship.rs+rnd(0,.3)).add(rvec(.08*ship.rs));parts.emit(K.MOTE,A.x,A.y,A.z,d.x,d.y,d.z,rnd(.3,.8),rnd(.004,.009)*ship.rs,3.4,1.9,.7)}
 entities.push(dt=>{t+=dt;if(deny()||t>IN+SW+OUT){ropes.put(m);if(deny())snd.stop(.2);return false}
  const x=t/IN,s=clamp((t-IN)/SW,0,1),go=t>=IN&&t<IN+SW;
  if(F){foes.chase(o,end)}else{
   if(go){ // 拖著走：在準心周圍畫不規則的 8 字，準心移開就甩過去；沒有準心可跟時沿原方向蛇行
    const fly=rig.mode==='flight',m=Math.min(1,(camera.position.length()-1)*1.1),live=fly||input.down||input.over&&!input.touch,h=live&&!ui.on?hitAt(...aimAt()):null,v=t-IN;
    if(h){g0.copy(toLocal(h)).addScaledVector(dir,.17*m*Math.sin(v*2.9)).addScaledVector(dq.crossVectors(n,dir),.12*m*Math.sin(v*4.7)).normalize();const g=g0.angleTo(c);if(g>1e-4){dq.copy(g0).addScaledVector(c,-g0.dot(c)).normalize();c.addScaledVector(dq,Math.min(g*(fly?10:4.5),fly?3:1.15)*dt).normalize()}}
    else{dq.crossVectors(c,go2);go2.addScaledVector(dq,Math.sin(v*5.2)*dt*3.6).addScaledVector(c,-go2.dot(c)).normalize();c.addScaledVector(go2,.36*dt).normalize();go2.addScaledVector(c,-go2.dot(c)).normalize()}}
   end.copy(toWorld(c))}
  lay(end);const k=F?clamp(foes.a,.1,1)*.75:lerp(.05,1,sstep(.05,1.3,camera.position.distanceTo(end)));u.uZ.value=k*(1+.12*Math.sin(t*19));u.uHead.value=1.06*sstep(0,1,x*x*.7+x*.3);u.uTail.value=t>IN+SW?sstep(0,1,(t-IN-SW)/OUT)*1.1:-.1;
  if(!go)return;const sp=nearK(end),w=end;
  if(!hitT){hitT=true;pr.copy(c);if(F){foes.boom(w,.5*foes.a,60,.9)}else{impact(c,HIT.lash);if(deny())return}}
  if(F){for(const e of[...foes.list]){const d=e.w.distanceTo(w);if(e===o.f)foes.hurt(e,dt*170);else if(d<1.1*foes.a){foes.hurt(e,dt*75);if(Math.random()<dt*30){_s.lerpVectors(w,e.w,Math.random()).add(rvec(.05*foes.a));parts.emit(K.MOTE,_s.x,_s.y,_s.z,0,0,0,rnd(.1,.25),.014*foes.a,3.6,1.7,.5)}}}if(Math.random()<dt*50)foes.sparks(w,2);parts.emit(K.GLOW,w.x,w.y,w.z,0,0,0,.05,rnd(.10,.14)*foes.a,2.6,1.15,.3);return}
  const R={area:0,deep:0,kill:0},N=Math.min(6,Math.ceil(pr.angleTo(c)/.017));for(let i=1;i<=N;i++){const q=scars.stamp(_s.copy(pr).lerp(c,i/N).normalize(),{r:.040*TUNE.crater,depth:.30,heat:1,jag:.62,dark:2,rays:5,rayLen:.5});R.area+=q.area;R.deep+=q.deep;R.kill+=q.kill}pr.copy(c);damage(R,dt*1.5);if(surf.iced(c)){store.s.iced++;damage({area:0,deep:0,kill:0},dt*1.6)}if(deny())return;
  fx.light(c,{h:.11*sp+.02,c:[7*sp,3.1*sp,.9*sp],d:.16,f:12/sp});fx.shake=Math.max(fx.shake,.16);if(foes.list.length)foes.boom(w,.22*Math.max(.3,sp),dt*160,0);
  // 磁力線：火花沿著弧線跳出去再落回來
  for(let i=dt*190;i>0;i--)if(Math.random()<i){const d=tangent(w).multiplyScalar(rnd(.15,.75)).addScaledVector(w,rnd(.35,1.25)).multiplyScalar(sp);parts.emit(K.SPARK,w.x,w.y,w.z,d.x,d.y,d.z,rnd(.4,1.2),rnd(.003,.007),4.8,2.4,.75)}
  if((acc+=dt)>.045){acc=0;const d=tangent(w).multiplyScalar(rnd(.05,.3)*sp).addScaledVector(w,rnd(.1,.45)*sp);parts.emit(K.FIRE,w.x*1.004,w.y*1.004,w.z*1.004,d.x,d.y,d.z,rnd(.3,.7),rnd(.035,.06)*sp,2.6,1.15,.32);if(Math.random()<.4)parts.emit(K.SMOKE,w.x*1.004,w.y*1.004,w.z*1.004,d.x*.6,d.y*.6,d.z*.6,rnd(1,2.2),rnd(.04,.08)*sp,.05,.04,.036);if(Math.random()<.3)rocks.emit(w,rvec(.35).addScaledVector(w,rnd(.6,1.2)).multiplyScalar(sp),rnd(.003,.008)*sp,1)}})}

/* 12 自律獵機群：六架小獵機。平時在落點上空盤旋、輪流俯衝掃射；有敵人就全部撲過去。
   十秒後彈藥用完，最後一次俯衝直接撞上去 */
const DRONE=armPart((add,L,cy)=>{const H=PI/2;L(0,[[-.50,.035,.030,.4],[-.30,.10,.065,.4],[.05,.15,.085,.4],[.30,.12,.075,.4]],0,0,0,H);L(1,[[.28,.10,.060,.4],[.40,.085,.055,.4]],0,0,0,H);L(3,[[-.16,.128,.074,.4],[-.09,.139,.080,.4]],0,.004,0,H);L(1,[[-.42,.030,.018,.4],[-.05,.050,.020,.4]],0,.075,0,H);
 for(const s of[-1,1]){L(6,[[0,.13,.020,.4,0,0],[.26,.07,.012,.4,.16,0]],s*.10,.0,.02,0,s>0?0:PI,-H*.86);L(1,[[0,.030,.030,.4],[.42,.024,.024,.4]],s*.34,-.02,.20,-H);add(cy(.012,.012,.16,6),2,s*.34,-.02,-.28,H);L(0,[[0,.012,.075,.4],[.19,.010,.045,.4,0,.05]],s*.075,.06,.24,0,0,-s*.45);add(cy(.040,.034,.03,10),5,s*.055,0,.405,H)}
 add(cy(.026,.030,.03,8),4,0,-.035,-.40,H)});
const hive={MAX:12,LIFE:10,list:[],site:new V3(0,1,0),m:new THREE.Matrix4(),x:new V3(),y:new V3(),z:new V3(),d:new V3(),w:new V3(),s:new V3(),q:new THREE.Quaternion(),snd:0,mesh:new THREE.InstancedMesh(DRONE,armMat(),12),run:(dt,rd)=>hive.step(dt),
 cp:new V3(),cv:new V3(),ct:false,end(){this.ct=false;this.list.length=0;this.mesh.count=0;return false},
 foe(o){const E=foes.list;if(!E.length)return null;let b=null,m=1e9;for(const f of E){if(f.st==='gone')continue;const d=f.w.distanceTo(o.p)+(f===o.f?-.4:0)*foes.a+(o.i%2&&f===foes.lock?-.6*foes.a:0);if(d<m){m=d;b=f}}return b},
 step(dt){const L=this.list,M=this.mesh,C=camera.position;if(deny()||!univ.focus)return this.end();if(!L.length)return this.end();
  const alt=C.length()-1,Z=clamp(alt*.95,.17,1),a=foes.a;let c=toWorld(this.site);
  // 飛行中隊形跟著玩家走：盤旋中心永遠在前方不遠處，阻力也以玩家的速度為準
  const fly=rig.mode==='flight',cv=this.cv;if(dt>0&&this.ct){cv.subVectors(C,this.cp).divideScalar(dt);if(cv.length()>6)cv.set(0,0,0)}this.cp.copy(C);this.ct=true;
  if(fly){const f=this.d.set(0,0,-1).applyQuaternion(camera.quaternion);this.site.copy(toLocal(C.clone().addScaledVector(f,1.15*Z).normalize()));c=toWorld(this.site)}
  const e1=this.x.set(0,1,0).cross(c);if(e1.lengthSq()<.01)e1.set(1,0,0).cross(c);e1.normalize();const E1=e1.clone(),E2=new V3().crossVectors(c,E1),P=new V3(),T=new V3();
  for(let i=L.length-1;i>=0;i--){const o=L[i];o.t+=dt;if(o.t<0)continue;if(!o.go){o.go=true;o.p.copy(ship.pod(o.side,o.i%3-1));const q=ship.g.quaternion,r=ship.rs;o.v.set(o.side*rnd(1.1,1.6),rnd(.3,.9),-rnd(.5,1.2)).applyQuaternion(q).multiplyScalar(r*1.3);sfx.play('drone',{gain:.34,rate:rnd(.92,1.12),pan:o.side*.4})}
   const f=o.f=this.foe(o),die=o.t>this.LIFE+o.i*.16,ang=o.ph+o.t*o.w;
   // 敵人跟著玩家一起飛：阻力要以敵人的速度為準，獵機才咬得住
   if(f){if(f===o.of&&dt>0)o.tv.subVectors(f.w,o.fp).divideScalar(dt);o.fp.copy(f.w);o.of=f}else{o.of=null;if(fly)o.tv.copy(cv);else o.tv.multiplyScalar(Math.exp(-dt*4))}
   if(f)T.copy(f.w);else{if(!o.n||o.nt<=0){let b=null,m=1e9;for(let k=0;k<3;k++){const n=this.site.clone().addScaledVector(tangent(this.site),rnd(.02,.30)*Z).normalize(),s=scars.scarAt(n)[0];if(s<m){m=s;b=n}}o.n=b;o.nt=rnd(1.1,1.9)*(fly?.45:1)}o.nt-=dt;T.copy(toWorld(o.n))}
   if(die){ // 最後一衝
    o.x=(o.x||0)+dt/.62;if(!o.p1){o.p1=o.p.clone();sfx.play('drone',{gain:.3,rate:1.6})}const x=Math.min(1,o.x);this.w.copy(o.p);P.copy(o.p1).lerp(T,x*x);if(!f)P.addScaledVector(c,Math.sin(x*PI)*.06*Z);o.p.copy(P);if(dt>0)o.v.subVectors(o.p,this.w).divideScalar(dt);
    if(x>=1){L[i]=L[L.length-1];L.pop();if(f)foes.boom(T,.28*a,60,.7);else impact(o.n,HIT.sting);sfx.play('missile',{gain:.5,rate:rnd(1.1,1.4),pan:clamp(T.x*.5,-1,1)});if(deny())return this.end();continue}}
   else{if(f){const r=(f.kind==='mech'?.36:.30)*a;P.copy(f.w).addScaledVector(this.y.set(1,0,0).applyQuaternion(foes.q),Math.cos(ang)*r).addScaledVector(this.y.set(0,1,0).applyQuaternion(foes.q),(.5+.35*Math.sin(ang*1.3))*r).addScaledVector(this.y.set(0,0,1).applyQuaternion(foes.q),Math.sin(ang)*r)}
    else{const r=(.17+.05*(o.i%3))*Z,dv=o.nt<.75?1:0;o.dv=(o.dv||0)+(dv-(o.dv||0))*(1-Math.exp(-dt*4));P.copy(c).multiplyScalar(1+(fly?.42+.09*(o.i%3):.17+.03*(o.i%3))*Z).addScaledVector(E1,Math.cos(ang)*r).addScaledVector(E2,Math.sin(ang)*r).lerp(this.y.copy(T).multiplyScalar(1+.055*Z),o.dv*.6)}
    // 彈簧追位置：越遠拉得越用力，所以玩家加速時也跟得上
    this.y.subVectors(P,o.p);const l=this.y.length();o.v.sub(o.tv).addScaledVector(this.y,dt*(f?30:22)).multiplyScalar(Math.exp(-dt*5.2)).add(o.tv);o.p.addScaledVector(o.v,dt);const r=o.p.length();if(r<1.02)o.p.multiplyScalar(1.02/r);
    // 不貼到鏡頭前面
    this.y.subVectors(o.p,C);const n=this.y.length(),mn=Math.min(.30,alt*.75);if(n<mn&&o.t>.6)o.p.addScaledVector(this.y,(mn-n)/Math.max(n,1e-4)*Math.min(1,dt*7));
    o.cd-=dt;if(o.cd<=0&&o.t>.7&&l<(f?1.2*a:.9*Z)){o.sh=(o.sh||0)+1;o.cd=o.sh%4?.085:rnd(.5,.85);if(f){tracers.add({A:o.p.clone(),f,sz:.7,hit:(w,q)=>{if(foes.live(q.f)){foes.hurt(q.f,9);foes.sparks(w,2)}}})}else{const n=o.n.clone().addScaledVector(tangent(o.n),rnd(0,.028)*Z).normalize();tracers.add({A:o.p.clone(),n,sz:.7,hit:(w,q)=>{nick(q.n,.0105,.038)}})}
     o.fl=1;if(clock-this.snd>.10){this.snd=clock;sfx.play('bolt',{gain:.13,rate:rnd(1.7,2.1),pan:clamp(o.p.x*.5,-1,1)})}}}
   // 朝向：看著目標，轉彎時往內側傾
   this.y.subVectors(T,o.p).normalize();const sp=o.v.length();this.z.copy(o.v).multiplyScalar(sp>1e-4?1/sp:0).lerp(this.y,die?1:o.fl>.05?.8:.35).normalize();if(this.z.lengthSq()<.5)this.z.copy(this.y);o.fl=Math.max(0,(o.fl||0)-dt*2.5);o.fw.lerp(this.z,1-Math.exp(-dt*11)).normalize()}
  let k=0;for(const o of L){if(!o.go)continue;const d=o.p.distanceTo(C),s=.105*clamp(d/1.35,.035,1)*sstep(0,.35,o.t+.05),z=this.z.copy(o.fw).negate(),u=this.y.copy(o.p).normalize().addScaledVector(this.d.subVectors(o.v,o.lv),.0).normalize(),x=this.x.crossVectors(u,z).normalize();this.d.copy(o.v).sub(o.lv);const bank=clamp(-this.d.dot(x)*3.2/Math.max(.2,Z),-1,1);o.bk+=(bank-o.bk)*(1-Math.exp(-dt*6));o.lv.lerp(o.v,1-Math.exp(-dt*5));u.crossVectors(z,x);this.m.makeBasis(x,u,z);this.q.setFromRotationMatrix(this.m).multiply(_q.setFromAxisAngle(_s.set(0,0,1),o.bk));
   this.m.compose(o.p,this.q,this.s.setScalar(s));M.setMatrixAt(k++,this.m);if(dt>0){const b=this.d.copy(o.fw).multiplyScalar(-.42*s).add(o.p);parts.emit(K.MOTE,b.x,b.y,b.z,0,0,0,rnd(.16,.34),s*rnd(.07,.11),.7,1.7,2)}}
  M.count=k;M.instanceMatrix.needsUpdate=true}};
hive.mesh.count=0;hive.mesh.frustumCulled=false;scene.add(hive.mesh);
function drones(n){const H=hive,L=H.list;H.site.copy(n.foe?toLocal(n.foe.w):n);ship.kick(.8);whoosh();
 // 同時最多兩隊；再放就把舊的補滿時間
 const add=Math.min(6,H.MAX-L.length);for(let i=0;i<add;i++)L.push({i,side:i%2?1:-1,t:-i*.09,p:new V3(),v:new V3(),lv:new V3(),tv:new V3(),fp:new V3(),fw:new V3(0,0,-1),ph:i/6*TAU,w:rnd(1.7,2.3)*(i%2?1:-1),cd:rnd(0,.5),nt:0,bk:0});if(add<6)for(const o of L)if(o.t>1&&!o.p1)o.t=1;hold(H.run)}
