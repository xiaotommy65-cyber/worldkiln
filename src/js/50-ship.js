/* ───────────── 星際艦「執窯者」─────────────
   原創造型：音叉狀雙艏（光束在兩叉之間聚焦）＋艦身中段的環形窯爐＋兩側彈艙。
   艦艇位置由鏡頭推算（鏡頭座標系內的固定偏移＋慣性延遲），所以切換渲染原點時不會抖動。 */
const ship=new class{
 constructor(){
  let bn=0;const P=[],M=[],BN=[],m4=new THREE.Matrix4(),e=new THREE.Euler(),q=new THREE.Quaternion(),v=new V3(),r=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(4242);
  const add=(g,mat,x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{if(g.index)g=g.toNonIndexed();m4.compose(new V3(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),new V3(sx,sy,sz));const a=g.attributes.position;for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(m4);P.push(v.x,v.y,v.z);M.push(mat);BN.push(bn)}};
  const box=new THREE.BoxGeometry(1,1,1),cyl=(a,b,h,n=12,o=false)=>new THREE.CylinderGeometry(a,b,h,n,1,o),H=PI/2;
  add(cyl(.013,.021,.17,8),0,0,0,.055,H);add(cyl(.021,.015,.05,8),0,0,0,.155,H);add(cyl(.008,.013,.05,8),1,0,0,-.05,H);   // 主梁
  bn=1;add(new THREE.TorusGeometry(.064,.0105,8,40),0,0,0,.045);add(new THREE.TorusGeometry(.0525,.0034,6,40),2,0,0,.045);         // 環形窯爐
  for(let i=0;i<24;i++){const a=i/24*TAU;add(box,i%4?0:1,Math.cos(a)*.0755,Math.sin(a)*.0755,.045,0,0,a,.007,.010,.026)}
  for(let i=0;i<4;i++){const a=i*H+H/2;add(box,0,Math.cos(a)*.037,Math.sin(a)*.037,.045,0,0,a,.044,.007,.016)}
  for(const s of[-1,1]){                                                                                                    // 音叉雙艏、彈艙、散熱翼
   const k=s>0?1:0;bn=2+k;add(box,0,s*.021,0,-.012,0,s*.10,0,.030,.014,.05);add(box,0,s*.0285,0,-.098,0,-s*.03,0,.0095,.018,.15);add(box,1,s*.0285,.0105,-.10,0,-s*.03,0,.0065,.004,.13);add(box,2,s*.0225,0,-.11,0,-s*.03,0,.0022,.006,.11);
   add(new THREE.ConeGeometry(.0085,.04,6),0,s*.0262,0,-.192,-H);add(new THREE.OctahedronGeometry(.0052),2,s*.0225,0,-.176);
   bn=4+k;add(box,0,s*.093,-.002,.055,0,0,0,.024,.022,.082);add(box,1,s*.093,.0105,.058,0,0,0,.018,.003,.066);for(let i=0;i<3;i++)add(cyl(.0028,.0028,.006,8),2,s*.093+(i-1)*.0068,-.002,.013,H);bn=23+k;add(box,0,s*.093,-.0015,.0088,0,0,0,.0235,.0205,.0026);add(box,6,s*.093,-.0085,.0073,0,0,0,.0235,.0030,.0010);add(cyl(.0014,.0014,.024,6),5,s*.093,.0092,.0092,0,0,H);
   bn=6+k;const F=(m,l,d,rz,z)=>add(mecha.loft([[0,.0022,d,.3],[l*.45,.0018,d*.86,.3,0,l*.12],[l,.0006,d*.16,.3,0,l*.42]]),m,s*.024,-.014,z,.0,0,-s*rz);
   F(1,.098,.021,1.95,.092);F(0,.074,.014,2.28,.112);F(6,.056,.0085,1.62,.120);add(cyl(.008,.008,.03,8),5,s*.024,-.014,.105,H)}
  bn=0;add(cyl(.011,.016,.05,6),0,0,.029,.085,H);add(box,4,0,.0385,.068,.25,0,0,.017,.0055,.012);add(box,0,0,.05,.10,-.5,0,0,.0024,.03,.012); // 艦橋
  [[0,.017,1],[-.019,-.011,1],[.019,-.011,1]].forEach(([x,y,k],i)=>{bn=20+i;add(cyl(.0085,.0085,.012,10),5,x,y,.174,H);add(cyl(.010*k,.0155*k,.034,14,true),0,x,y,.193,H);add(new THREE.CircleGeometry(.0112*k,14),3,x,y,.190)});bn=0;
  for(let i=0;i<90;i++){const a=r()*TAU,z=-.03+r()*.2,R=.0165+.003*r();add(box,r()<.12?1:0,Math.cos(a)*R,Math.sin(a)*R,z,0,0,a,.004+.004*r(),.003+.008*r(),.004+.016*r())}
  mecha.build(add,i=>bn=i);
  const g=new THREE.BufferGeometry();g.setAttribute('aB',new THREE.Float32BufferAttribute(BN,1));g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('aM',new THREE.Float32BufferAttribute(M,1));
  this.u={uSunW:{value:SUN},uSunC:{value:new V3(1,1,1)},uCh:{value:0},uTh:{value:0},uFill:{value:new V3()},uFd:{value:new V3(0,0,-1)},uTime:{value:0},uB:{value:mecha.M},uEdge:{value:0},uFt:{value:0},
   tS0:{value:null},tS1:{value:null},uSkyM:{value:0},uC0:{value:new THREE.Vector4()},uGnd:{value:new V3()},uGlow:{value:new V3()},uAirC:{value:new V3()},uE:{value:new THREE.Matrix3()},tSh:{value:null},uShOn:{value:0},uShM:{value:new THREE.Matrix4()}};
  this.hull=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:this.u,side:THREE.DoubleSide,vertexShader:`attribute float aM,aB;uniform mat4 uB[32];uniform float uEdge;uniform mat4 uShM;varying float vM,vB;varying vec3 vO,vW,vS;void main(){vM=aM;vB=aB;vO=position;vec3 p=position;if(aM>7.5)p.y=-.019+(p.y+.019)*uEdge;vec4 l=uB[int(aB+.5)]*vec4(p,1.);vS=(uShM*l).xyz;vec4 w=modelMatrix*l;vW=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`,
   fragmentShader:`/*@glsl ship.frag*/`}));
  // 尾焰：每片記住自己從哪個噴口、往哪個方向噴；aJ 0 主噴口 1 機甲小腿噴口
  const f={o:[],d:[],t:[],b:[],j:[]};for(const[x,y,z,dx,dy,dz,k,b,j]of[[0,.017,.186,0,0,1,1,20,0],[-.019,-.011,.186,0,0,1,1,21,0],[.019,-.011,.186,0,0,1,1,22,0],[0,-.0655,.026,0,-.94,.34,.62,17,1],[0,-.0655,.026,0,-.94,.34,.62,18,1]]){const D=new V3(dx,dy,dz),X=new V3(1,0,0),Y=new V3().crossVectors(D,X),c=new THREE.CylinderGeometry(.0125*k,.0008,1,14,10,true).toNonIndexed(),a=c.attributes.position;
   for(let i=0;i<a.count;i++){const u=a.getX(i),v=a.getZ(i);f.o.push(x+X.x*u+Y.x*v,y+X.y*u+Y.y*v,z+X.z*u+Y.z*v);f.d.push(dx,dy,dz);f.t.push(.5-a.getY(i));f.b.push(b);f.j.push(j)}}
  const fg=new THREE.BufferGeometry();for(const[n,k,w]of[['position','o',3],['aD','d',3],['aT','t',1],['aB','b',1],['aJ','j',1]])fg.setAttribute(n,new THREE.Float32BufferAttribute(f[k],w));
  this.flame=new THREE.Mesh(fg,new THREE.ShaderMaterial({uniforms:this.u,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,vertexShader:`attribute vec3 aD;attribute float aT,aB,aJ;uniform float uTh,uFt;uniform mat4 uB[32];varying vec3 vO;varying float vT;void main(){vO=position;vT=aT;float h=mix(uTh,uFt,aJ);gl_Position=projectionMatrix*modelViewMatrix*uB[int(aB+.5)]*vec4(position+aD*aT*(.012+h*mix(.17,.12,aJ)),1.);if(h<.02&&aJ>.5)gl_Position=vec4(2.,2.,2.,1.);}`,
   fragmentShader:`precision highp float;varying vec3 vO;varying float vT;uniform float uTh,uTime;${NOISE}void main(){float t=vT,n=vn(vec3(vO.xy*160.,t*7.-uTime*22.));gl_FragColor=vec4(mix(vec3(.9,1.5,1.7),vec3(.15,.42,.8),t)*(1.-t)*(1.-t)*(.35+n*.9)*(.25+uTh*1.1),1.);}`}));
  this.flame.renderOrder=7;this.hull.material.transparent=true;this.hull.renderOrder=4.6; // 排在大氣之後畫，貼地飛時機體才不會被大氣染成半透明
  this.g=new THREE.Group();this.g.add(this.hull,this.flame);this.hull.frustumCulled=this.flame.frustumCulled=false;scene.add(this.g);
  this.rs=1;this.cen=1;this.ch=0;this.th=0;this.off=new V3();this.stun=0;this.pq=new THREE.Quaternion();this.dq=new THREE.Quaternion();this.eu=new THREE.Euler();
  this.mech=false;this.m=0;this.fly=0;this.hot=0;this.tgt=new V3(0,0,-1);this._t=new V3();this._h=new V3();this._q=new THREE.Quaternion()}
 // 自己的影子：從太陽方向把機體畫進一張小貼圖。座標用艦體自己的，低空縮到很小時也不會失準
 shade(){const n=GFX.shadow,on=n&&this.hull.visible&&this.g.visible;this.u.uShOn.value=on?1:0;if(!on)return;const S=this.sh||=(()=>{const rt=new THREE.WebGLRenderTarget(n,n,{type:THREE.HalfFloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),sc=new THREE.Scene(),m=new THREE.Mesh(this.hull.geometry,new THREE.ShaderMaterial({uniforms:this.u,side:THREE.DoubleSide,vertexShader:`attribute float aM,aB;uniform mat4 uB[32],uShM;uniform float uEdge;void main(){vec3 p=position;if(aM>7.5)p=vec3(9.);gl_Position=uShM*uB[int(aB+.5)]*vec4(p,1.);}`,fragmentShader:`void main(){gl_FragColor=vec4(1.-gl_FragCoord.z);}`}));m.frustumCulled=false;sc.add(m);return{rt,sc,cam:new THREE.Camera(),x:new V3(),y:new V3(),z:new V3()}})();
  const z=S.z.copy(SUN).applyQuaternion(this._q.copy(this.g.quaternion).invert()).normalize(),x=S.x.set(Math.abs(z.y)>.9?1:0,Math.abs(z.y)>.9?0:1,0).cross(z).normalize(),y=S.y.crossVectors(z,x),k=1/.30,e=this.u.uShM.value;
  e.set(x.x*k,x.y*k,x.z*k,0,y.x*k,y.y*k,y.z*k,0,-z.x*k,-z.y*k,-z.z*k,0,0,0,0,1);this.u.tSh.value=null;renderer.setRenderTarget(S.rt);renderer.clear();renderer.render(S.sc,S.cam);renderer.setRenderTarget(null);this.u.tSh.value=S.rt.texture}
 // 機體反射的環境：目前的星空、腳下星球的顏色與發光、空氣
 light(){const u=this.u,f=univ.focus,on=f&&game.mode!=='dead';u.tS0.value=skyU.t0.value;u.tS1.value=skyU.t1.value;u.uSkyM.value=skyU.uMix.value;const C=camera.position;u.uC0.value.set(C.x,C.y,C.z,on?1:0);if(!on)return;
  const G=GROUND[f.type],t=f.tint||[1,1,1],s=1-U.uFrac.value*.5,d=U.uFrac.value;u.uGnd.value.set(G[0]*t[0]*s,G[1]*t[1]*s,G[2]*t[2]*s);u.uGlow.value.set(G[3]+d*.22,G[4]+d*.055,G[5]+d*.008);u.uAirC.value.set(...f.atm).multiplyScalar(LOOKS[f.type].air*.8)}
 at(x,y,z){return new V3(x,y,z).applyMatrix4(this.g.matrixWorld)}           // 艦體座標 → 渲染座標
 bow(){return this.on(this.m>.5?3:0,this.m>.5?.0225:0,0,-.205)}             // 光束與彈體的起點：艦艏，機甲形態時是步槍口
 on(b,x,y,z){return new V3(x,y,z).applyMatrix4(mecha.M[b]).applyMatrix4(this.g.matrixWorld)}
 pod(s,k){motion.open(s);return this.on(s>0?5:4,s*.093+k*.0068,-.002,.008)}
 morph(on=!this.mech,now){if(on===this.mech&&!now)return;this.mech=on;store.s.mech=on?1:0;store.mark='';if(now){this.m=on?1:0;return}this.kick(.9);sfx.play('morph',{gain:.9,prio:true});buzz([14,60,18,90,30])}
 kick(k){this.ch=Math.max(this.ch,k);if(this.m>.5)mecha.jolt(k)}
 // alt：鏡頭離地高度（星球半徑）；同比縮放偏移與艦身 → 螢幕大小不變，低空也不會插進地表
 update(rd,alt,thr,bank){const q=camera.quaternion,X=motion,W=X.w,R=rig;this.rs=alt==null?1:clamp(alt*.42,.034,1);this.ch*=Math.exp(-rd*4);this.th+=(thr*(1-W.brake)*(1-W.stun*.8)-this.th)*(1-Math.exp(-rd*(thr>this.th?7:4)));
  this.dq.copy(this.pq).invert().multiply(q);this.pq.copy(q);const iv=rd>0?1/rd:0,sg=this.dq.w<0?-1:1,yaw=clamp(this.dq.y*2*sg*iv,-2.5,2.5),pit=clamp(this.dq.x*2*sg*iv,-2.5,2.5),fl=R.mode==='flight'||R.mode==='warp';
  X.update(rd,{yaw,pit,roll:bank||0,steer:R.mode==='flight'?clamp(R.cy*.62,-1,1):clamp(yaw*.42,-.9,.9),nf:fl?R.nf||0:0,ns:fl?R.ns||0:R.os||0});
  this.m=clamp(this.m+(this.mech?1:-1)*rd/(CALM?.2:1.15),0,1);const e=sstep(.1,.95,this.m),spin=CALM?0:Math.sin(this.m*PI),t=this.u.uTime.value+=rd,nar=camera.aspect<.8?.66:.84,s=this.rs*nar,c=this.cen+=((R.mode==='orbit'||R.mode==='dock'?1:0)-this.cen)*(1-Math.exp(-rd*2.2)),sx=c*.2*Math.min(1,camera.aspect/1.55),nx=input.touch?0:input.nx,ny=input.touch?0:input.ny;
  const mx=c*(LOW.matches?.17:.27*Math.pow(Math.min(1,camera.aspect/1.55),1.7)),I=1-c*.55;this.fly+=(clamp(R.mode==='orbit'?0:R.mode==='warp'?1:.25+Math.abs(thr)*1.1,0,1)-this.fly)*(1-Math.exp(-rd*3));
  // 位置：轉彎時被甩向外側、加速時往前衝、煞車時往後靠；躍遷途中跟著搖桿在航道裡游移
  const y=X.yaw.x,p=X.pit.x,u=clamp(X.surge.x,-1.5,1.5),v=clamp(X.side.x,-1.5,1.5),wx=R.wx||0,wy=R.wy||0,nw=Math.min(1,camera.aspect/1.2);
  this.off.set(lerp(sx,mx,e)+(y*.075+v*.09+wx*.24)*nw+Math.sin(t*.7)*.0025,lerp(-.168-c*.012,lerp(-.135,-.215,this.fly),e)-p*.045+wy*.17-W.coil*.045+W.turn*.05+Math.sin(t*1.1)*lerp(.002,.004,e)+spin*.045,-1.05-this.th*.05-u*.055*I-W.dash*.05+W.coil*.12).multiplyScalar(this.rs);
  this.g.position.copy(camera.position).add(this.off.applyQuaternion(q));
  // 姿態：傾身（lean）比實際轉向（yaw）早到；側閃的桶滾、躍遷掉頭與失控的翻滾疊在最外層
  const sh=X.shake.x,st=W.stun,rol=(y*.24+X.lean.x*.46-v*.30)*lerp(1,.62,e)-sx*.5*(1-e)+(this.mech?1:-1)*spin*.35+X.roll*(1-e)*(1-cockpit.k)+(R.wr||0)+sh*.25+st*Math.sin(t*3.1)*.7;
  this.g.quaternion.copy(q).multiply(this.dq.setFromEuler(this.eu.set(lerp(.05+c*.1+ny*.13*c,.03+ny*.05,e)-p*.20+wy*.22-u*.10*(1-e)+st*Math.sin(t*2.3)*.5,lerp(sx*1.9-nx*.2,.34*c+mx*.9-nx*.08,e)-y*.24-wx*.30+X.flip*PI*(1-e)*(1-cockpit.k)+st*Math.sin(t*1.7+1)*.6,rol,'YXZ')));
  let S=s*lerp(1,lerp(1.04,.84,this.fly),e);this.rd=rd;cockpit.update(rd);
  // 第一人稱：把機體往鏡頭拉，直到眼睛的位置和鏡頭重合；靠近時藏起外殼，改由座艙那一層畫
  if(cockpit.k>0){const f=sstep(0,.7,cockpit.k);S=lerp(S,this.rs,f);this.g.quaternion.slerp(q,f*.72);const E=this._h.copy(cockpit.at()).multiplyScalar(S).applyQuaternion(this.g.quaternion);this.g.position.lerp(E.negate().add(camera.position),f);this.hull.visible=this.flame.visible=cockpit.k<.62}
  this.g.scale.setScalar(S);blade.dt=rd;blade.place(this,s);this.g.updateMatrixWorld(true);
  // 舉槍：開火中與開火後兩秒都對準目標
  this.hot=input.down||this.ch>.25?2:Math.max(0,this.hot-rd);if(this.m>0){let h=null;if(rig.mode==='orbit'||rig.mode==='flight'){const[x,y]=aimAt();h=foes.lock?foes.lock.w:hitAt(x,y);if(!h){const r=ray(x,y);h=this._h.copy(r.o).addScaledVector(r.d,6)}}if(h)this._t.copy(h);else this._t.set(0,0,-6).applyQuaternion(q).add(camera.position);this._t.sub(this.on(12,0,0,0)).applyQuaternion(this._q.copy(this.g.quaternion).invert()).normalize();this.tgt.lerp(this._t,1-Math.exp(-rd*14)).normalize()}
  mecha.pose(rd,{eye:cockpit.k,m:this.m,fly:Math.max(this.fly,blade.rush),t,tgt:this.tgt,aim:this.hot>0?1:0,kick:Math.max(this.ch,laser.pow*.3),cut:blade.cut});this.u.uEdge.value=mecha.edge;
  this.u.uCh.value=Math.max(this.ch,laser.pow);this.u.uTh.value=this.th*(1+W.dash*.5);this.u.uFt.value=this.m>=1?Math.max(this.th*.8*this.fly,W.dash*1.2,W.turn*1.1,W.dodge*.8,W.coil*.3):0}
};
// 地平線淨空：直線會穿過星球時，求出把軌跡抬離地表所需的二次貝茲控制點
function arc(A,B,up=0){const d=B.clone().sub(A),L=d.lengthSq()||1,t=clamp(-A.dot(d)/L,.05,.95),c=A.clone().addScaledVector(d,t),r=c.length(),M=A.clone().add(B).multiplyScalar(.5),lo=Math.min(1,(A.length()-1)/.7);up=lo<1?up*lo+.02*(lo*Math.min(1,(1-t)*2)-1):up;if(r<1.02+up)M.addScaledVector(r>1e-3?c.divideScalar(r):A.clone().normalize(),Math.min((1.02+up-r)/(2*t*(1-t)),1.5));return M}
const bez=(o,A,M,B,s)=>{const a=1-s;return o.copy(A).multiplyScalar(a*a).addScaledVector(M,2*a*s).addScaledVector(B,s*s)};

