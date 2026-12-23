/* ───────────── 第一人稱：星艦駕駛艙與機甲座艙 ─────────────
   座艙是另一個小場景，用自己的鏡頭疊在外面的世界上（post.render 先清掉深度再畫），所以低空時不會被近裁面切掉。
   窗框依畫面比例重新搭建：直向手機的窗下緣剛好在搖桿上方，操控台就是搖桿所在的那一塊。
   從窗裡看出去的艦艏、機甲手臂與步槍是同一個機體網格，只留下看得到的骨頭，所以舉槍、後座、揮刀都是真的動作。 */
const COCKPIT_F=`/*@glsl cockpit.frag*/`;
const cockpit=new class{
 constructor(){this.on=false;this.k=0;this.scene=new THREE.Scene();this.cam=new THREE.PerspectiveCamera(50,1,.02,60);this.rig=new THREE.Group();this.scene.add(this.rig);this.sun=new V3();this.fd=new V3();this.q=new THREE.Quaternion();this.eye=new V3();this.key='';this.sx=spring(1.9,.5);this.sy=spring(2,.5);this.sz=spring(1.5,.36);
  const S=ship.u;this.u={uSunV:{value:this.sun},uSunC:S.uSunC,uFill:S.uFill,uFd:{value:this.fd},uCh:S.uCh,uTh:S.uTh,uTime:S.uTime,uWarn:{value:0}};
  this.mat=new THREE.ShaderMaterial({uniforms:this.u,side:THREE.DoubleSide,vertexShader:`attribute float aM;varying float vM;varying vec3 vO,vV;void main(){vM=aM;vO=position;vec4 p=modelViewMatrix*vec4(position,1.);vV=p.xyz;gl_Position=projectionMatrix*p;}`,fragmentShader:COCKPIT_F});
  // 機體：同一份頂點與骨頭，陽光改用鏡頭座標；看不到的骨頭收到裁切範圍外
  const src=ship.hull.material;this.bu={...S,uSunW:{value:this.sun},uFd:{value:this.fd},uE:{value:new THREE.Matrix3()},uShOn:{value:0},uKeep:{value:new Float32Array(32)},uProj:{value:new THREE.Matrix4()}};this.body=new THREE.Mesh(ship.hull.geometry,new THREE.ShaderMaterial({uniforms:this.bu,side:THREE.DoubleSide,fragmentShader:src.fragmentShader,vertexShader:src.vertexShader.replace('void main(){','uniform float uKeep[32];uniform mat4 uProj;void main(){if(uKeep[int(aB+.5)]<.5){gl_Position=vec4(2.,2.,2.,1.);return;}').replace('vW=w.xyz-cameraPosition','vW=w.xyz').replace('projectionMatrix*viewMatrix*w','uProj*w')}));this.body.frustumCulled=false;this.body.matrixAutoUpdate=false;this.scene.add(this.body);
  this.faceM=[0,1,2].map(i=>new THREE.ShaderMaterial({uniforms:{t:{value:this.face(i)},uV:{value:1},uW:this.u.uWarn},vertexShader:`varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 q;uniform sampler2D t;uniform float uV;void main(){vec2 p=q*2.-1.;float r=length(p);vec3 c=pow(texture2D(t,q).rgb,vec3(2.2));float a=atan(p.x,p.y),k=(a/3.14159265+.75)/1.5;float on=step(k,uV)*step(0.,k)*step(.74,r)*step(r,.86);c+=vec3(1.25,.36,.06)*on;
    float g=smoothstep(.02,.0,abs(p.y-p.x*.5-.42)-.10)*.035*step(r,.95);gl_FragColor=vec4(c*1.02+g,1.);}`}));
  this.nd=[0,1,2].map(()=>spring(2.2,.42))}
 // 錶面：只畫一次，指針是另外的立體零件
 face(i){const N=256,c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d'),C=N/2;x.fillStyle='#0b0f11';x.fillRect(0,0,N,N);const g=x.createRadialGradient(C,C*1.2,10,C,C,C);g.addColorStop(0,'#1d2527');g.addColorStop(1,'#080b0c');x.fillStyle=g;x.fillRect(0,0,N,N);
  for(let k=0;k<=30;k++){const a=(-.75+k/30*1.5)*PI-PI/2,b=k%5===0;x.strokeStyle=i===0&&k>=20?'#ff7a45':b?'#f1f5f4':'rgba(241,245,244,.5)';x.lineWidth=b?6:3;x.beginPath();x.moveTo(C+Math.cos(a)*C*(b?.54:.60),C+Math.sin(a)*C*(b?.54:.60));x.lineTo(C+Math.cos(a)*C*.70,C+Math.sin(a)*C*.70);x.stroke()}
  x.fillStyle='#f1f5f4';x.textAlign='center';x.font='900 44px "WK Head",sans-serif';x.fillText(['速度','護盾','星球'][i],C,N*.86);const t=new THREE.DataTexture(new Uint8Array(x.getImageData(0,0,N,N).data.buffer),N,N,THREE.RGBAFormat);t.flipY=true;t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t}
 toggle(v=!this.on){if(ui.title)return;this.on=v;store.s.fpv=v?1:0;store.mark='';sfx.play('dash',{gain:.22,rate:1.9});hud.set('#bView span','視角')}
 // 第一人稱是否正在顯示：斬擊、選單、星球毀滅時自動退回第三人稱
 want(){return this.on&&!ui.on&&!ui.title&&!blade.act&&blade.k<.05&&game.mode!=='critical'}
 /* 搭建座艙。kind 0 星艦 1 機甲 */
 build(kind){const asp=camera.aspect,lf=ui.lift/innerHeight,tall=TALL.matches,low=LOW.matches,key=[kind,asp.toFixed(3),lf.toFixed(3)].join();if(key===this.key)return;this.key=key;for(const o of[...this.rig.children]){this.rig.remove(o);if(o.geometry)o.geometry.dispose()}
  const T=Math.tan(PI*25/180),W=T*asp,at=y=>(.5-lf-y)*2*T,top=at(0),bot=at(1),rim=at(tall?.626:low?.86:.815),r=tall?.040:low?.052:.046,P=[],M=[],v=new V3(),m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();
  const push=(g,mat,mx)=>{if(g.index)g=g.toNonIndexed();const a=g.attributes.position;for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(mx);P.push(v.x,v.y,v.z);M.push(mat)}},
   add=(g,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>push(g,mat,m4.compose(new V3(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),new V3(sx,sy,sz))),
   // 樑：a 到 b，寬 w 深 d，切角截面；tw 讓兩端粗細不同
   bar=(a,b,w,d,mat,tw=1)=>{const A=new V3(...a),B=new V3(...b),Y=B.clone().sub(A),L=Y.length();Y.divideScalar(L);const Z=A.clone().add(B).multiplyScalar(-.5);Z.addScaledVector(Y,-Z.dot(Y)).normalize();const X=new V3().crossVectors(Y,Z);push(mecha.loft([[0,w,d,.4],[L,w*tw,d*tw,.4]]),mat,m4.makeBasis(X,Y,Z).setPosition(A))},
   box=new THREE.BoxGeometry(1,1,1),cy=(a,b,h,n=14)=>new THREE.CylinderGeometry(a,b,h,n),quad=(a,b,c,d,mat)=>{for(const p of[a,b,c,a,c,d]){P.push(...p);M.push(mat)}};
  const pw=clamp(W*.055,.012,.030),dx=tall?W*.56:low?.118:Math.min(.150,W*.3),dy=rim+r*(tall||low?.20:.80),gx=low?W*.20:0,dz=-.90;
  if(!kind){ // 星艦：兩根前柱、頂樑、一整面操控台
   for(const s of[-1,1]){const a=[s*W*.60,top*1.10,-1.18],b=[s*W*1.06,rim-.03,-1.0];bar(a,b,pw,.045,0,1.35);bar(a.map((k,i)=>i?k+(i>1?.050:0):k-s*pw*1.25),b.map((k,i)=>i?k+(i>1?.050:0):k-s*pw*1.55),pw*.22,.010,1);bar(a.map((k,i)=>i>1?k+.060:k),b.map((k,i)=>i>1?k+.060:k),pw*.30,.006,2);
     for(let i=1;i<7;i++){const t=i/7,p=a.map((k,j)=>lerp(k,b[j],t));add(cy(pw*.20,pw*.20,.010,6),2,p[0]+s*pw*.55,p[1],p[2]+.052,PI/2)}
     bar([s*W*1.06,rim-.03,-1.0],[s*W*1.5,rim*.55,-.62],pw*1.2,.04,0)}
   bar([-W*.66,top*(tall?1.02:1.0),-1.18],[W*.66,top*(tall?1.02:1.0),-1.18],pw*1.1,.05,0);
   const N=28,row=(x)=>{const u=x/W,h=.030*Math.exp(-Math.pow(x/(dx*1.5+r),4))+Math.pow(Math.abs(u),3)*.035;return[[x,rim-.05,-1.12],[x,rim-.022+h*.6,-1.04],[x,rim-.018+h*.6,-.985],[x,rim-.055+h*.4,-.955],[x,rim-.085,-.945],[x,lerp(rim,bot,.62),-.80],[x,bot*1.25,-.60]]};
   for(let i=0;i<N;i++){const a=row(lerp(-1.5,1.5,i/N)*W),b=row(lerp(-1.5,1.5,(i+1)/N)*W);for(let k=0;k<6;k++)quad(a[k],b[k],b[k+1],a[k+1],k===2||k===3?1:0)}
   for(const s of[-1,1])for(let i=0;i<(tall?2:5);i++){const x=s*(dx+r*2.1+i*.030),y=rim-.118,z=-.915;if(Math.abs(x)>W*1.05)continue;add(box,1,x,y,z,-.4,0,0,.022,.030,.010);add(cy(.0030,.0036,.020,8),2,x,y+.004,z+.012,.9-(i*7%3)*.5);add(box,i*5%4===1?5:4,x,y+.024,z+.002,-.4,0,0,.009,.004,.004)}
   if(!tall)for(const s of[-1,1])add(box,3,s*(dx+r*2.1+.060),rim-.045,-.948,-.3,0,0,.160,.005,.004)}
  else{ // 機甲：頭盔的窄目鏡框，外厚內薄往眼前收
   const by=rim-.012,ty=top*(tall?.86:.88),sx=W*(tall?.955:.93),pts=[[-sx,lerp(by,ty,.62)],[-sx*.80,ty],[-sx*.20,ty*(tall?1.0:1.0)],[0,ty*.955],[sx*.20,ty],[sx*.80,ty],[sx,lerp(by,ty,.62)],[sx*.93,lerp(by,ty,.20)],[sx*.66,by],[sx*.18,by],[0,by+.012],[-sx*.18,by],[-sx*.66,by],[-sx*.93,lerp(by,ty,.20)]],
    cx=0,cyy=(ty+by)/2,ringP=(k,z)=>pts.map(([x,y])=>[cx+(x-cx)*k,cyy+(y-cyy)*k,z]),R=[[1.0,-1.06,0],[.992,-1.03,1],[1.012,-1.015,2],[1.022,-1.01,1],[1.055,-.985,0],[1.20,-.93,1],[1.26,-.90,0],[2.4,-.62,0]].map(([k,z,m])=>[ringP(k,z),m]);
   for(let j=0;j+1<R.length;j++)for(let i=0;i<pts.length;i++){const n=(i+1)%pts.length;quad(R[j][0][i],R[j][0][n],R[j+1][0][n],R[j+1][0][i],R[j][1])}
   for(const s of[-1,1]){for(let i=0;i<4;i++)add(box,i===0?5:4,s*sx*.985,lerp(by,ty,.36+i*.055),-.975,0,-s*.5,0,.006,.010,.005);for(let i=0;i<3;i++)add(box,1,s*sx*(.40+i*.12),by-.030,-.955,-.5,0,s*.1,.030,.008,.012)}
   add(box,3,0,ty*.99+.018,-.985,.3,0,0,.055,.010,.010)}
  // 三個實體儀表：速度、護盾、星球完整度
  const bezel=new THREE.TorusGeometry(r*1.08,r*.15,8,36),X=[gx-dx,gx,gx+dx];X.forEach((x,i)=>{const z=dz,y=dy+(i===1?0:-r*.12);add(cy(r*1.16,r*1.02,.05,28),0,x,y,z-.026,PI/2);add(bezel,2,x,y,z);for(let k=0;k<4;k++){const a=k*PI/2+.785;add(cy(r*.07,r*.07,.006,6),1,x+Math.cos(a)*r*1.08,y+Math.sin(a)*r*1.08,z+r*.15,PI/2)}add(cy(r*.13,r*.15,.010,14),1,x,y,z+.010,PI/2)});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('aM',new THREE.Float32BufferAttribute(M,1));const f=new THREE.Mesh(g,this.mat);f.frustumCulled=false;this.rig.add(f);
  this.nm=X.map((x,i)=>{const y=dy+(i===1?0:-r*.12),d=new THREE.Mesh(new THREE.CircleGeometry(r*1.02,36),this.faceM[i]);d.position.set(x,y,dz+.001);const n=new THREE.Mesh(this.needle(r),this.mat);n.position.set(x,y,dz+.008);this.rig.add(d,n);return n});
  // 星艦：左手油門桿、右手操縱桿會跟著動
  this.lev=null;if(!kind&&!tall){const L=(knob)=>{const Pp=P.length=0;M.length=0;add(cy(.0065,.0085,.10,10),2,0,.05,0);add(cy(.020,.024,.014,16),1,0,0,0);if(knob){add(box,3,0,.105,0,0,0,0,.050,.022,.024);add(box,1,0,.105,.013,0,0,0,.040,.012,.004)}else{add(mecha.loft([[.055,.011,.013,.4],[.085,.014,.016,.4],[.125,.012,.014,.4],[.140,.009,.010,.4]]),1);add(cy(.0045,.0045,.010,10),3,0,.128,-.015,PI/2)}const h=new THREE.BufferGeometry();h.setAttribute('position',new THREE.Float32BufferAttribute(P,3));h.setAttribute('aM',new THREE.Float32BufferAttribute(M,1));const o=new THREE.Mesh(h,this.mat);o.frustumCulled=false;this.rig.add(o);return o},lx=Math.min(W*.80,dx+.27);
   const a=L(true),b=L(false);a.position.set(-lx,rim-.135,-.80);b.position.set(lx,rim-.150,-.80);this.lev=[a,b]}
  this.cam.aspect=asp;if(lf)this.cam.setViewOffset(innerWidth,innerHeight,0,ui.lift,innerWidth,innerHeight);else this.cam.clearViewOffset();this.cam.updateProjectionMatrix();
  const K=this.bu.uKeep.value.fill(0);for(const i of kind?[2,3,11,12,13,14,19,28,29]:[0,2,3])K[i]=1}
 needle(r){const g=mecha.loft([[-r*.18,r*.045,.0014,.3],[r*.10,r*.05,.0016,.3],[r*.66,r*.016,.0010,.3]]),n=g.attributes.position.count;g.setAttribute('aM',new THREE.Float32BufferAttribute(new Float32Array(n).fill(6),1));return g}
 // 眼睛在機體的哪裡（艦體座標）
 at(){return ship.m>.5?this.eye.set(0,.016,-.012).applyMatrix4(mecha.M[10]):this.eye.set(0,.031,-.034)}
 update(rd){this.k=clamp(this.k+(this.want()?1:-1)*rd/(CALM?.05:.34),0,1);if(this.k<=0){ship.hull.visible=ship.flame.visible=true;return}
  const X=motion,z=CALM?0:1;sprung(this.sx,z*(X.yaw.x*.020+X.lean.x*.012),rd);sprung(this.sy,z*(X.pit.x*.018+(rig.wy||0)*.02),rd);sprung(this.sz,z*clamp(X.surge.x,-1.6,1.6),rd);
  this.q.copy(camera.quaternion).invert();this.sun.copy(SUN).applyQuaternion(this.q);this.fd.copy(ship.u.uFd.value).applyQuaternion(this.q);this.bu.uE.value.setFromMatrix4(camera.matrixWorld)}
 // 疊在主畫面上。視角切換時整個座艙從畫面外滑進來
 draw(cam){const e=sstep(.35,1,this.k);if(e<=0||ship.g.visible===false)return;this.build(ship.m>.5?1:0);const g=this.rig,X=motion,sh=X.shake.x,o=(1-e)*1.5,a=fx.shake*fx.shake*(CALM?.1:1)*TUNE.shake,t=clock*41;
  g.position.set(-this.sx.x*.55+a*.012*Math.sin(t),this.sy.x*.5-this.sz.x*.010+a*.012*Math.sin(t*1.3+1),-this.sz.x*.022+o*.62);g.rotation.set(this.sz.x*.016-this.sy.x*.35,this.sx.x*.6,(X.lean.x*.028+sh*.10+(rig.wr||0)*.10)*(CALM?0:1));g.scale.setScalar(1+o*.9);
  const V=[clamp((rig.nf||0)/2.4+(rig.mode==='warp'?.35+rig.wf*.6:0),0,1),ship.shield??1,univ.focus?clamp(game.integrity/100,0,1):0],rd=ship.rd||.016;this.nm.forEach((n,i)=>{const v=sprung(this.nd[i],V[i],rd);n.rotation.z=(.75-clamp(v,-.03,1.03)*1.5)*PI;this.faceM[i].uniforms.uV.value=v});
  if(this.lev){this.lev[0].rotation.set(.55-ship.th*1.05,0,.05);this.lev[1].rotation.set(clamp(-(rig.pit||0)*.24,-.4,.4),0,clamp((rig.cy||0)*.26,-.45,.45))}
  // 機體：從眼睛的位置看出去，用外面世界的視野角，砲口才會和光束接在一起；放大六十倍，讓它落在窗框之外
  this.bu.uProj.value.copy(cam.projectionMatrix);{const m=this.bu.uProj.value.elements,c=this.cam.projectionMatrix.elements;m[10]=c[10];m[14]=c[14]}this.bu.uKeep.value[19]=mecha.edge>.02?1:0;
  const B=this.body.matrix,G=ship.g,p=this.at();B.compose(new V3(),this._q.copy(this.q).multiply(G.quaternion),new V3(60,60,60)).multiply(this._t.makeTranslation(-p.x,-p.y,-p.z));this.body.matrixWorldNeedsUpdate=true;this.body.visible=this.k>.9;
  renderer.clearDepth();renderer.render(this.scene,this.cam)}
 _q=new THREE.Quaternion();_t=new THREE.Matrix4()
};
