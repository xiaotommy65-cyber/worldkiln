/* ───────────── 機甲形態 ─────────────
   和星際艦是同一個網格：每個頂點記住自己屬於哪一根骨頭（aB），變形就是讓每根骨頭從艦上的位置走到機甲上的位置。
   艦的零件全部留用：主梁＝背包、環形窯爐＝背後光環、音叉雙艏＝右手步槍、彈艙＝肩砲、散熱翼＝背翼；
   機甲自己的裝甲平時摺在主梁裡（縮到看不見），變形時依序展開。
   骨頭編號：0 主梁 1 光環 2/3 雙艏 4/5 彈艙 6/7 散熱翼｜8 骨盆 9 胸 10 頭 11/12 上臂 13/14 前臂 15/16 大腿 17/18 小腿 19 光刃
   ｜20–22 噴口 23/24 彈艙門（跟著主梁與彈艙走）｜25 腰 26/27 肩甲 28/29 手 30/31 腳。左邊在前、右邊在後。 */
const mecha=new class{
 constructor(){
  this.N=32;this.M=Array.from({length:32},()=>new THREE.Matrix4());
  const G=(p,x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1)=>{const g=new THREE.Group();g.position.set(x,y,z);g.rotation.set(rx,ry,rz);g.scale.setScalar(s);p?.add(g);return g},
   hang=(p,at,rot,s,c)=>G(G(p,...at,...rot,s),-c[0],-c[1],-c[2]); // 把艦上以 c 為中心的零件掛到 at
  const J=this.J={root:G()};J.pel=G(J.root);J.waist=G(J.pel,0,.006);J.chest=G(J.waist,0,.008);J.head=G(J.chest,0,.089,-.004);
  for(const[s,k]of[[-1,'L'],[1,'R']]){J['up'+k]=G(J.chest,s*.050,.072);J['fo'+k]=G(J['up'+k],0,-.052);J['pa'+k]=G(J.chest,s*.050,.072);J['ha'+k]=G(J['fo'+k],0,-.055);J['th'+k]=G(J.pel,s*.021,-.008);J['sh'+k]=G(J['th'+k],0,-.074);J['an'+k]=G(J['sh'+k],0,-.084)}
  J.blade=G(J.haL,0,-.006,-.004,1.05);
  const b=(s,i)=>hang(J.haR,[s*.006,-.020,-.004],[-PI/2,0,0],.86,[s*.0225,0,-.03]);
  this.B=[hang(J.chest,[0,.046,.036],[1.36,0,0],.66,[0,0,.05]),hang(J.chest,[0,.050,.050],[-.10,0,0],.66,[0,0,.045]),b(-1),b(1),
   ...[-1,1].map(s=>hang(J.chest,[s*.066,.112,.014],[.10,0,-s*.10],.80,[s*.093,-.002,.055])),
   ...[-1,1].map(s=>hang(J.chest,[s*.030,.062,.050],[.30,-s*1.0,s*1.15],1.35,[s*.024,-.014,.105])),
   J.pel,J.chest,J.head,J.upL,J.upR,J.foL,J.foR,J.thL,J.thR,J.shL,J.shR,J.blade,...Array(5),J.waist,J.paL,J.paR,J.haL,J.haR,J.anL,J.anR];this.PA={20:0,21:0,22:0,23:4,24:5};
  // 展開順序：軀幹先撐開、腿、手臂，再裝上光環與武器，最後才露出頭
  this.D=[.02,.38,.40,.44,.34,.36,.30,.32,.05,.0,.50,.20,.22,.28,.30,.10,.13,.18,.21,.45,0,0,0,0,0,.03,.26,.28,.32,.34,.23,.26];
  // 每個關節一根彈簧：[頻率, 阻尼]。離身體越遠越慢、越會晃
  const Z={rx:[2.3,.68],ry:[2,.6],rz:[2.1,.55],wx:[2.6,.6],wy:[2.5,.55],wz:[2.4,.55],tw:[2.9,.58],tp:[2.8,.58],hx:[3.6,.75],hy:[3.4,.72],hz:[3,.6],
   lx:[2.5,.52],lz:[2.3,.5],le:[2.2,.44],lw:[1.9,.34],lt:[1.9,.34],rX:[2.5,.52],rz_:[2.3,.5],re:[2.2,.44],rw:[1.9,.34],rt:[1.9,.34],pl:[2,.38],pr:[2,.38],
   ax:[2.2,.56],az:[2,.5],ak:[1.9,.46],af:[1.7,.36],bx:[2.2,.56],bz:[2,.5],bk:[1.9,.46],bf:[1.7,.36],py:[2.2,.5]};
  this.q={};for(const k in Z)this.q[k]=spring(...Z[k]);this.g={};this.E=new THREE.Euler();this.C=new V3();this.L=new THREE.Matrix4();this.aimQ=new THREE.Quaternion();this.aim=0;this.cut=0;
  this._a=new V3();this._b=new V3();this._s=new V3();this._r=new THREE.Quaternion();this._i=new THREE.Quaternion();this._o=new V3(1,1,1)}
 /* 裝甲造型：一段段切角截面往上疊。每一列是 [高, 半寬, 半深, 切角, 偏右, 偏後] */
 loft(S){const P=[],R=S.map(([y,w,d,c=.35,x=0,z=0])=>{const k=Math.min(w,d)*c;return[[-w,-d+k],[-w,d-k],[-w+k,d],[w-k,d],[w,d-k],[w,-d+k],[w-k,-d],[-w+k,-d]].map(([a,b])=>[a+x,y,b+z])}),t=(...v)=>v.forEach(q=>P.push(...q));
  for(let i=1;i<R.length;i++)for(let k=0;k<8;k++){const a=R[i-1][k],b=R[i-1][(k+1)%8],c=R[i][(k+1)%8],d=R[i][k];t(a,b,c,a,c,d)}
  for(const r of[R[0],R[R.length-1]])for(let k=1;k<7;k++)t(r[0],r[k],r[k+1]);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));return g}
 // 材質：0 白漆裝甲 1 青綠 2 窯火 3 噴口 5 骨架金屬 6 橘漆 7 目鏡 8 光刃
 build(add,on){const L=(m,S,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>add(this.loft(S),m,x,y,z,rx,ry,rz),box=new THREE.BoxGeometry(1,1,1),cy=(a,b,h,n=12)=>new THREE.CylinderGeometry(a,b,h,n),H=PI/2;
  on(8);L(5,[[-.024,.010,.011],[-.008,.021,.014],[.012,.017,.012]]);L(0,[[-.034,.007,.004],[-.004,.012,.005],[.008,.011,.004]],0,0,-.014,.10);L(1,[[-.026,.005,.003],[-.006,.008,.004]],0,0,.015);
  for(const s of[-1,1]){L(0,[[-.036,.007,.012],[-.006,.010,.015],[.007,.008,.012]],s*.031,0,.001,0,0,s*.26);L(6,[[-.030,.0024,.006],[-.012,.0024,.008]],s*.0412,-.004,.001,0,0,s*.26);L(0,[[-.028,.006,.003],[-.002,.009,.004]],s*.013,0,-.0165,.16,0,s*.10);L(0,[[-.040,.007,.003],[-.004,.011,.004]],s*.014,0,.0185,-.20,0,s*.14);L(6,[[-.040,.0072,.0032],[-.035,.0078,.0034]],s*.014,0,.0187,-.20,0,s*.14)}
  on(25);L(5,[[-.008,.0125,.0105],[.004,.0145,.0115],[.016,.0150,.0120]]);for(let i=0;i<2;i++)L(0,[[-.005+i*.009,.0115+i*.0015,.004],[.002+i*.009,.0125+i*.0015,.005]],0,0,-.0105);L(1,[[-.004,.004,.008],[.010,.005,.009]],-.0135,0,0);L(1,[[-.004,.004,.008],[.010,.005,.009]],.0135,0,0);
  on(9);L(5,[[-.004,.014,.011],[.014,.016,.012],[.030,.019,.013]]);L(0,[[.018,.017,.015,.35,0,-.002],[.034,.032,.024,.4,0,-.003],[.058,.040,.029,.4,0,-.002],[.080,.031,.021,.4,0,.002],[.088,.018,.014]]);
  L(1,[[.078,.016,.013],[.094,.012,.011]],0,0,-.003);L(1,[[.034,.009,.004],[.060,.013,.005],[.070,.010,.003]],0,0,-.028);add(new THREE.OctahedronGeometry(.0062),2,0,.053,-.034,0,0,0,1,1.3,.7);
  for(const s of[-1,1]){L(0,[[.040,.014,.007],[.066,.017,.008],[.076,.013,.004]],s*.0205,0,-.0245,-.10,-s*.16);for(let i=0;i<3;i++)add(box,2,s*.022,.0635-i*.0052,-.0335+i*.0005,0,-s*.16,0,.016,.0018,.004);L(5,[[.062,.012,.012],[.082,.012,.012]],s*.040,0,0);add(cy(.0105,.0105,.030),5,s*.049,.072,0,0,0,H)}
  L(0,[[.030,.024,.006],[.066,.030,.007],[.080,.020,.004]],0,0,.023);
  on(10);L(5,[[-.006,.006,.006],[.006,.006,.006]]);L(0,[[.002,.0085,.0100,.4,0,-.001],[.012,.0125,.0140],[.022,.0118,.0135],[.030,.0060,.0080,.4,0,.002]]);L(5,[[.009,.0100,.003],[.017,.0104,.003]],0,0,-.0128);add(box,7,0,.0142,-.0162,0,0,0,.0170,.0030,.0022);L(0,[[.001,.0045,.003],[.0085,.0060,.003]],0,0,-.0135);
  for(const s of[-1,1]){L(6,[[0,.0014,.0042],[.022,.0013,.0030,.35,0,.004],[.038,.0005,.0010,.35,0,.010]],s*.0070,.022,.001,0,0,-s*.16);L(1,[[.006,.003,.007],[.020,.0025,.006]],s*.0132,0,.001)}
  for(const s of[-1,1]){const k=s>0?1:0;
   on(11+k);add(new THREE.OctahedronGeometry(.0125,1),5,0,0,0);L(5,[[-.052,.0075,.0075],[-.004,.0085,.0085]]);
   on(26+k);L(0,[[-.030,.0165,.020,.4,s*.004],[-.008,.0205,.0245,.4,s*.003],[.012,.0170,.0205],[.021,.0090,.0120]],s*.009,.002,0,0,0,s*.14);L(1,[[-.027,.0035,.0215],[-.010,.0040,.0255]],s*.0265,.002,0,0,0,s*.14);L(6,[[.0,.0030,.0090],[.010,.0026,.0070]],s*.0285,.0,0,0,0,s*.14);
   on(13+k);add(cy(.0088,.0088,.021),5,0,0,0,0,0,H);L(5,[[-.054,.0068,.0068],[0,.0075,.0075]]);L(0,[[-.050,.0100,.0110],[-.040,.0125,.0140],[-.016,.0140,.0165],[-.006,.0095,.0115]],s*.001,0,.001);L(1,[[-.046,.0026,.0085],[-.012,.0036,.0120],[.012,.0015,.0040,.35,0,.006]],s*.0155,0,.001);
   on(28+k);add(cy(.0062,.0062,.014,10),5,0,0,0,0,0,H);L(5,[[-.014,.0070,.0062],[-.002,.0074,.0070]]);L(0,[[-.010,.0030,.0075],[.001,.0036,.0085]],s*.0062,0,0);for(let i=0;i<3;i++)L(5,[[-.024,.0021,.0024],[-.012,.0023,.0028]],(i-1)*.0047,0,-.0018,.30);L(5,[[-.019,.0020,.0024],[-.008,.0024,.0028]],-s*.0072,0,-.004,.5,0,-s*.35);
   on(15+k);add(cy(.0112,.0112,.026),5,0,0,0,0,0,H);L(5,[[-.074,.0085,.0090],[0,.0105,.0110]]);L(0,[[-.064,.0125,.0140],[-.036,.0160,.0180],[-.012,.0150,.0165],[-.004,.0100,.0120]],s*.002,0,-.001);L(1,[[-.058,.0028,.0110],[-.018,.0034,.0135]],s*.0175,0,-.001);
   on(17+k);add(cy(.0108,.0108,.026),5,0,0,0,0,0,H);L(6,[[-.012,.0085,.0040],[.002,.0110,.0060],[.015,.0065,.0035]],0,0,-.0135,-.08);L(5,[[-.086,.0085,.0095],[-.004,.0090,.0095]]);L(0,[[-.082,.0125,.0140,.4,0,-.001],[-.066,.0165,.0185],[-.030,.0190,.0225,.4,0,.003],[-.012,.0130,.0160]],s*.001,0,.001);
   L(1,[[-.072,.0034,.0120],[-.030,.0046,.0170],[-.002,.0020,.0080,.35,0,.007]],s*.0205,0,.004);L(5,[[-.056,.0095,.0060],[-.026,.0110,.0080]],0,0,.026);add(cy(.0062,.0082,.010,12),3,0,-.060,.026);
   on(30+k);add(cy(.0085,.0085,.020),5,0,0,0,0,0,H);L(5,[[-.010,.0085,.0110],[.002,.0095,.0110]]);L(0,[[-.023,.0128,.0300,.45,0,-.008],[-.014,.0120,.0240,.45,0,-.005],[-.004,.0088,.0120]]);L(6,[[-.022,.0110,.0060],[-.014,.0085,.0050]],0,0,-.034);L(5,[[-.023,.0100,.0050],[-.013,.0070,.0040]],0,0,.020)}
  on(19);add(cy(.0038,.0038,.030,8),5,0,.004,0);L(6,[[-.017,.0085,.0060],[-.011,.0060,.0050]]);L(8,[[-.019,.0052,.0024,.5],[-.200,.0062,.0022,.5],[-.262,.0006,.0006,.5]])}
 /* 姿勢表：只寫和基本站姿不同的角度。軀幹 rx 前後傾 rz 側傾 w* 腰 tw/tp 胸 h* 頭；左臂 lx 前舉 lz 外張 le 肘 lw/lt 腕；右臂 rX rz_ re rw/rt；左腿 ax az ak 膝 af 踝；右腿 b* */
 P={dash:{rx:-1.40,rz:0,wx:-.05,tw:0,tp:-.12,hx:1.12,hy:0,lx:-.95,lz:.24,le:.10,lw:-.4,rX:-.75,rz_:.24,re:.12,ax:-.10,ak:-.12,az:.05,af:.95,bx:-.22,bk:-.18,bz:.05,bf:.95},
  brake:{rx:.34,wx:-.28,tw:0,tp:-.24,hx:.05,lx:.95,lz:.95,le:.62,lw:.5,rX:.55,rz_:.85,re:.85,ax:1.12,ak:-1.05,az:.26,af:-.42,bx:.78,bk:-.62,bz:.28,bf:-.42},
  hit:{rx:.30,wx:.26,tp:.34,hx:-.45,lx:-.25,lz:1.0,le:.9,rX:-.1,rz_:.9,re:1.1,ax:.7,ak:-.9,bx:.35,bk:-1.1},
  stun:{rx:.15,wx:-.30,tp:-.42,hx:-.75,lx:.12,lz:.42,le:.22,lw:.5,rX:.05,rz_:.38,re:.18,rw:.5,ax:.38,ak:-.75,az:.2,af:.7,bx:.02,bk:-.5,bz:.22,bf:.8},
  coil:{rx:-.62,wx:-.42,tp:-.30,tw:0,hx:.95,lx:-.95,lz:.42,le:.95,lw:-.5,rX:-.85,rz_:.40,re:1.0,ax:1.62,ak:-2.15,az:.18,af:.55,bx:1.12,bk:-1.95,bz:.18,bf:.8,py:-.022},
  warp:{rx:-1.34,wx:.04,tw:-.10,tp:.02,hx:1.14,lx:2.72,lz:.10,le:.08,lw:.1,rX:-.55,rz_:.20,re:.12,ax:-.06,ak:-.14,az:.04,af:1.0,bx:.34,bk:-.85,bz:.05,bf:.9},
  turn:{rx:.52,wx:-.22,tw:0,tp:-.20,hx:-.28,lx:.55,lz:1.10,le:.45,lw:.4,rX:.35,rz_:1.0,re:.6,ax:1.05,ak:-.62,az:.30,af:-.30,bx:.92,bk:-.40,bz:.34,bf:-.30},
  eye:{rx:0,rz:0,wx:0,wy:0,wz:0,tp:-.04,tw:-.10,hx:0,hy:0,hz:0,lx:.92,lz:.26,le:1.12,lw:-.25,rX:.88,rz_:.20,re:.70,rw:0,rt:0},
  up:{rx:-.15,tw:-.75,tp:.15,lx:2.55,lz:.75,le:.75,rX:.2,rz_:.7,re:.9,ax:.95,ak:-1.5,az:.12,bx:-.35,bk:-.5,bz:.2,hy:.35,hx:0,wy:-.35,lw:.3},
  down:{rx:-.45,tw:.95,tp:-.35,lx:1.05,lz:-.85,le:.05,rX:-.7,rz_:.9,re:.5,ax:.2,ak:-.7,az:.3,bx:-.6,bk:-.3,bz:.3,hy:-.4,hx:.2,wy:.35,lw:-.3}};
 side(s){const l=s>0;return{rx:-.30,rz:-s*.78,wz:s*.36,tw:-s*.38,tp:-.1,hx:.2,hz:s*.42,hy:-s*.2,lx:l?-.1:.8,lz:l?1.15:.35,le:l?.15:1.2,rX:l?.75:-.1,rz_:l?.35:1.15,re:l?1.2:.15,ax:l?-.35:1.15,ak:l?-.25:-1.6,az:l?.42:.1,af:l?.6:.1,bx:l?1.15:-.35,bk:l?-1.6:-.25,bz:l?.1:.42,bf:l?.1:.6}}
 // 後座力：從手腕開始，經過手肘、肩膀，最後扭到腰
 jolt(k){const q=this.q;q.rw.v+=9*k;q.re.v+=7*k;q.rX.v+=3.5*k;q.tw.v-=4.5*k;q.wy.v-=2.4*k;q.tp.v+=2.2*k;q.lz.v+=2.4*k;q.hx.v+=1.5*k;q.pr.v+=6*k}
 /* 每幀：把「基本姿勢＋正在做的動作＋身體的慣性」加成每個關節的目標角度，交給彈簧去追，最後算成骨頭矩陣。
    m 變形進度 0–1，fly 飛行程度，t 時間，tgt 瞄準方向（艦體座標），aim 舉槍程度，cut 揮刀 0 無 →1 蓄勢 →2 揮出 */
 pose(rd,{eye,m,fly,t,tgt,aim,kick,cut}){const q=this.q,J=this.J,X=motion,W=X.w,o=this.g,F=fly,b=Math.sin(t*1.3),sh=Math.sin(t*.43)*(1-F),L=(a,c)=>a+(c-a)*F;this.aim+=(aim*(1-W.stun)*(1-W.dodge*.6)-this.aim)*(1-Math.exp(-rd*9));
  // 基本：站姿（呼吸、重心慢慢換腳）與巡航俯衝
  Object.assign(o,{rx:-F*1.16,ry:0,rz:sh*.045,wx:L(.02+b*.012,-.06),wy:sh*.05,wz:-sh*.05,tw:(1-F)*(-.20-.12*this.aim),tp:-.05+b*.014,hx:F*.98,hy:.12*(1-F)+Math.sin(t*.31)*.10*(1-F),hz:0,
   lx:L(.22+b*.03,-.45),lz:L(.22+b*.012,.30),le:L(.55,.25),lw:L(.08,-.25),lt:0,rX:L(.62-b*.03,-.25),rz_:L(.20,.28),re:L(.75,.3),rw:0,rt:0,ax:L(.34+b*.02-sh*.10,-.10),az:.13,ak:L(-.52+sh*.14,-.22),af:L(.20,.80),bx:L(-.08-b*.02+sh*.10,-.22),bz:.16,bk:L(-.34-sh*.14,-.40),bf:L(.42,.80),py:b*.0016-Math.abs(sh)*.0016});
  const mix=(P,w)=>{if(w>0)for(const k in P)o[k]+=(P[k]-o[k])*w};for(const k of['warp','turn','coil','dash','brake','hit','stun'])mix(this.P[k],W[k]);if(W.dodge)mix(this.side(X.sd),W.dodge);if(eye>.5&&!cut)mix(this.P.eye,1); // 第一人稱：身體擺正，雙手舉到看得見的地方
  if(cut)mix(cut<1.5?this.P.up:this.P.down,1);
  // 慣性：軀幹先傾、頭看向彎內、腿和手被甩向外側；加速時手腳往後飄，煞車時往前甩
  const fp=eye>.5&&!cut?.3:1,y=clamp(X.trail.x,-2.4,2.4)*fp,n=clamp(X.lean.x,-2,2)*fp,u=clamp(X.surge.x,-1.6,1.6)*fp,v=clamp(X.side.x,-1.6,1.6)*fp,p=clamp(X.pit.x,-2.2,2.2)*fp; // 第一人稱收小，手臂才不會甩到眼前
  o.wz+=n*.10;o.wy+=y*.10;o.tw+=n*.10;o.hy+=n*.20;o.hx+=p*.16;o.wx+=p*.07-u*.10;o.tp-=u*.10;o.rz-=v*.12;
  o.lx-=u*.42+p*.10;o.rX-=u*.36+p*.10;o.le+=Math.abs(u)*.18;o.re+=Math.abs(u)*.15;o.lz+=Math.max(0,y)*.16+v*.18;o.rz_+=Math.max(0,-y)*.16-v*.18;o.lw-=u*.4;
  o.ax-=u*.34+p*.12;o.bx-=u*.30+p*.12;o.ak-=Math.abs(u)*.22;o.bk-=Math.abs(u)*.18;o.az+=y*.12+v*.14;o.bz-=y*.12+v*.14;o.af+=u*.2;o.bf+=u*.2;
  o.lt=y*.2;o.pl=o.lz*.42+Math.max(0,o.lx)*.10;o.pr=o.rz_*.42;
  if(W.stun){o.hy+=Math.sin(t*7)*.25*W.stun;o.tw+=Math.sin(t*5.3)*.2*W.stun}
  const f=cut?2.3:W.dodge>.3||W.dash>.3&&X.act?1.7:1,r={};for(const k in q)r[k]=sprung(q[k],o[k]||0,rd,f);
  J.root.position.y=r.py;J.root.rotation.set(r.rx,r.ry,r.rz);J.waist.rotation.set(r.wx,r.wy,r.wz);J.chest.rotation.set(r.tp,r.tw,0);J.head.rotation.set(r.hx,r.hy-(r.tw+r.wy)*.7,r.hz,'YXZ');
  J.upL.rotation.set(r.lx,0,-r.lz);J.foL.rotation.set(r.le,0,0);J.haL.rotation.set(r.lw,r.lt,0);J.upR.rotation.set(r.rX,0,r.rz_);const a1=1-this.aim;J.foR.rotation.set(r.re*a1+kick*.22,0,0);J.haR.rotation.set(r.rw*a1*.5,0,0);
  J.thL.rotation.set(r.ax,0,-r.az);J.shL.rotation.set(Math.min(.04,r.ak),0,0);J.anL.rotation.set(clamp(-r.af,-1.1,.5),0,r.az*.5);J.thR.rotation.set(r.bx,0,r.bz);J.shR.rotation.set(Math.min(.04,r.bk),0,0);J.anR.rotation.set(clamp(-r.bf,-1.1,.5),0,-r.bz*.5);
  if(this.aim>.01){this._r.copy(J.root.quaternion).multiply(J.waist.quaternion).multiply(J.chest.quaternion).invert();this._a.copy(tgt).applyQuaternion(this._r);this.aimQ.setFromUnitVectors(this._b.set(0,-1,0),this._a);J.upR.quaternion.slerp(this.aimQ,this.aim)}
  J.paL.rotation.set(r.lx*.30,0,-r.pl);{const e=this.E.setFromQuaternion(J.upR.quaternion);J.paR.rotation.set(clamp(e.x,-1.4,1.4)*.30,0,lerp(r.pr,clamp(e.z,-.6,1.2)*.4,this.aim))}
  this.edge=(this.edge||0)+((cut?1:0)-(this.edge||0))*(1-Math.exp(-rd*(cut?26:9)));J.blade.scale.set(1,1,1);J.root.updateMatrixWorld(true);
  for(let i=0;i<this.N;i++){const M=this.M[i],pa=this.PA[i];if(pa!=null){M.copy(this.M[pa]);this.turn(i,M);continue}
   const w=this.B[i].matrixWorld,k=sstep(this.D[i],this.D[i]+.5,m);if(k<=0){if(i<8){M.identity();this.turn(i,M)}else M.makeScale(0,0,0);continue}if(k>=1){M.copy(w);if(i<8)this.turn(i,M);continue}
   w.decompose(this._a,this._r,this._s);if(i<8){this._a.multiplyScalar(k);this._r.slerp(this._i,1-k);this._s.lerp(this._o,1-k)}else{this._a.lerp(this._b.set(0,0,.05),1-k);this._s.multiplyScalar(k*(1.9-.9*k));this._r.slerp(this._i,(1-k)*.8)}M.compose(this._a,this._r,this._s);if(i<8)this.turn(i,M)}}
 // 艦上零件繞著自己的樞紐轉；角度全是 0 時不動矩陣，零件精準回到原位
 turn(i,M){const E=this.E,C=this.C;if(!motion.part(i,E,C)||!E.x&&!E.y&&!E.z)return;const L=this.L.makeRotationFromEuler(E),v=this._b.copy(C).applyMatrix4(L);L.setPosition(C.x-v.x,C.y-v.y,C.z-v.z);M.multiply(L)}
};