/* 1 號：主砲光束，由艦艏射出；目標在地平線附近時自動繞開地表 */
const mkBeam=()=>{const beam=new THREE.Mesh(new THREE.PlaneGeometry(1,1,1,48).translate(0,.5,0),new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{A:{value:new V3()},M:{value:new V3()},B:{value:new V3()},uW:{value:.03},uP:{value:0},uTime:U.uTime,cA:{value:new V3(1,.86,.6)},cB:{value:new V3(1,.36,.06)}},
 vertexShader:`uniform vec3 A,M,B;uniform float uW;varying vec2 q;varying float vL;void main(){float t=position.y,a=1.-t;vec3 p=A*a*a+M*2.*a*t+B*t*t,T=a*(M-A)+t*(B-M),v=cameraPosition-p;vL=length(B-A);vec3 s=normalize(cross(T,v));q=vec2(position.x*2.,t);gl_Position=projectionMatrix*viewMatrix*vec4(p+s*position.x*uW*length(v)*mix(1.25,1.,smoothstep(0.,.5,t)),1.);}`,
 fragmentShader:`precision highp float;varying vec2 q;varying float vL;uniform float uP,uTime;uniform vec3 cA,cB;${NOISE}void main(){float x=abs(q.x),n=vn(vec3(q.x*2.5,q.y*vL*9.-uTime*34.,uTime*3.));float c=exp(-x*x*(90.-40.*n)),g=exp(-x*x*11.)*(.55+.6*n),h=exp(-x*x*3.6)*.16;
  gl_FragColor=vec4((cA*c*3.2+cB*g*.8+cB*vec3(1.,.6,.7)*h)*uP*smoothstep(1.,.8,x),1.);}`}));
beam.frustumCulled=false;beam.renderOrder=7;beam.visible=false;scene.add(beam);return beam};
const beam=mkBeam(),beamOut=mkBeam(),beamIce=mkBeam();beamIce.material.uniforms.cA.value.set(.8,1,1.1);beamIce.material.uniforms.cB.value.set(.12,.62,1.1);
const laser={beam,arc,bez,on:false,pow:0,last:null,held:0,drill:0,core:null,bore:null,sx:0,sy:0,snd:null,end:new V3(),
 update(dt,rd){
  const want=input.down&&game.weapon===0&&!blade.act&&['play','dead','void'].includes(game.mode)&&rig.mode!=='warp'&&!ship.stun&&game.time>0;
  if(want&&!this.on){store.shot('laser');this.on=true;this.last=null;this.held=0;this.snd=sfx.play('laser',{loop:true,gain:.62})}
  if(!want&&this.on){this.on=false;this.last=null;this.snd?.stop(.18);this.snd=null}
  if(!this.on){this.drill=0;this.core=this.bore=null}
  this.pow=clamp(this.pow+(this.on?rd*9:-rd*5),0,1);beam.visible=this.pow>0;beamOut.visible=false;const L=U.uLB.value[0];if(!this.pow){L.set(0,0,0);return}
  const F=this.on&&game.mode==='play'?foes.find(input.x,input.y,this.drill>.25?.6:1):null;
  // 準心上有敵人就打敵人；正在鑽的洞先停著，敵人閃開後接著鑽
  if(F){const A=ship.bow(),B=beam.material.uniforms,w=F.w,z=foes.a;this.end.copy(w);B.A.value.copy(A);B.B.value.copy(w);B.M.value.copy(A).add(w).multiplyScalar(.5);B.cA.value.set(1,.9,.7);B.cB.value.set(1,.4,.08);B.uP.value=this.pow*(1.05+.12*Math.sin(game.t*70));B.uW.value=.040*z/Math.max(.3*z,camera.position.distanceTo(w))*this.pow;L.set(0,0,0);this.last=null;if(dt>0){foes.hurt(F,dt*150);foes.sparks(w,Math.random()<dt*60?3:0);parts.emit(K.GLOW,w.x,w.y,w.z,0,0,0,.05,rnd(.07,.10)*z,2.6,1.2,.3);parts.emit(K.GLOW,A.x,A.y,A.z,0,0,0,.05,rnd(.05,.065)*ship.rs,2.2,1,.28)}return}
  let hit=this.on&&game.mode==='play'?hitAt(input.x,input.y):null;
  // 停在同一點：光束鎖定鑽點、逐漸聚焦，鑽穿地核後從背面射出；移開就重新開始。飛行時機體在前進，鑽點離開準心就放開，改成一路犁出溝槽
  if(hit&&dt>0){const w=this.core&&toWorld(this.core),still=w&&Math.hypot(input.x-this.sx,input.y-this.sy)<(this.drill>.25?26:8)&&w.dot(camera.position)>1.02&&(rig.mode!=='flight'||w.distanceTo(hit)<.07);if(still)this.drill+=dt;else{this.core=toLocal(hit);this.drill=0;this.bore=null;this.sx=input.x;this.sy=input.y}if(this.drill>.25)hit=toWorld(this.core)}
  const T=4.2*Math.sqrt(game.planet?.tough||1)/TUNE.drill,foc=hit?sstep(.25,T*.85,this.drill):0,A=ship.bow(),B=beam.material.uniforms,cam=camera.position;
  if(this.on){if(hit)this.end.copy(hit);else{const r=ray(input.x,input.y);this.end.copy(r.o).addScaledVector(r.d,belt.stop(r)||Math.max(cam.length()*1.6,60))}}
  B.A.value.copy(A);B.B.value.copy(this.end);B.M.value.copy(hit?arc(A,this.end):A.clone().add(this.end).multiplyScalar(.5));B.cA.value.set(1,lerp(.86,1,foc),lerp(.6,1.15,foc));B.cB.value.set(1,lerp(.36,.62,foc),lerp(.06,.3,foc));this.snd?.set?.(1+foc*.9);
  B.uP.value=this.pow*(1+foc*1.3)*(.88+.12*Math.sin(game.t*70));const near=lerp(.16,1,sstep(.04,.8,ship.rs));B.uW.value=this.pow*lerp(1,.45,foc)*(hit?.085*near/Math.max(.4*near,cam.distanceTo(hit)):.022);
  parts.emit(K.GLOW,A.x,A.y,A.z,0,0,0,.05,rnd(.05,.065)*ship.rs,2.2,1,.28);
  if(!hit||dt<=0){L.set(0,0,0);this.last=null;return}
  const n=toLocal(hit),base={r:.0255*TUNE.crater,depth:.15,heat:1,jag:.42,dark:2.1};let R={area:0,deep:0,kill:0};const add=q=>{R.area+=q.area;R.deep+=q.deep;R.kill+=q.kill};
  const ang=this.last?this.last.angleTo(n):0;
  if(this.last&&ang>.004){const c=Math.min(90,Math.ceil(ang/.0165)),m=new V3();for(let i=1;i<=c;i++)add(scars.stamp(m.copy(this.last).lerp(n,i/c).normalize(),base));this.held=Math.max(0,this.held-dt*2)}
  else{this.held+=dt;add(scars.stamp(n,{...base,r:(.0255+Math.min(.03,this.held*.014))*TUNE.crater,depth:dt*1.5}))}
  this.last=n;const thru=this.bore?.d>=1;damage(R,dt*(thru?3.2:.4+1.7*foc));
  if(this.drill>.5){if(!this.bore)this.bore=surf.bore(n,.014);const b=this.bore;b.h=1;
   if(b.d<1){b.r=Math.max(b.r,lerp(.013,.027,foc)*TUNE.crater);b.d=Math.max(b.d,Math.min(1,Math.pow(clamp((this.drill-.5)/(T-.5),0,1),1.3)));if(b.d>=1)pierce(n)}
   else{b.r=Math.min(.062*TUNE.crater,b.r+dt*.007);const O=beamOut.material.uniforms,w=toWorld(n);beamOut.visible=true;O.A.value.copy(w).multiplyScalar(-1);O.B.value.copy(w).multiplyScalar(-9);O.M.value.copy(w).multiplyScalar(-5);O.uP.value=B.uP.value*.8;O.uW.value=.02;O.cA.value.copy(B.cA.value);O.cB.value.copy(B.cB.value);if(Math.random()<dt*30)jetPuff(w.negate(),1)}
   if(Math.random()<dt*(20+90*foc))jetPuff(hit,.35+.5*foc)}
  const w=hit,sp=lerp(.28,1,sstep(.15,1.2,cam.distanceTo(w))),lh=1+.09*sp;U.uLA.value[0].set(n.x*lh,n.y*lh,n.z*lh,26/(sp*sp));L.set(5,2.3,.6).multiplyScalar(sp*(.8+.4*Math.random()));
  let k=dt*240;while(k>0){if(Math.random()<k){const d=rvec(.5).addScaledVector(w,rnd(.25,1.5)).multiplyScalar(sp);parts.emit(K.SPARK,w.x,w.y,w.z,d.x,d.y,d.z,rnd(.3,1.2),rnd(.003,.0065),5,2.6,.8)}k--}
  if(Math.random()<dt*34)parts.emit(K.FIRE,w.x,w.y,w.z,w.x*.3+rnd(-.1,.1),w.y*.3+rnd(-.1,.1),w.z*.3,rnd(.25,.5),rnd(.03,.055)*lerp(.5,1,sp),2.6,1.2,.35);
  if(Math.random()<dt*16){const d=rvec(.1);parts.emit(K.SMOKE,w.x,w.y,w.z,w.x*.2+d.x,w.y*.2+d.y,w.z*.2+d.z,rnd(1,2.2),rnd(.03,.06),.05,.042,.04)}
  if(Math.random()<dt*7)rocks.emit(w,rvec(.4).addScaledVector(w,rnd(.6,1.2)),rnd(.003,.007),1);
  parts.emit(K.GLOW,w.x*1.01,w.y*1.01,w.z*1.01,0,0,0,.05,rnd(.07,.1)*lerp(.4,1,sp),2.6,1.2,.3);fx.shake=Math.max(fx.shake,.13)}};

