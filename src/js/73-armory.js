/* ───────────── 武器庫模型 ─────────────
   十二種武器的原創 3D 模型：幾何、材質、棚燈全部由程式產生，沒有外部檔案。
   armory.get(id) 取得模型（原點置中、半徑約 1、長軸 +X 略朝前）；armory.tick(t) 推動動畫；
   armory.thumb(id,px,renderer) 產生透明背景縮圖。輸出為線性 HDR，亮度大於 1 的部分交給遊戲泛光。
   作法：每件武器的靜態零件合併成一個網格，材質編號寫在頂點裡；另烘一張小型 3D 佔據格，
   片段著色器用它算環境遮蔽、主燈投影與反射遮擋，所以不需要燈光物件或陰影貼圖。 */
const armoryPi=Math.PI,armoryTau=Math.PI*2;
/* 材質表：名稱、反照率 rgb、金屬度、粗糙度、圖樣、發光倍率
   圖樣：0 素面 1 烤漆 2 車削金屬 3 滾花 4 編織管 5 岩石 7 警示斜紋 8 發光 9 線圈 10 鏡片 11 熱變色鈦 12 冰晶 */
const armoryMat={},armoryPal=[];
[['HULL',.56,.555,.525,0,.38,1,0],['GRAPH',.026,.066,.060,0,.36,1,0],['STEEL',.56,.565,.57,1,.30,2,0],['GUN',.15,.155,.165,1,.40,2,0],
 ['COPPER',.90,.43,.22,1,.30,9,0],['BRASS',.92,.64,.28,1,.26,2,0],['ORANGE',.70,.165,.018,0,.36,1,0],['RUBBER',.018,.019,.021,0,.62,4,0],
 ['RED',.50,.035,.018,0,.32,1,0],['TUNG',.40,.385,.37,1,.20,2,0],['ROCK',.23,.20,.175,0,.88,5,0],['CERAM',.62,.63,.62,0,.50,1,0],
 ['TITAN',.62,.58,.54,1,.26,11,0],['FIRE',1,.27,.03,0,.5,8,2.3],['VIOLET',.36,.17,1,0,.5,8,2.4],['CYAN',.16,.66,1,0,.5,8,1.7],
 ['LENS',1,.27,.035,0,.05,10,1.15],['HAZ',.74,.27,.016,0,.40,7,0],['YELLOW',.72,.34,.022,0,.34,1,0],['ICE',.45,.82,1,0,.08,12,1],
 ['KNURL',.30,.305,.31,1,.36,3,0],['BLACK',.012,.013,.015,0,.45,0,0],['SCOPE',.10,.65,1,0,.05,10,.9],['WHITE',1,.86,.62,0,.5,8,5]
].forEach(([n,...v],i)=>{armoryMat[n]=i;armoryPal.push(v)});

/* ── 幾何工具 ── */
// 折線 → 帶法線的條帶；路徑左側為外側。凸角自動倒角（E=1 供邊緣磨損），凹角 E=-1（積垢），小轉角視為平滑曲線
function armoryStrips(pts,b,closed,sm=.86){
 const n=pts.length,m=closed?n:n-1,D=[],C=[],S=[];
 for(let i=0;i<m;i++){const p=pts[i],q=pts[(i+1)%n],x=q[0]-p[0],y=q[1]-p[1],l=Math.hypot(x,y)||1e-9;D.push([x/l,y/l,l])}
 for(let i=0;i<n;i++){const a=i?D[i-1]:closed?D[n-1]:null,c=i<m?D[i]:null,p=pts[i];if(!a||!c){C.push({k:0,E:0});continue}
  const cs=a[0]*c[0]+a[1]*c[1],cr=a[0]*c[1]-a[1]*c[0];
  if(cs>sm){const x=-a[1]-c[1],y=a[0]+c[0],l=Math.hypot(x,y)||1;C.push({k:0,E:0,n:[x/l,y/l]});continue}
  const bb=p[2]??b;C.push(cr<0&&bb>0?{k:Math.min(bb*Math.sqrt(Math.max(0,(1-cs)/(1+cs+1e-6))),.46*Math.min(a[2],c[2])),E:0,v:1}:{k:0,E:cr>0?-1:.2})}
 for(let i=0;i<m;i++){const p=pts[i],j=(i+1)%n,q=pts[j],d=D[i],A=C[i],B=C[j],N=[-d[1],d[0]],na=A.n||N,nb=B.n||N,l=d[2]-A.k-B.k;
  const at=(t,n,E)=>({x:p[0]+d[0]*(A.k+t),y:p[1]+d[1]*(A.k+t),n,E}),row=[at(0,na,A.v?.35:A.E)];
  const f=Math.min(.045,l*.4);if(l>.05){if(A.v||A.E<0)row.push(at(A.v?Math.min(b*1.8,f):f,na,0));if(B.v||B.E<0)row.push(at(l-(B.v?Math.min(b*1.8,f):f),nb,0))}
  row.push(at(l,nb,B.v?.35:B.E));for(let r=1;r<row.length;r++)S.push([row[r-1],row[r]]);
  if(B.v){const e=D[j]||D[0],M=[-e[1],e[0]];S.push([{x:q[0]-d[0]*B.k,y:q[1]-d[1]*B.k,n:N,E:1},{x:q[0]+e[0]*B.k,y:q[1]+e[1]*B.k,n:M,E:1}])}}
 return S}
const armoryArea=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];a+=p[i][0]*q[1]-q[0]*p[i][1]}return a};
const armoryCW=p=>armoryArea(p)>0?p.slice().reverse():p;
// 耳切三角化（輸入順時針多邊形，輸出索引為逆時針）
function armoryEars(p){const I=p.map((_,i)=>i).reverse(),T=[],cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let g=0;
 while(I.length>3&&g++<400){let ok=false;for(let i=0;i<I.length;i++){const n=I.length,a=I[(i+n-1)%n],b=I[i],c=I[(i+1)%n];if(cr(p[a],p[b],p[c])<=1e-9)continue;
   if(I.some(j=>j!==a&&j!==b&&j!==c&&cr(p[a],p[b],p[j])>0&&cr(p[b],p[c],p[j])>0&&cr(p[c],p[a],p[j])>0))continue;T.push(a,b,c);I.splice(i,1);ok=true;break}if(!ok)break}
 for(let i=1;i<I.length-1;i++)T.push(I[0],I[i],I[i+1]);return T}
// 截面：切角矩形（半寬 z、半高 y、切角）與正多邊形，座標為 [z,y]
const armoryRR=(w,h,c)=>[[-w,-h+c],[-w,h-c],[-w+c,h],[w-c,h],[w,h-c],[w,-h+c],[w-c,-h],[-w+c,-h]];
const armoryNg=(n,a=0)=>Array.from({length:n},(_,i)=>[Math.sin(a-i/n*armoryTau)*-1,Math.cos(a-i/n*armoryTau)]);
// JS 端雜訊，只供岩石塑形
const armoryHash=(x,y,z)=>{let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const armoryNoise=(x,y,z)=>{const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),s=t=>t*t*(3-2*t),u=s(x-X),v=s(y-Y),w=s(z-Z),l=(a,b,t)=>a+(b-a)*t,h=armoryHash;
 return l(l(l(h(X,Y,Z),h(X+1,Y,Z),u),l(h(X,Y+1,Z),h(X+1,Y+1,Z),u),v),l(l(h(X,Y,Z+1),h(X+1,Y,Z+1),u),l(h(X,Y+1,Z+1),h(X+1,Y+1,Z+1),u),v),w)};
const armoryRnd=s=>()=>(s=(s*16807)%2147483647)/2147483647;

// 圖層緩衝：預先配置的型別陣列，不夠時加倍。P 位置 N 法線 L 表面座標 T 切線 K 材質 I 索引
class armoryBuf{
 constructor(c){this.n=this.m=0;this.c=c;this.d=c*5;this.P=new Float32Array(c*3);this.N=new Float32Array(c*3);this.L=new Float32Array(c*3);this.T=new Int8Array(c*4);this.K=new Uint8Array(c*4);this.I=new Uint32Array(this.d)}
 grow(k,n){const a=this[k],b=new a.constructor(n);b.set(a);this[k]=b}
 more(){this.c*=2;for(const k of'PNL')this.grow(k,this.c*3);for(const k of'TK')this.grow(k,this.c*4)}
 tri(a,b,c){if(this.m+3>this.d)this.grow('I',this.d*=2);const I=this.I;I[this.m++]=a;I[this.m++]=b;I[this.m++]=c}
}
const armoryPool={};let armoryTmp=null; // 各件共用的暫存緩衝，省下配置與回收
/* 建模器：所有零件直接寫進「圖層」的陣列。圖層 S＝靜態不透明，E 開頭＝能量（透明），其餘＝會動的不透明零件 */
class armoryKit{
 constructor(){this.layers={};this.m=new THREE.Matrix4();this.k=0;this.w=0;this.sd=1;this.on('S')}
 on(name,fn){const o=this.o;let L=this.layers[name];if(!L){L=this.layers[name]=armoryPool[name]??=new armoryBuf(name==='S'?49152:4096);L.n=L.m=0}this.o=L;if(fn){fn();this.o=o}return this}
 mat(n,w=0){this.k=armoryMat[n];this.w=w;return this}
 at(p,r,fn,s=1){const o=this.m;this.m=o.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r||[0,0,0]))),new THREE.Vector3(s,s,s)));fn();this.m=o;return this}
 aim(p,d,fn){const o=this.m;this.m=o.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),new THREE.Vector3(...d).normalize()),new THREE.Vector3(1,1,1)));fn();this.m=o;return this}
 ring(n,R,x,fn,a0=0){for(let i=0;i<n;i++){const a=a0+i/n*armoryTau;this.at([0,0,0],[a,0,0],()=>this.at([x,R,0],null,()=>fn(i,a)))}return this}
 seed(){this.sd=this.sd*16807%2147483647;this.s8=this.sd%256}
 v(x,y,z,a,b,c,l,m,n,t,u,w,E){const o=this.o,e=this.m.elements,X=e[0]*a+e[4]*b+e[8]*c,Y=e[1]*a+e[5]*b+e[9]*c,Z=e[2]*a+e[6]*b+e[10]*c,s=1/(Math.sqrt(X*X+Y*Y+Z*Z)||1);
  const A=e[0]*t+e[4]*u+e[8]*w,B=e[1]*t+e[5]*u+e[9]*w,C=e[2]*t+e[6]*u+e[10]*w,q=127/(Math.sqrt(A*A+B*B+C*C)||1);if(o.n>=o.c)o.more();const i=o.n++,j=i*3,k=i*4,P=o.P,N=o.N,L=o.L,T=o.T,K=o.K;
  P[j]=e[0]*x+e[4]*y+e[8]*z+e[12];P[j+1]=e[1]*x+e[5]*y+e[9]*z+e[13];P[j+2]=e[2]*x+e[6]*y+e[10]*z+e[14];N[j]=X*s;N[j+1]=Y*s;N[j+2]=Z*s;L[j]=l;L[j+1]=m;L[j+2]=n;T[k]=A*q;T[k+1]=B*q;T[k+2]=C*q;K[k]=this.k;K[k+1]=(E*.5+.5)*255;K[k+2]=this.s8;K[k+3]=this.w;return i}
 // 放樣：截面 cross（圓、弧或多邊形）沿 X 軸套用輪廓 [x,半徑]；圓截面即車削件
 loft(cross,prof,o={}){this.seed();const S=armoryStrips(prof,o.b??.008,o.closed,o.sm),R=o.R??Math.max(...prof.map(p=>p[1])),runs=[],I=this.o;
  if(typeof cross==='number'){const a0=o.a0??0,a1=o.a1??armoryTau,r=[];for(let i=0;i<=cross;i++){const a=a0+(a1-a0)*i/cross;r.push([Math.cos(a),Math.sin(a),Math.cos(a),Math.sin(a),a,0])}runs.push(r)}
  else{let u=0;for(const[p,q]of armoryStrips(armoryCW(cross),o.cb??.05,true,o.csm)){const l=Math.hypot(q.x-p.x,q.y-p.y);runs.push([[p.y,p.x,p.n[1],p.n[0],u,p.E>.9||p.E<0?p.E:0],[q.y,q.x,q.n[1],q.n[0],u+l,q.E>.9||q.E<0?q.E:0]]);u+=l}}
  let s=0;for(const[p,q]of S){const l=Math.hypot(q.x-p.x,q.y-p.y);for(const run of runs){let a=-1,d=-1;for(const c of run){const h=c[0]*c[2]+c[1]*c[3],f=(g,ss)=>this.v(g.x,g.y*c[0],g.y*c[1],g.n[0]*h,g.n[1]*c[2],g.n[1]*c[3],ss,c[4]*R,g.y/(R||1),0,-c[3],c[2],Math.abs(g.E)>Math.abs(c[5])?g.E:c[5]);
    const A=f(p,s),B=f(q,s+l);if(a>=0){if(p.y>1e-6)I.tri(a,A,B);if(q.y>1e-6)I.tri(a,B,d)}a=A;d=B}}s+=l}
  if(typeof cross==='number'&&o.a1!=null){// 弧形件兩端封口
   const P=[];for(const[p]of S)P.push([p.x,p.y]);const T=armoryEars(P);for(const[a,g]of[[o.a0??0,-1],[o.a1,1]]){const c=Math.cos(a),z=Math.sin(a),V=P.map(p=>this.v(p[0],p[1]*c,p[1]*z,0,-z*g,c*g,p[0],p[1],0,1,0,0,.3));for(let i=0;i<T.length;i+=3)g>0?I.tri(V[T[i]],V[T[i+2]],V[T[i+1]]):I.tri(V[T[i]],V[T[i+1]],V[T[i+2]])}}
  return this}
 rev(prof,o={}){return this.loft(o.s??32,prof,o)}
 // 擠出：XY 平面多邊形沿 Z 擠出，四周與端面都倒角
 prism(poly,d,o={}){this.seed();const b=Math.min(o.b??.008,d*.45),p=armoryCW(poly),n=p.length,h=d/2,I=this.o,Q=[];
  for(let i=0;i<n;i++){const a=p[(i+n-1)%n],c=p[i],e=p[(i+1)%n];let x=c[0]-a[0],y=c[1]-a[1],l=Math.hypot(x,y)||1;const A=[-y/l,x/l];x=e[0]-c[0];y=e[1]-c[1];l=Math.hypot(x,y)||1;const B=[-y/l,x/l],k=b/Math.max(.35,1+A[0]*B[0]+A[1]*B[1]);Q.push([c[0]-(A[0]+B[0])*k,c[1]-(A[1]+B[1])*k])}
  const near=(x,y)=>{let m=1e9,r=Q[0];for(const q of Q){const t=(q[0]-x)**2+(q[1]-y)**2;if(t<m){m=t;r=q}}return r};let u=0;
  for(const[a,c]of armoryStrips(p,b,true)){const l=Math.hypot(c.x-a.x,c.y-a.y),t=[c.x-a.x,c.y-a.y],mid=a.E>.9&&c.E>.9,qa=mid?near((a.x+c.x)/2,(a.y+c.y)/2):[a.x-a.n[0]*b,a.y-a.n[1]*b],qc=mid?qa:[c.x-c.n[0]*b,c.y-c.n[1]*b],z=h-b;
   const V=(g,zz,nz,uu,E)=>this.v(g.x,g.y,zz,nz?0:g.n[0],nz?0:g.n[1],nz,-zz,uu,.5,t[0],t[1],0,E);
   if(z>1e-5){const A=V(a,z,0,u,a.E),B=V(c,z,0,u+l,c.E),C=V(c,-z,0,u+l,c.E),D=V(a,-z,0,u,a.E);I.tri(A,B,C);I.tri(A,C,D)}
   for(const g of[1,-1]){const A=V(a,z*g,0,u,1),B=V(c,z*g,0,u+l,1),C=this.v(qc[0],qc[1],h*g,0,0,g,qc[1]*g,qc[0],.5,1,0,0,1),D=mid?C:this.v(qa[0],qa[1],h*g,0,0,g,qa[1]*g,qa[0],.5,1,0,0,1);
    if(g>0){I.tri(D,C,B);I.tri(D,B,A)}else{I.tri(D,B,C);I.tri(D,A,B)}}u+=l}
  const T=armoryEars(Q);for(const g of[1,-1]){const V=Q.map(q=>this.v(q[0],q[1],h*g,0,0,g,q[1]*g,q[0],.5,1,0,0,.12));for(let i=0;i<T.length;i+=3)g>0?I.tri(V[T[i]],V[T[i+1]],V[T[i+2]]):I.tri(V[T[i]],V[T[i+2]],V[T[i+1]])}
  return this}
 box(w,h,d,b=.008){return this.prism([[-w/2,-h/2],[-w/2,h/2],[w/2,h/2],[w/2,-h/2]],d,{b})}
 // 管線：控制點經 Catmull-Rom 平滑，平行移動標架避免扭轉
 tube(pts,r,o={}){this.seed();const n=o.n??pts.length*5,s=o.s??8,c=o.closed,N=pts.length,G=[],V=THREE.Vector3,I=this.o;
  for(let i=0;i<=n;i++){const f=i/n*(c?N:N-1),j=Math.min(Math.floor(f),c?N-1:N-2),t=f-j,g=k=>pts[c?(k%N+N)%N:Math.max(0,Math.min(N-1,k))],a=g(j-1),b=g(j),d=g(j+1),e=g(j+2);G.push(new V(...[0,1,2].map(x=>.5*(2*b[x]+(d[x]-a[x])*t+(2*a[x]-5*b[x]+4*d[x]-e[x])*t*t+(3*b[x]-a[x]-3*d[x]+e[x])*t*t*t))))}
  const T=G.map((_,i)=>new V().subVectors(G[Math.min(n,i+1)],G[Math.max(0,i-1)]).normalize());let U=new V(0,1,0);if(Math.abs(T[0].y)>.9)U.set(0,0,1);U.addScaledVector(T[0],-U.dot(T[0])).normalize();let L=0,pv=null;
  for(let i=0;i<=n;i++){U.addScaledVector(T[i],-U.dot(T[i])).normalize();const W=new V().crossVectors(T[i],U),R=r*(o.rf?o.rf(i/n):1);if(i)L+=G[i].distanceTo(G[i-1]);const row=[];
   for(let j=0;j<=s;j++){const a=j/s*armoryTau,C=Math.cos(a),S=Math.sin(a),x=U.x*C+W.x*S,y=U.y*C+W.y*S,z=U.z*C+W.z*S;row.push(this.v(G[i].x+x*R,G[i].y+y*R,G[i].z+z*R,x,y,z,L,a*r,i/n,W.x*C-U.x*S,W.y*C-U.y*S,W.z*C-U.z*S,0))}
   if(pv)for(let j=0;j<s;j++){I.tri(pv[j],pv[j+1],row[j+1]);I.tri(pv[j],row[j+1],row[j])}pv=row}
  this.ends=[G[0],T[0],G[n],T[n]];return this}
 // 軟管＋兩端金屬接頭
 hose(pts,r,o={}){const k=this.k,w=this.w;this.tube(pts,r,o);const[a,b,c,d]=this.ends;this.mat(o.fit??'STEEL');for(const[p,t]of[[a,b],[c,d.clone().negate()]])this.aim(p.toArray(),t.toArray(),()=>this.loft(armoryNg(6),[[-r*.4,0],[-r*.4,r*1.75],[r*1.5,r*1.75],[r*1.5,r*1.35],[r*3.4,r*1.35],[r*3.4,r*.9]],{b:r*.2,cb:0}));this.k=k;this.w=w;return this}
 bolt(r,h=r*.9){return this.loft(armoryNg(6),[[0,r],[h,r],[h,0]],{b:r*.28,cb:0})}
 // 法蘭面上一圈螺栓（沿 X）或徑向螺栓
 bolts(n,R,x,r,a0=0,dir=1){const k=this.k,w=this.w;this.mat('STEEL');this.ring(n,R,x,()=>this.at([0,0,0],dir===0?[0,0,armoryPi/2]:dir<0?[0,armoryPi,0]:null,()=>this.bolt(r)),a0);this.k=k;this.w=w;return this}
 // 起伏岩體：細分二十面體後位移，附撞擊坑
 rock(R,d,f){this.seed();const V=[],F=[],t=(1+Math.sqrt(5))/2,o=this.o,add=(x,y,z)=>{const l=Math.sqrt(x*x+y*y+z*z);V.push([x/l,y/l,z/l]);return V.length-1};
  for(const p of[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]])add(...p);
  let T=[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1];
  for(let i=0;i<d;i++){const M=new Map(),mid=(a,b)=>{const k=a<b?a*1e5+b:b*1e5+a;let m=M.get(k);if(m==null){const p=V[a],q=V[b];m=add(p[0]+q[0],p[1]+q[1],p[2]+q[2]);M.set(k,m)}return m},N=[];for(let j=0;j<T.length;j+=3){const[a,b,c]=[T[j],T[j+1],T[j+2]],x=mid(a,b),y=mid(b,c),z=mid(c,a);N.push(a,x,z,b,y,x,c,z,y,x,y,z)}T=N}
  const P=V.map(v=>{const r=R*f(v);return[v[0]*r,v[1]*r,v[2]*r]}),Nn=P.map(()=>[0,0,0]);
  for(let j=0;j<T.length;j+=3){const a=P[T[j]],b=P[T[j+1]],c=P[T[j+2]],x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2],n=[y*w-z*v,z*u-x*w,x*v-y*u];for(let k=0;k<3;k++)for(let q=0;q<3;q++)Nn[T[j+k]][q]+=n[q]}
  const b0=o.n;P.forEach((p,i)=>this.v(...p,...Nn[i],...p,0,1,0,0));for(let i=0;i<T.length;i+=3)o.tri(b0+T[i],b0+T[i+1],b0+T[i+2]);return this}
}

const armoryBox=(o,lo,hi)=>{const P=o.P,e=o.n*3;for(let k=0;k<3;k++){let a=lo[k],b=hi[k];for(let i=k;i<e;i+=3){const v=P[i];if(v<a)a=v;if(v>b)b=v}lo[k]=a;hi[k]=b}};
/* ── 佔據格：把不透明網格灑點到約 65 格的 3D 貼圖。R＝薄殼密度（投影用），G＝模糊密度（環境遮蔽用）── */
function armoryGrid(o){const P=o.P,I=o.I,lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];armoryBox(o,lo,hi);
 const h=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/54,g0=lo.map(v=>v-5.5*h),[X,Y,Z]=[0,1,2].map(k=>Math.ceil((hi[k]-lo[k])/h)+11),M=X*Y*Z,ih=1/h;if(!armoryTmp||armoryTmp[0].length<M)armoryTmp=[0,1].map(()=>new Float32Array(Math.max(M,2e5)));let[A,Q]=armoryTmp;A.fill(0,0,M);
 for(let i=0;i<o.m;i+=3){let a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3;const x0=P[a],y0=P[a+1],z0=P[a+2],x1=P[b],y1=P[b+1],z1=P[b+2],x2=P[c],y2=P[c+1],z2=P[c+2],ab=(x0-x1)*(x0-x1)+(y0-y1)*(y0-y1)+(z0-z1)*(z0-z1),bc=(x1-x2)*(x1-x2)+(y1-y2)*(y1-y2)+(z1-z2)*(z1-z2),ca=(x2-x0)*(x2-x0)+(y2-y0)*(y2-y0)+(z2-z0)*(z2-z0);if(ab>bc&&ab>=ca){const t=a;a=c;c=t}else if(ca>bc){const t=a;a=b;b=t} // 讓最長邊落在 a 的對面，細長三角形才不會過度取樣
  const ax=(P[a]-g0[0])*ih,ay=(P[a+1]-g0[1])*ih,az=(P[a+2]-g0[2])*ih,bx=(P[b]-P[a])*ih,by=(P[b+1]-P[a+1])*ih,bz=(P[b+2]-P[a+2])*ih,cx=(P[c]-P[a])*ih,cy=(P[c+1]-P[a+1])*ih,cz=(P[c+2]-P[a+2])*ih,nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx;
  const m=Math.ceil(Math.sqrt(bx*bx+by*by+bz*bz)*.8)||1,n=Math.ceil(Math.sqrt(cx*cx+cy*cy+cz*cz)*.8)||1,w=.55*Math.sqrt(nx*nx+ny*ny+nz*nz)/(m*n);
  for(let u=0;u<m;u++)for(let v=0;v<n;v++){let s=(u+.5)/m,t=(v+.5)/n;if(s+t>1){s=1-s;t=1-t}A[(ax+bx*s+cx*t|0)+X*((ay+by*s+cy*t|0)+Y*(az+bz*s+cz*t|0))]+=w}}
 for(let i=0;i<M;i++)if(A[i]>1)A[i]=1;
 // 可分離模糊；四周留白為零，跨行讀到的也是零，不必判斷邊界
 const D=new Uint8Array(M*2),blur=(a,b,c,d,e)=>{for(const t of[1,X,X*Y]){Q.fill(0,0,M);const n=M-4*t;if(c)for(let i=4*t;i<n;i++)Q[i]=A[i]*a+(A[i-t]+A[i+t])*b+(A[i-2*t]+A[i+2*t])*c+(A[i-3*t]+A[i+3*t])*d+(A[i-4*t]+A[i+4*t])*e;else for(let i=4*t;i<n;i++)Q[i]=A[i]*a+(A[i-t]+A[i+t])*b;[A,Q]=[Q,A]}};
 blur(.5,.25,0,0,0);for(let i=0;i<M;i++)D[i*2]=A[i]*255;blur(.2,.16,.12,.08,.04);for(let i=0;i<M;i++)D[i*2+1]=Math.min(255,A[i]*510);
 const t=new THREE.Data3DTexture(D,X,Y,Z);t.format=THREE.RGFormat;t.type=THREE.UnsignedByteType;t.minFilter=t.magFilter=THREE.LinearFilter;t.unpackAlignment=1;t.needsUpdate=true;
 return{t,g0:new THREE.Vector3(...g0),g1:new THREE.Vector3(ih/X,ih/Y,ih/Z),h}}

/* ── 著色器 ── */
const armoryVert=`attribute vec4 aK,aT;attribute vec3 aL;uniform mat4 uV2R;uniform vec4 uPal[AN],uPar[AN];
varying vec3 vN,vT,vP,vG,vL,vE;varying vec4 vC,vR;
void main(){int i=int(aK.x+.5);vC=uPal[i];vR=uPar[i];vE=vec3(aK.y/127.5-1.,aK.z/255.,aK.w);vec4 p=modelViewMatrix*vec4(position,1.);
 vP=p.xyz;vG=(uV2R*p).xyz;vN=normalMatrix*normal;vT=mat3(modelViewMatrix)*aT.xyz;vL=aL;gl_Position=projectionMatrix*p;}`;
// 共用：雜訊與程序攝影棚（鏡頭座標系：左上柔光主燈、右側冷色輪廓燈、頂部長燈、下方暖色反光）
const armoryLib=`precision highp float;precision highp sampler3D;
varying vec3 vN,vT,vP,vG,vL,vE;varying vec4 vC,vR;uniform mat4 uV2R;uniform float uT,uGl;uniform vec3 uLp[2],uLc[2];
const vec3 KD=vec3(-.545,.660,.517),RD=vec3(.905,.190,-.380);
float h1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(h1(i),h1(i+e.yxx),f.x),mix(h1(i+e.xyx),h1(i+e.yyx),f.x),f.y),mix(mix(h1(i+e.xxy),h1(i+e.yxy),f.x),mix(h1(i+e.xyy),h1(i+e.yyy),f.x),f.y),f.z);}
float bx(vec3 d,vec3 z,vec3 x,vec2 s,float r){float w=dot(d,z);x=normalize(x-z*dot(x,z));vec2 p=abs(vec2(dot(d,x),dot(d,cross(z,x))))/max(w,.06),e=vec2(.035+r*1.25);vec2 a=1.-smoothstep(s-e,s+e,p);return a.x*a.y*smoothstep(0.,.25,w);}
vec3 env(vec3 d,float r,float sh){float y=d.y;
 vec3 c=mix(vec3(.050,.034,.024),vec3(.040,.056,.066),smoothstep(-.55,.25,y))+vec3(.050,.062,.070)*smoothstep(.1,1.,y);
 c+=vec3(1.,.955,.88)*3.1*sh*bx(d,KD,vec3(1.,.25,0.),vec2(.62,.40),r);
 c+=vec3(.90,.97,1.)*1.0*bx(d,normalize(vec3(.12,.96,-.24)),vec3(1.,0.,0.),vec2(1.5,.16),r);
 c+=vec3(.42,.74,1.)*2.7*bx(d,normalize(RD),vec3(0.,1.,0.),vec2(1.15,.20),r);
 c+=vec3(.55,.80,1.)*.9*bx(d,normalize(vec3(-.88,.05,-.47)),vec3(0.,1.,0.),vec2(.9,.12),r);
 c+=vec3(1.,.47,.17)*.6*bx(d,normalize(vec3(.25,-.90,.36)),vec3(1.,0.,0.),vec2(1.1,.35),r);
 c+=vec3(.80,.90,1.)*.36*bx(d,normalize(vec3(.42,.10,.90)),vec3(1.,0.,0.),vec2(.30,.55),r);
 return c;}
`;
const armoryFrag=armoryLib+`uniform sampler3D uGrid;uniform vec3 uG0,uG1;uniform float uH;uniform vec4 uFr;
vec2 gd(vec3 p){return texture(uGrid,(p-uG0)*uG1).rg;}
float lob(float x,float a){float d=x*x*(a*a-1.)+1.;return a*a/max(3.1416*d*d,1e-5);}
// 岩面高度：碎粒＋兩種尺度的撞擊坑
float pit(vec3 p){vec3 i=floor(p-.5),f=p-i;float m=1.;for(int x=0;x<2;x++)for(int y=0;y<2;y++)for(int z=0;z<2;z++){vec3 o=vec3(x,y,z),q=i+o;float s=h1(q+7.);if(s<.45)continue;vec3 c=o+.5+.36*(vec3(h1(q),h1(q+3.),h1(q+5.))*2.-1.);float d=length(f-c)/(.20+.26*(s-.45)/.55);if(d<1.35)m=min(m,d<1.?.25+.95*d*d:1.20-.57*(d-1.));}return m;}
float rk(vec3 p){vec3 q=p+.03*(vec3(vn(p*9.),vn(p*9.+5.),vn(p*9.+11.))-.5);return .52*pit(q*6.5)+.24*pit(q*15.+4.)+.17*vn(p*30.)+.10*vn(p*75.);}
vec3 blue(float t){t=clamp(t,0.,1.);vec3 a=vec3(1.,.86,.66),b=vec3(1.,.66,.26),c=vec3(.70,.32,.52),d=vec3(.26,.40,.95),e=vec3(.55,.78,.92);
 return t<.25?mix(a,b,t*4.):t<.5?mix(b,c,t*4.-1.):t<.75?mix(c,d,t*4.-2.):mix(d,e,t*4.-3.);}
// 邊緣磨損：低頻遮罩決定哪一段被磨，高頻決定破口；邊緣窄於一像素時改用平均值
float wear(float E,float fe,vec3 q,float n1,float n2){float g=smoothstep(.50,.78,vn(q*4.3+11.))*.75+smoothstep(.62,.80,n1)*.35;return mix(smoothstep(0.,.18,E*.9-1.02+g*.72+(n2-.5)*.55),g*.30*step(.3,E),smoothstep(.35,1.,fe))*step(.05,E);}
void main(){vec3 N=normalize(vN),V=normalize(-vP);vec3 T=vT-N*dot(vT,N);T/=max(length(T),1e-4);vec3 B=cross(N,T);
 vec3 al=vC.rgb,em=vec3(0.),q=vL+vE.y*23.;float me=vC.a,ro=vR.x,E=vE.x,w=vE.z,an=0.,cav=1.,sp=1.;int pt=int(vR.y+.5);vec2 bp=vec2(0.),fw=fwidth(vL.xy);
 vec3 Ng=normalize(mat3(uV2R)*N),Lg=normalize(mat3(uV2R)*KD);
 float n1=vn(q*9.),n2=vn(q*42.),n3=vn(vec3(q.x*7.,q.y*130.,q.z*9.));
 float a1=gd(vG+Ng*uH*2.2).g*.5,a2=gd(vG+Ng*uH*5.).g*.5,ao=exp(-max(a1-.10,0.)*4.2-max(a2-.03,0.)*4.2);
 float tr=0.;vec3 s0=vG+Ng*uH*1.9;for(int i=0;i<10;i++)tr+=gd(s0+Lg*uH*(.8+float(i)*1.45)).r;float sh=exp(-max(tr-.12,0.)*2.6);
 cav=1.-.55*max(-E,0.);
 if(pt==1){ // 烤漆：面板色差、分割線、邊緣掉漆露出底金屬、縫隙積垢
  al*=.92+.16*n1;float ln=0.;
  if(w>.5){vec2 g=vL.xy*vec2(.8,1.)*w+vE.y*5.;vec2 id=floor(g),f=fract(g),a=fw*w,lw=vec2(.016)+a*.9;float z=vE.y*31.;
   vec4 on=step(.46,vec4(h1(vec3(id,z)),h1(vec3(id+vec2(1.,0.),z)),h1(vec3(id,z+9.)),h1(vec3(id+vec2(0.,1.),z+9.))));vec4 d=vec4(smoothstep(vec2(0.),lw,f),smoothstep(vec2(0.),lw,1.-f));
   ln=max(max((1.-d.x)*on.x,(1.-d.z)*on.y),max((1.-d.y)*on.z,(1.-d.w)*on.w));float hh=h1(vec3(id,z+4.));vec2 k=abs(f-.5);
   if(hh>.80){float m=max(k.x*1.25,k.y);ln=max(ln,1.-smoothstep(0.,lw.x*1.1,abs(m-.27)));al*=1.-.10*step(m,.27);}
   ln*=clamp(.06/max(max(a.x,a.y),.001),0.,1.);al*=1.+(hh-.5)*.10;}
  float ch=wear(E,fwidth(vE.x),q,n1,n2);
  float gr=clamp((1.-ao)*1.15-.15+(n1-.5)*.5,0.,1.)*.55+max(-E,0.)*.35;al=mix(al,al*vec3(.36,.31,.26),gr);
  al*=1.-.62*ln;al=mix(al,vec3(.40,.395,.385),ch);me=ch*.45;ro=clamp(ro+(n1-.5)*.16+(n3-.5)*.10+gr*.25,.12,.95);ro=mix(ro,.33,ch);cav*=1.-.5*ln;}
 else if(pt==2||pt==3||pt==11){ // 金屬：車削同心紋、滾花、熱變色
  float k=170.,x=q.x*k,fa=1.-smoothstep(.25,.8,fw.x*k);float l=(h1(vec3(floor(x),7.,1.))-.5)*fa;ro=clamp(ro+l*.14+(n1-.5)*.18+(n2-.5)*.07,.08,.9);bp.x+=l*.05;al*=1.+l*.10+(n1-.5)*.14;an=.55;
  if(pt==3){vec2 g=vec2(vL.x+vL.y,vL.x-vL.y)*62.;float f=1.-smoothstep(.2,.6,max(fw.x,fw.y)*62.);vec2 t=abs(fract(g)-.5)*2.;bp+=vec2(sign(fract(g.x)-.5)+sign(fract(g.y)-.5),sign(fract(g.x)-.5)-sign(fract(g.y)-.5))*.30*f;cav*=mix(.75,1.-.55*max(t.x,t.y)*max(t.x,t.y),f);an=0.;}
  if(pt==11){float t=w>.5?vL.x*w*.1:vL.z;al*=blue(w>.5?1.05-t:clamp(.50-vG.x*2.1,0.,1.)*.85+t*.18+(n1-.5)*.22)*1.35;}
  al=mix(al,vec3(.72,.71,.69)*max(al.g,.35)*1.35,smoothstep(.55,1.,E+(n2-.5)*.5)*.55);ro=mix(ro,.22,smoothstep(.5,1.,E)*.5);
  float gr=clamp((1.-ao)*1.1-.1+(n1-.5)*.4,0.,1.)*.6+max(-E,0.)*.3;al*=1.-.62*gr;ro=min(ro+gr*.25,.95);}
 else if(pt==4){vec2 g=vec2(vL.x*85.+vL.y*85.,vL.x*85.-vL.y*85.);float f=1.-smoothstep(.2,.7,max(fw.x,fw.y)*85.);bp+=vec2(cos(g.x*3.1416)+cos(g.y*3.1416),cos(g.x*3.1416)-cos(g.y*3.1416))*.22*f;al*=1.+1.6*f*step(.5,fract((g.x+g.y)*.25));}
 else if(pt==5){ // 岩石：多尺度起伏、礦脈、殘溫裂縫
  vec2 e=vec2(.007,0.);float h0=rk(vG);vec3 g=vec3(rk(vG+e.xyy),rk(vG+e.yxy),rk(vG+e.yyx))-h0;g/=e.x;g-=Ng*dot(g,Ng);vec3 Nr=normalize(Ng-g*.050);N=normalize(transpose(mat3(uV2R))*Nr);Ng=Nr;
  float a=vn(vG*3.4),b=vn(vG*11.+3.),c=vn(vG*90.);al=mix(vec3(.120,.106,.097),vec3(.255,.225,.195),smoothstep(.25,.80,a*.6+b*.4));al=mix(al,vec3(.30,.155,.075),smoothstep(.60,.82,vn(vG*4.+9.))*.45);
  al*=(.62+.55*h0)*(.86+.28*c);al=mix(al,vec3(.36,.335,.30),smoothstep(.72,.98,h0)*.35);ro=.9;cav*=clamp(.30+h0*1.05,0.,1.1);
  vec3 cq=vG+.10*vec3(vn(vG*7.),vn(vG*7.+4.),vn(vG*7.+8.));float r=abs(vn(cq*2.5+31.)-.5)+abs(b-.5)*.05,k=1.-smoothstep(.002,.020,r);k*=smoothstep(.40,.58,vn(vG*2.6+21.));em=mix(vec3(1.,.11,.010),vec3(1.,.42,.08),k)*k*k*2.4*(.75+.25*sin(uT*1.3+a*9.));al*=1.-.75*(1.-smoothstep(.010,.055,r));}
 else if(pt==7){float f=fract((vL.x+vL.y)*w+.25),a=max(fw.x+fw.y,.0001)*w,s=smoothstep(.5-a,.5+a,f)-smoothstep(1.-a,1.+a,f)+1.-smoothstep(-a,a,f);al=mix(al,vec3(.022,.024,.026),clamp(s,0.,1.));al*=.9+.2*n1;float ch=max(wear(E,fwidth(vE.x),q,n1,n2),smoothstep(.70,.78,n1*.7+n2*.3));al=mix(al,vec3(.38),ch);me=ch*.45;ro=mix(ro+(n1-.5)*.2,.35,ch);}
 else if(pt==8){float f=max(dot(N,V),0.);em=mix(al,al*.7+.3,f*f*f*.42)*vR.z*uGl*(.80+.28*vn(vec3(vL.xy*14.,uT*1.7)))*(.55+.45*f);al=vec3(.02);}
 else if(pt==9){float k=w>.5?w:62.,x=(vE.z>99.?vL.y:vL.x)*(vE.z>99.?k*.5:k),fa=1.-smoothstep(.22,.7,(vE.z>99.?fw.y:fw.x)*(vE.z>99.?k*.5:k)),f=fract(x)*2.-1.;if(vE.z>99.)bp.y+=f*.75*fa;else bp.x+=f*.75*fa;cav*=mix(.72,1.-.75*f*f*f*f,fa);al*=.86+.28*mix(.5,h1(vec3(floor(x),2.,3.)),fa);ro+=.08*(n1-.5);an=.35;}
 else if(pt==10){ // 鏡片：深色玻璃、同心鍍膜、內部餘光
  float r=vL.z,nv=clamp(dot(N,V),0.,1.);em=al*vR.z*uGl*(.10+1.5*pow(max(1.-r,0.),1.6)+.55*smoothstep(.035,.0,abs(r-.62))+.30*smoothstep(.02,.0,abs(r-.82)))*(.35+.65*nv);sp=1.6+2.*pow(1.-nv,3.);al=mix(vec3(.018,.010,.022),vec3(.05,.02,.06),nv);}
 else if(pt==12){ // 冰晶：假折射＋內部裂紋＋背光
  float nv=clamp(dot(N,V),0.,1.);vec3 R2=refract(-V,N,.74);float to=.35+1.15*h1(floor(Ng*6.+3.5)),k=vn(vG*vec3(7.,15.,15.)+R2*1.6),c=pow(max(1.-abs(vn(vG*vec3(6.,13.,13.)+R2*2.4+5.)-.5)*2.,0.),14.);vec3 b=env(normalize(R2+vec3(0.,.25,0.)),.06,1.);
  em=mix(vec3(.010,.085,.24),vec3(.07,.44,.80),k*k*1.4)*to*.85*uGl+vec3(.25,.72,1.)*b*.42*to+vec3(.5,.9,1.)*(.38*c*to+.40*pow(1.-nv,3.)+1.05*max(E,0.));al=vec3(.02,.05,.07);sp=2.2;}
 else {al*=.9+.2*n1;ro=clamp(ro+(n1-.5)*.2,.1,.95);}
 if(uFr.w>0.&&pt!=8&&pt!=12&&pt!=10){ // 結霜：離霜心越近越厚，朝上與邊緣先結
  float f=1.-length((vG-uFr.xyz)*vec3(1.,.8,.8))/uFr.w;f=smoothstep(.16,.70,f+(vn(vG*11.)-.5)*.55+(vn(vG*37.)-.5)*.42+Ng.y*.16+max(E,0.)*.12);
  al=mix(al,vec3(.40,.52,.60)*(.80+.35*n2),f*.80);me*=1.-f*.85;ro=mix(ro,.55,f);bp*=1.-.5*f;em+=vec3(.6,.9,1.)*f*step(.985,h1(floor(vG*150.)))*.35;}
 if(pt!=5)N=normalize(N-T*bp.y-B*bp.x+(vec3(n1,n2,vn(q*8.+5.))-.5)*.022);
 {vec3 dx=dFdx(vN),dy=dFdy(vN);float k=min((dot(dx,dx)+dot(dy,dy))*.55/max(dot(vN,vN),1e-6),.20);ro=sqrt(sqrt(clamp(ro*ro*ro*ro+k,0.,1.)));}
 float nv=clamp(dot(N,V),1e-3,1.);vec3 bn=N;if(an>0.){vec3 ax=cross(cross(T,V),T);bn=normalize(mix(N,ax/max(length(ax),1e-4),an*.55));}
 vec3 R=reflect(-V,bn),Rg=normalize(mat3(uV2R)*R);
 float ot=0.;for(int i=0;i<5;i++)ot+=gd(s0+Rg*uH*(1.6+float(i)*2.4)).g*.5;float so=exp(-max(ot-.10,0.)*2.6)*mix(1.,ao,.45);
 vec3 F0=mix(vec3(.045)*sp,al,me);float r2=ro*ro;vec4 c0=vec4(-1.,-.0275,-.572,.022)*ro+vec4(1.,.0425,1.04,-.04);float a4=min(c0.x*c0.x,exp2(-9.28*nv))*c0.x+c0.y;vec2 AB=vec2(-1.04,1.04)*a4+c0.zw;
 vec3 S=env(R,r2,mix(sh,1.,.12))*so*(F0*AB.x+AB.y*sp);
 vec3 D=vec3(1.,.955,.88)*1.12*max(dot(N,KD),0.)*sh+(vec3(.40,.66,.90)*.42*max(dot(N,normalize(RD))*.85+.15,0.)+mix(vec3(.11,.066,.04),vec3(.085,.110,.130),N.y*.5+.5)+vec3(.07,.08,.085)*max(N.z,0.))*ao;
 vec3 c=al*(1.-me)*D+S;
 for(int i=0;i<2;i++){vec3 l=uLp[i]-vG;float d2=dot(l,l),d=sqrt(d2);l/=max(d,1e-4);float nl=dot(Ng,l);vec3 h=normalize(l+normalize(mat3(uV2R)*V));
  c+=uLc[i]*uGl/(d2*6.+.12)*(al*(1.-me)*max(nl*.8+.2,0.)+F0*lob(max(dot(Ng,h),0.),max(r2,.09))*max(nl,0.)*.55)*ao;}
 c=c*cav+em;if(!(c.r+c.g+c.b<1e4))c=vec3(0.);gl_FragColor=vec4(clamp(c,0.,40.),1.);}`;
/* 能量材質（預乘 alpha）：模式寫在頂點 w：0 玻璃 1 光球 2 黑洞 3 切割刃 4 尾焰 5 電弧 6 光束 7 寒霧 */
const armoryGlow=armoryLib+`
vec4 hole(vec3 ro,vec3 rd){const float rs=.100;ro/=rs;const float RP=6.6;float b=dot(ro,rd),c=dot(ro,ro)-RP*RP,h=b*b-c;if(h<=0.)return vec4(0.);
 vec3 p=ro+rd*max(-b-sqrt(h),0.),v=rd,A=normalize(vec3(-.30,1.,.42)),X=normalize(cross(A,vec3(0.,0.,1.))),Y=cross(A,X);vec3 L=cross(p,v);float h2=dot(L,L),a=0.,mn=9.;vec3 col=vec3(0.);
 for(int i=0;i<64;i++){float r=length(p);mn=min(mn,r);if(r<1.){a=1.;break;}if(r>RP+.1)break;float dt=clamp(.16*(r-.75),.05,.42);v-=1.5*h2*p/(r*r*r*r*r)*dt;vec3 o=p;p+=v*dt;float s0=dot(o,A),s1=dot(p,A);
  if(s0*s1<0.){vec3 x=mix(o,p,s0/(s0-s1));float d=length(x),k=smoothstep(2.1,2.7,d)*(1.-smoothstep(3.6,5.7,d));if(k>0.){float ph=atan(dot(x,Y),dot(x,X)),w=uT*5./pow(max(d,1.),1.5);
    vec2 sw=vec2(cos(ph-w),sin(ph-w));float n=vn(vec3(sw*2.6,d*4.5))*.65+vn(vec3(sw*7.,d*13.))*.5;vec3 tg=normalize(cross(A,x));float dp=1.-.42*dot(tg,normalize(v));dp=dp*dp*dp;float hot=1.-smoothstep(2.1,4.4,d);
    vec3 e=mix(vec3(1.,.26,.035),vec3(1.,.78,.48),hot)*(.30+1.35*hot*hot)*(.35+n)*dp;float t=k*clamp(.35+n*.55,0.,1.);col+=(1.-a)*min(e,vec3(2.3))*k;a+=(1.-a)*t*.8;}}}
 float ring=exp(-abs(mn-1.55)*16.)*step(1.,mn);col+=(1.-a)*vec3(1.,.72,.42)*ring*1.1;a=max(a,(1.-a)*ring*.5+a);return vec4(col*uGl,clamp(a,0.,1.));}
void main(){vec3 N=normalize(vN),V=normalize(-vP);float f=clamp(abs(dot(N,V)),0.,1.);int m=int(vE.z+.5);vec3 C=vC.rgb,c=vec3(0.);float a=0.;
 if(m==0){vec3 R=reflect(-V,N);float F=.05+.95*pow(1.-f,4.);c=env(R,.02,1.)*F*1.25+C*.05*pow(1.-f,2.);a=clamp(F*.55+.03,0.,1.);}
 else if(m==1){float g=pow(max(f,0.),2.2);c=C*g*g*(.80+.35*vn(vG*14.+uT*1.5))*uGl;}
 else if(m==2){vec4 h=hole((uV2R*vec4(0.,0.,0.,1.)).xyz,normalize(mat3(uV2R)*vP));c=h.rgb;a=h.a;}
 else if(m==3){float t=vL.z,n=vn(vec3(vL.y*16.-uT*9.,t*9.,uT*2.)),n2=vn(vec3(vL.y*50.-uT*22.,t*4.,3.));t=clamp((1.-t)/.153,0.,1.);float ed=1.-smoothstep(0.,.09,abs(t-.08)),q=max(1.-t,0.);c=(mix(vec3(1.,.55,.22),C,.35)*ed*2.4+C*q*q*q*(.25+2.2*n*n2)*1.3)*uGl;}
 else if(m==4){float t=vL.z,n=vn(vec3(vL.y*18.,vL.x*14.-uT*16.,2.));c=mix(vec3(.85,.97,1.),C,smoothstep(0.,.45,t))*pow(max(1.-t,0.),2.)*(.4+n)*pow(max(f,0.),1.3)*2.6;}
 else if(m==5){float n=vn(vec3(vL.x*11.-uT*5.,vE.y*30.,uT*3.));c=mix(C,vec3(1.),.45*n)*smoothstep(.30,.75,n)*3.2*uGl*sin(clamp(vL.z,0.,1.)*3.1416);}
 else if(m==6){float t=vL.z;c=C*pow(max(f,0.),2.)*(.35+.65*t)*1.3*uGl*(.8+.3*vn(vec3(vL.x*20.-uT*9.,1.,1.)));}
 else{float n=vn(vG*7.-vec3(uT*.35,0.,0.))*.6+vn(vG*17.-vec3(uT*.6,0.,0.))*.4;c=C*pow(max(f,0.),2.5)*smoothstep(.35,.8,n)*.30;}
 if(!(c.r+c.g+c.b<1e4))c=vec3(0.);c=clamp(c,0.,40.);gl_FragColor=vec4(c,a);}`;

/* ── 十二件武器 ──
   light：發光體位置與顏色（照亮周圍零件）；view：縮圖角度 [偏航,俯仰,側傾]；move：會動的圖層；
   size：細長武器略放大，在圓窗裡份量才相當（預設 1）；turn：靜止偏航（切割環要轉開，不然只看得到側面） */
const armorySpec={
 /* 軌道雷射：厚重後膛 → 熱變色散熱片 → 外露鏡組 → 聚焦頭，被一對音叉長顎夾住（呼應艦艏） */
 laser:{light:[[.86,0,0],[2.4,.75,.10],[-.10,0,0],[2.0,.6,.08]],view:[-.62,.30,.56],size:1.14,glow:t=>.92+.10*Math.sin(t*2.1),build(k){
  const RR=armoryRR;
  k.mat('GRAPH').loft(RR(.92,1,.34),[[-.92,0],[-.92,.165],[-.88,.190],[-.40,.190],[-.32,.135],[-.32,0]],{b:.012});
  // 後膛裝甲：左右側板、散熱柵、銘牌
  for(const s of[-1,1]){k.mat('HULL',7).at([-.64,.0,s*.180],null,()=>k.prism([[-.23,-.085],[-.23,.105],[-.17,.145],[.10,.145],[.22,.065],[.22,-.085],[.12,-.135],[-.18,-.135]],.044,{b:.010}));
   k.mat('GUN');for(let i=0;i<6;i++)k.at([-.81+i*.042,-.02,s*.203],[0,0,-.35],()=>k.box(.017,.125,.014,.004));k.mat('FIRE').at([-.705,-.02,s*.2035],null,()=>k.box(.22,.016,.006,.002));
   k.mat('ORANGE').at([-.505,.088,s*.203],null,()=>k.prism([[-.045,-.02],[-.025,.02],[.045,.02],[.025,-.02]],.006,{b:.002}));k.mat('GRAPH').at([-.505,-.045,s*.203],null,()=>k.box(.10,.085,.008,.004));k.mat('CYAN').at([-.525,-.028,s*.208],null,()=>k.box(.034,.010,.004,.001));k.mat('STEEL').at([-.485,-.028,s*.207],[0,-s*armoryPi/2,0],()=>k.bolt(.011));
   for(const[x,y]of[[-.845,.085],[-.845,-.065],[-.555,-.112],[-.445,.052]])k.at([x,y,s*.201],[0,-s*armoryPi/2,0],()=>k.bolt(.012))}
  k.mat('HULL',7).at([-.66,.200,0],null,()=>k.prism([[-.20,-.02],[-.17,.028],[.10,.028],[.20,-.02]],.22,{b:.010}));
  // 頂部瞄準儀
  k.mat('GRAPH').at([-.62,.258,0],null,()=>k.box(.20,.040,.060,.010));k.at([-.60,.312,0],null,()=>{k.mat('HULL').rev([[-.12,0],[-.12,.036],[.07,.036],[.085,.046],[.14,.046],[.14,.034],[.118,.034]],{b:.006,s:20});k.mat('SCOPE').rev([[.108,.035],[.120,.022],[.124,0]],{s:20,b:0});k.mat('KNURL').rev([[-.06,.036],[-.06,.044],[.0,.044],[.0,.036]],{b:.003,s:20})});
  // 尾蓋與電纜
  k.mat('STEEL').rev([[-.955,0],[-.955,.105],[-.915,.12],[-.915,.135]],{b:.008});k.mat('KNURL').rev([[-.985,0],[-.985,.050],[-.950,.050]],{b:.006,s:24});k.bolts(8,.088,-.955,.010,.2,-1);
  k.mat('RUBBER');for(const s of[-1,1])k.hose([[-.90,-.11,s*.09],[-.99,-.19,s*.12],[-.88,-.270,s*.10],[-.70,-.258,s*.078]],.018,{n:18});
  // 下掛電容組
  for(const s of[-1,1])k.at([-.52,-.248,s*.072],null,()=>{k.mat('GUN').rev([[-.20,0],[-.20,.050],[-.165,.062],[-.14,.062]],{b:.006,s:24});k.mat('COPPER').rev([[-.14,.056],[.10,.056]],{s:24});k.mat('GUN').rev([[.10,.062],[.13,.062],[.165,.045],[.165,0]],{b:.006,s:24});k.mat('ORANGE').rev([[-.045,.056],[-.045,.063],[-.005,.063],[-.005,.056]],{b:.003,s:24})});
  k.mat('GRAPH').at([-.52,-.18,0],null,()=>k.box(.10,.06,.20,.010));k.at([-.38,-.18,0],null,()=>k.box(.05,.06,.18,.010));
  // 散熱段：熾熱內管＋熱變色鰭片＋四支拉桿
  k.mat('FIRE').rev([[-.34,.074],[.16,.074]],{s:24});for(let i=0;i<9;i++){const x=-.280+i*.048,q=.215-.005*Math.abs(i-4);k.mat('TITAN').rev([[x-.008,.076],[x-.008,q],[x+.008,q],[x+.008,.076]],{b:.004,s:40})}
  k.mat('STEEL');k.ring(4,.168,0,()=>k.at([-.08,0,0],null,()=>k.rev([[-.25,.014],[.25,.014]],{s:10})),.785);
  // 中段卡箍
  k.mat('HULL').rev([[.140,.10],[.140,.180],[.165,.198],[.215,.198],[.235,.180],[.235,.10]],{b:.009,s:40});k.mat('ORANGE').rev([[.177,.198],[.177,.202],[.203,.202],[.203,.198]],{b:.002,s:40});k.bolts(12,.150,.235,.0085,.13);
  // 外露鏡組：三片光學環
  k.mat('GUN').rev([[.23,.078],[.30,.078],[.30,.060],[.62,.060]],{b:.006,s:24});
  for(const[x,q]of[[.300,.140],[.365,.152],[.430,.164]]){k.mat('BRASS').rev([[x-.013,q-.026],[x-.013,q],[x+.013,q],[x+.013,q-.026]],{b:.005,s:36,closed:1});k.mat('LENS').rev([[x-.004,.058],[x-.010,q*.5],[x-.004,q-.022]],{s:32,b:0});k.rev([[x+.004,q-.022],[x+.010,q*.5],[x+.004,.058]],{s:32,b:0})}
  // 聚焦頭：短喇叭罩、石墨環、鋼唇、主鏡
  k.mat('HULL',6).rev([[.48,.10],[.48,.185],[.52,.215],[.62,.240],[.655,.240]],{b:.010,s:48});k.mat('GRAPH').rev([[.655,.230],[.695,.230]],{s:48});k.mat('STEEL').rev([[.695,.224],[.695,.250],[.75,.250],[.762,.238],[.762,.214],[.728,.200]],{b:.006,s:48});
  k.mat('LENS').rev([[.725,.204],[.752,.165],[.770,.105],[.778,.045],[.780,0]],{s:48,b:0,sm:.5});k.bolts(16,.227,.761,.0070,.1);k.mat('GUN').ring(20,.230,.675,()=>k.box(.032,.014,.020,.003));
  // 音叉長顎：石墨骨架、白色裝甲、熾熱內緣、三枚磁極
  k.ring(2,0,0,()=>{k.mat('GRAPH').prism([[.12,.185],[.19,.265],[.40,.325],[.92,.330],[1.17,.285],[1.36,.180],[1.375,.140],[1.335,.138],[1.16,.200],[.93,.238],[.82,.262],[.44,.262],[.30,.220],[.24,.185]],.100,{b:.012});
   k.mat('HULL',5).prism([[.36,.300],[.43,.350],[.90,.356],[1.02,.336],[.985,.292],[.90,.300],[.46,.300]],.130,{b:.010});k.mat('HULL').prism([[1.045,.332],[1.17,.306],[1.30,.232],[1.27,.212],[1.15,.262],[1.02,.290]],.118,{b:.008});
   for(const s of[-1,1]){k.mat('ORANGE').at([.70,.328,s*.0655],null,()=>k.prism([[-.07,-.010],[-.055,.010],[.07,.010],[.055,-.010]],.006,{b:.002}));k.mat('STEEL');for(const[x,y]of[[.50,.326],[.88,.330]])k.at([x,y,s*.065],[0,-s*armoryPi/2,0],()=>k.bolt(.013));k.mat('GUN').at([.70,.284,s*.051],null,()=>k.box(.30,.020,.012,.004))}
   k.mat('FIRE').prism([[.84,.262],[.94,.240],[1.165,.200],[1.330,.141],[1.325,.130],[1.155,.187],[.93,.226],[.84,.250]],.028,{b:.003});
   for(const[x,y,a]of[[.905,.222,-.18],[1.035,.198,-.20],[1.160,.168,-.30]])k.at([x,y,0],[0,0,a-armoryPi/2],()=>{k.mat('BRASS').rev([[-.030,.030],[.006,.030],[.012,.022],[.012,0]],{b:.004,s:16});k.mat('COPPER').rev([[-.024,.034],[-.006,.034]],{s:16});k.mat('STEEL').rev([[.010,.014],[.034,.006],[.036,0]],{b:0,s:12})})},0);
  k.on('E',()=>{k.mat('FIRE',1).at([1.10,0,0],null,()=>k.rev(armoryBall(.105),{s:24,b:0}));k.mat('WHITE',1).at([1.10,0,0],null,()=>k.rev(armoryBall(.042),{s:16,b:0}));k.mat('FIRE',6).rev([[.765,.150],[.95,.050],[1.10,.010]],{s:24,sm:-1});
   for(const[x,y]of[[.918,.186],[1.045,.162],[1.172,.132]])for(const s of[-1,1])k.mat('FIRE',5).tube([[x,s*y,0],[x+.05,s*y*.55,.02*s],[1.10,0,0]],.0045,{n:10,s:5})})}},

 /* 洲際飛彈齊射：七連裝六角彈架，彼此錯位的彩色彈頭 */
 missile:{light:[[-1.0,0,0],[1.2,.4,.06],[-.9,.2,.2],[0,0,0]],view:[-.74,.36,.40],size:1.08,glow:t=>.95+.08*Math.sin(t*3),build(k){
  const one=(noseM,band)=>{ // 單枚飛彈：噴嘴、彈體分段、鴨翼、卵形彈頭
   k.mat('GUN').rev([[-.74,.030],[-.84,.066],[-.845,.072],[-.835,.074],[-.74,.045],[-.735,.085]],{b:.002,s:20});k.mat('FIRE').rev([[-.785,.046],[-.775,0]],{s:14,b:0});
   k.mat('HULL').rev([[-.735,.060],[-.735,.094],[-.70,.106],[-.46,.106]],{b:.006,s:28});k.mat('GUN').rev([[-.46,.100],[-.44,.100]],{s:28});k.mat('HULL',5).rev([[-.44,.106],[.14,.106]],{b:.006,s:28});
   k.mat('GRAPH').rev([[.14,.106],[.145,.109],[.205,.109],[.21,.106]],{b:.002,s:28});k.mat(band).rev([[.225,.106],[.225,.1085],[.250,.1085],[.250,.106]],{b:.001,s:28});k.mat('HULL').rev([[.21,.1055],[.29,.1055]],{s:28});
   k.mat('STEEL').rev([[.29,.101],[.302,.101]],{s:28});k.mat(noseM).rev([[.302,.1055],[.36,.102],[.42,.092],[.48,.075],[.53,.054],[.565,.034],[.58,.022]],{b:.002,s:28,sm:.6});k.mat('STEEL').rev([[.578,.023],[.60,.019],[.625,.007],[.68,.005],[.68,0]],{b:.002,s:12});
   k.mat('GUN').at([-.15,.108,0],null,()=>k.box(.52,.010,.022,.003))};
  const fin=()=>{k.mat('GRAPH').prism([[-.72,.10],[-.755,.205],[-.655,.215],[-.44,.10]],.016,{b:.005});k.mat('ORANGE').prism([[-.7515,.190],[-.757,.209],[-.655,.219],[-.622,.200]],.019,{b:.004});k.mat('STEEL').prism([[-.70,.10],[-.70,.122],[-.50,.122],[-.47,.10]],.030,{b:.005})};
  const can=()=>{k.mat('GUN').prism([[.02,.10],[.0,.160],[.045,.162],[.12,.10]],.011,{b:.003})};
  const N=['ORANGE','YELLOW','ORANGE','YELLOW','ORANGE','YELLOW'],R=.262;
  k.at([.24,0,0],null,()=>one('RED','RED'));
  for(let i=0;i<6;i++){const a=i/6*armoryTau+armoryPi/6;k.at([0,0,0],[a,0,0],()=>k.at([i%2?.10:-.02,R,0],null,()=>{one(N[i],i%2?'ORANGE':'RED');for(const s of[-1,0,1])k.at([0,0,0],[s*1.12,0,0],()=>{fin();if(s)can()})}))}
  // 彈架：兩道六角框、每枚一組抱箍、連接腹板、三根縱樑
  for(const x of[-.34,.06]){const w=.040;k.mat('GRAPH').loft(armoryNg(6,armoryPi/6),[[x-w,.430],[x-w,.474],[x+w,.474],[x+w,.430]],{b:.010,closed:1,cb:.03});
   k.mat('STEEL');k.at([x,0,0],null,()=>{const c=()=>k.rev([[-.022,.108],[-.022,.128],[.022,.128],[.022,.108]],{b:.005,s:28,closed:1});c();k.ring(6,R,0,c,armoryPi/6)});
   k.mat('GUN').ring(6,.131,x,()=>k.box(.030,.030,.052,.006),armoryPi/6);k.ring(6,.400,x,()=>k.box(.036,.050,.070,.008),armoryPi/6);k.ring(6,.262,x,()=>k.box(.026,.17,.018,.004),0);
   k.mat('HAZ',11).ring(3,.4105,x,()=>k.box(.081,.020,.20,.004),0);k.bolts(6,.420,x+w,.012,armoryPi/6);
   k.ring(6,.474,x,()=>{k.mat('HULL').box(.10,.034,.070,.010);k.mat('STEEL').at([0,.016,0],[0,0,armoryPi/2],()=>k.bolt(.014))},armoryPi/6)}
  k.ring(3,.446,-.14,i=>{k.mat('HULL',6).box(.62,.052,.058,.012);k.mat('GUN').at([0,.027,0],null,()=>k.box(.24,.010,.036,.003));k.mat(i?'FIRE':'CYAN').at([.0,.033,0],null,()=>k.box(.10,.005,.010,.002))},armoryPi/6+armoryPi/3);
  // 點火歧管
  k.mat('BRASS').rev([[-.56,.120],[-.575,.135],[-.56,.150],[-.545,.135]],{closed:1,b:0,s:36,sm:-1});k.mat('RUBBER').ring(6,0,0,()=>k.hose([[-.56,.145,.0],[-.60,.18,.05],[-.66,.205,.07],[-.70,.20,.03]],.010,{n:12,s:6,fit:'BRASS'}),0);
  k.on('E',()=>{const j=(x,y,a)=>k.at([0,0,0],[a,0,0],()=>k.at([x,y,0],null,()=>{k.mat('FIRE',1).at([-.80,0,0],null,()=>k.rev(armoryBall(.062),{s:14,b:0}))}));j(.24,0,0);for(let i=0;i<6;i++)j(i%2?.10:-.02,R,i/6*armoryTau+armoryPi/6)})}},

 /* 小行星撞擊：巨岩被四支液壓爪扣在推進座上 */
 asteroid:{light:[[-1.02,0,0],[.25,.9,1.2],[.25,.1,.3],[.5,.12,.02]],view:[-.62,.30,.22],glow:t=>.9+.12*Math.sin(t*5)*Math.sin(t*3.1),build(k){
  const cr=[[.35,.55,.75,.42,.20],[.75,-.30,.55,.30,.13],[.10,-.75,.62,.26,.11],[.62,.70,-.30,.36,.15],[-.15,.30,.95,.24,.10],[.95,.20,.12,.22,.10],[.3,-.2,.93,.16,.07],[.55,.15,-.85,.40,.16],[.80,.42,.42,.14,.06]].map(c=>{const l=Math.hypot(c[0],c[1],c[2]);return[c[0]/l,c[1]/l,c[2]/l,c[3],c[4]]});
  k.mat('ROCK').at([.22,0,0],null,()=>k.rock(.565,5,v=>{const[x,y,z]=v,n=armoryNoise;let r=.80+.42*n(x*1.5+7,y*1.5+3,z*1.5+5);const f=n(x*2.6+11,y*2.6,z*2.6+9);r+=.14*(1-Math.abs(f*2-1))+.07*n(x*6,y*6+4,z*6)+.030*n(x*14+3,y*14,z*14)+.014*n(x*30,y*30,z*30+7);
   for(const c of cr){const o=x*c[0]+y*c[1]+z*c[2];if(o<Math.cos(c[3]*1.5))continue;const d=Math.acos(Math.min(1,o))/c[3];{const b=d<1?(d*d-1)*c[4]:0,rim=Math.exp(-((d-1.02)**2)*22)*c[4]*.32;r+=b*.9+rim}}return r*(1+.10*x)}));
  // 承座：碟形托盤、環樑、推進艙
  k.mat('GRAPH').rev([[-.30,.40],[-.40,.44],[-.50,.44],[-.50,.30],[-.44,.28],[-.36,.24],[-.34,.0]],{b:.012,s:48});k.mat('HULL',6).rev([[-.335,.432],[-.345,.466],[-.475,.466],[-.495,.435]],{b:.012,s:48});k.mat('HAZ',9).rev([[-.385,.467],[-.385,.470],[-.435,.470],[-.435,.467]].reverse(),{b:.001,s:48});
  k.mat('GUN').rev([[-.78,0],[-.78,.23],[-.74,.27],[-.62,.27],[-.58,.31],[-.49,.31]],{b:.010,s:40});k.mat('HULL',7).rev([[-.735,.268],[-.735,.282],[-.625,.282],[-.625,.268]],{b:.008,s:40});k.bolts(16,.375,-.50,.012,0,-1);
  // 噴嘴：一大四小
  const bell=(s,n)=>k.at([-.76,0,0],null,()=>{k.mat('STEEL').rev([[-.055,.062],[-.03,.075],[-.03,.10],[.02,.10]],{b:.004,s:n});k.mat('TITAN').rev([[-.23,.118],[-.235,.132],[-.225,.136],[-.17,.118],[-.10,.085],[-.05,.058]],{b:0,s:n,sm:.7});k.mat('GUN').rev([[-.05,.045],[-.10,.072],[-.17,.105],[-.23,.120]].reverse(),{b:0,s:n,sm:.6});k.mat('CYAN').rev([[-.11,.074],[-.095,0]],{s:n,b:0});k.mat('STEEL');for(let i=0;i<3;i++)k.rev([[-.108-i*.045,.090+i*.0165],[-.100-i*.045,.096+i*.0165],[-.095-i*.045,.082+i*.0165]],{b:0,s:n})},s);
  bell(1.15,30);k.ring(4,.235,.045,()=>bell(.62,16),0);
  // 液壓爪
  k.ring(4,0,0,i=>{const J=(x,y,r,w)=>{k.at([x,y,0],[0,armoryPi/2,0],()=>{k.mat('STEEL').rev([[-w,0],[-w,r],[w,r],[w,0]],{b:.007,s:16});k.mat('GUN').rev([[-w-.012,0],[-w-.012,r*.55],[w+.012,r*.55],[w+.012,0]],{b:.004,s:6})})};
   k.mat('GRAPH').prism([[-.50,.40],[-.52,.50],[-.44,.545],[-.38,.50],[-.36,.42]],.115,{b:.010});
   for(const s of[-1,1])k.mat('HULL',7).at([0,0,s*.044],null,()=>k.prism([[-.46,.455],[-.475,.505],[-.18,.755],[-.10,.755],[-.09,.70],[-.14,.655],[-.40,.455]],.030,{b:.008}));
   k.mat('HAZ',9).prism([[-.155,.665],[-.16,.755],[-.08,.785],[.32,.765],[.385,.705],[.36,.645],[.28,.655],[-.07,.670]],.066,{b:.010});k.mat('GRAPH').at([.10,.778,0],null,()=>k.box(.26,.030,.090,.010));
   k.mat('GUN').prism([[.30,.655],[.31,.735],[.39,.740],[.56,.630],[.66,.455],[.655,.375],[.60,.44],[.50,.555],[.40,.630]],.080,{b:.012});k.mat('STEEL').prism([[.545,.60],[.575,.635],[.685,.455],[.675,.340],[.640,.365],[.635,.455]],.046,{b:.010});
   k.mat('RUBBER').at([.10,.640,0],null,()=>k.box(.24,.05,.10,.010));
   J(-.44,.485,.050,.075);J(-.125,.715,.052,.070);J(.345,.700,.046,.058);
   k.mat('STEEL').tube([[-.30,.60,0],[-.02,.812,0]],.013,{n:1,s:10});k.mat('GUN').tube([[-.40,.560,0],[-.20,.690,0]],.026,{n:1,s:12});
   k.mat('RUBBER');for(const s of[-1,1])k.hose([[-.46,.50,s*.075],[-.34,.66,s*.085],[-.14,.80,s*.075],[.02,.785,s*.048]],.011,{n:10,s:5})},armoryPi/4);
  k.ring(4,.455,-.415,i=>{k.mat('GRAPH').box(.150,.050,.150,.012);k.mat('HULL').at([0,.030,0],null,()=>k.box(.100,.030,.100,.010));k.mat('GUN').at([0,.046,0],null,()=>k.box(.060,.010,.060,.004));k.mat('CYAN').at([0,.052,0],null,()=>k.box(.034,.005,.012,.001));k.mat('STEEL');for(const u of[-1,1])for(const z of[-1,1])k.at([u*.061,.024,z*.061],[0,0,armoryPi/2],()=>k.bolt(.010))},0);
  k.on('E',()=>{armoryFlame(k,-.90,.125,.34);k.ring(4,.235,0,()=>armoryFlame(k,-.83,.068,.20),0)})}},

 /* 反物質炸彈：玻璃磁瓶中央懸浮紫藍核心，外彎籠肋把兩端磁極拉在一起 */
 antimatter:{light:[[0,0,0],[1.1,.52,3.4],[0,0,0],[0,0,0]],view:[-.52,.28,.55],size:1.08,glow:t=>.92+.10*Math.sin(t*2.6)+.05*Math.sin(t*17),move:{a:(g,t)=>{g.rotation.x=t*.4},Ea:(g,t)=>{g.rotation.x=-t*.9}},build(k){
  const end=()=>{ // 端蓋（朝 +X）：磁極、線圈、冷卻環、裝甲
   k.mat('STEEL').rev([[.205,0],[.205,.022],[.25,.055],[.36,.115]],{b:.005,s:32});k.mat('COPPER',44).rev([[.335,.120],[.345,.150],[.435,.185],[.450,.165]],{b:.010,s:40});
   k.mat('GUN').rev([[.445,.15],[.445,.235],[.470,.262],[.485,.330]],{b:.006,s:40});k.mat('STEEL').rev([[.475,.292],[.462,.312],[.462,.352],[.480,.368],[.535,.368]],{b:.007,s:48});k.mat('VIOLET').rev([[.446,.205],[.440,.218],[.446,.231]],{b:0,s:40,sm:-1});
   k.mat('GRAPH').rev([[.535,.352],[.565,.352]],{s:44});k.mat('HULL',5).loft(armoryNg(8,armoryPi/8),[[.560,.30],[.560,.378],[.595,.400],[.695,.400],[.795,.300],[.795,.20]],{b:.012,cb:.014})
   ;k.ring(8,.378,.645,i=>{k.mat(i%2?'GUN':'ORANGE').box(.060,.016,i%2?.10:.05,.005)},armoryPi/8+armoryPi/8);};
  end();k.mat('GUN').rev([[.795,.225],[.835,.215],[.855,.17]],{b:.008,s:36});k.mat('ORANGE').rev([[.80,.185],[.875,.176],[.935,.135],[.970,.08],[.982,0]],{b:.006,s:32,sm:.7});k.mat('STEEL').rev([[.970,.040],[1.015,.032],[1.015,0]],{b:.006,s:16});k.ring(3,.118,.930,()=>k.at([0,0,0],[0,0,.75],()=>k.rev([[-.02,.018],[.05,.014],[.055,0]],{b:.003,s:10})),.4);k.bolts(8,.255,.795,.015,.0);
  k.at([0,0,0],[0,armoryPi,0],()=>{end();k.mat('STEEL').rev([[.795,.245],[.855,.225],[.855,.15]],{b:.010,s:36});k.mat('KNURL').rev([[.855,.175],[.925,.175],[.940,.155],[.940,.10]],{b:.008,s:32});k.mat('GUN').rev([[.940,.115],[.99,.095],[.99,0]],{b:.008,s:24});k.mat('CYAN').rev([[.9905,.050],[.994,.040],[.994,0]],{b:0,s:16});k.bolts(8,.270,.795,.013,.39)});
  // 尾翼：骨架＋內嵌面板
  k.ring(4,0,0,()=>{k.mat('GRAPH').prism([[-.60,.375],[-.70,.560],[-.96,.640],[-1.04,.600],[-1.00,.36],[-.80,.27]],.034,{b:.009});k.mat('HULL').prism([[-.655,.415],[-.715,.548],[-.80,.578],[-.765,.375],[-.72,.36]],.048,{b:.008});k.mat('GUN');for(let i=0;i<4;i++)k.prism([[-.80-i*.038,.40-i*.012],[-.825-i*.038,.545+i*.010],[-.845-i*.038,.550+i*.010],[-.82-i*.038,.395-i*.012]],.046,{b:.005});k.mat('ORANGE').prism([[-.93,.632],[-.96,.655],[-1.055,.610],[-1.035,.480],[-1.012,.49],[-1.012,.585],[-.96,.612]],.042,{b:.006});k.mat('STEEL');for(const s of[-1,1])k.at([-.735,.46,s*.024],[0,-s*armoryPi/2,0],()=>k.bolt(.014))},0);
  // 外彎籠肋：鋼骨、陶瓷絕緣套、中央卡扣
  k.ring(6,0,0,()=>{const Y=x=>.335+.165*Math.cos(x/.47*armoryPi/2);const p=[];for(let i=0;i<=8;i++){const x=-.47+.94*i/8;p.push([x,Y(x),0])}k.mat('STEEL').tube(p,.017,{n:20,s:9});k.mat('CERAM');for(const s of[-1,1])for(let j=0;j<4;j++){const x=s*(.395-j*.034);k.at([x,Y(x),0],[0,0,-s*(.62-j*.05)],()=>k.rev([[-.011,.015],[-.011,.033],[.011,.033],[.011,.015]],{b:.005,s:14}))}
   k.mat('GRAPH').at([0,.503,0],null,()=>k.box(.120,.046,.062,.011));k.mat('VIOLET').at([0,.527,0],null,()=>k.box(.058,.006,.016,.002))},armoryPi/6);
  k.mat('GUN').rev([[-.014,.482],[-.014,.504],[.014,.504],[.014,.482]],{closed:1,b:.004,s:60});
  // 約束環（緩慢旋轉）
  k.on('a',()=>{for(const x of[-.205,.205]){k.mat('COPPER',101).rev(armoryTorus(x,.262,.030,12),{closed:1,b:0,s:48,sm:-1});k.mat('GUN').ring(5,.262,x,i=>{k.box(.078,.080,.066,.010);k.mat('HULL').at([0,.042,0],null,()=>k.box(.038,.010,.034,.003));k.mat('GUN')},0)}});
  k.on('Ea',()=>{for(let i=0;i<7;i++){const a=i/7*armoryTau+.3,q=.15+.045*(i%3),c=Math.cos(a),s=Math.sin(a);k.mat('VIOLET',5).tube([[-.21,.01*c,.01*s],[-.13,q*.95*c,q*.95*s],[0,q*1.25*c,q*1.25*s],[.13,q*.95*c,q*.95*s],[.21,.01*c,.01*s]],.0055,{n:22,s:5})}});
  k.on('S',()=>{k.mat('VIOLET').rev(armoryBall(.105),{s:28,b:0})});
  k.on('E',()=>{k.mat('VIOLET',1).rev(armoryBall(.300),{s:28,b:0});const g=[];for(let i=0;i<=16;i++){const x=-.455+.91*i/16;g.push([x,.300+.125*Math.pow(Math.cos(x/.455*armoryPi/2),.8)])}k.mat('VIOLET',0).rev(g,{s:44,b:0,sm:-1})})}},

 /* 微型黑洞：事件視界與細吸積環，懸在三軸環架中央 */
 blackhole:{light:[[0,0,0],[2.2,.85,.22],[0,0,0],[0,0,0]],view:[-.46,.34,.10],glow:t=>.96+.06*Math.sin(t*1.7),move:{a:(g,t)=>{g.rotation.set(t*.32-.02,0,0)},b:(g,t)=>{g.rotation.set(t*.32-.02,t*.47-.12,0,'XYZ')}},build(k){
  const hoop=(R,w,h,M,seg,g,o={})=>{const d=armoryTau/seg;for(let i=0;i<seg;i++){k.mat(M[i%M.length],o.w||0).rev([[-w,R-h],[-w,R+h*.25],[-w*.55,R+h],[w*.55,R+h],[w,R+h*.25],[w,R-h]],{closed:1,b:.009,s:Math.ceil(72/seg),a0:i*d+g+(o.a||0),a1:(i+1)*d-g+(o.a||0)})}};
  // 外環（環面朝 Z，固定）：裝甲弧段、內側導軌、兩端軸承座、上下掛點
  k.at([0,0,0],[0,armoryPi/2,0],()=>{hoop(.915,.092,.062,['HULL','GRAPH','HULL','HULL','GRAPH','HULL'],12,.020,{w:5});k.mat('GUN').rev([[-.060,.838],[-.060,.880],[.060,.880],[.060,.838]],{closed:1,b:.007,s:72});k.mat('FIRE').rev([[.009,.8365],[-.009,.8365]],{b:0,s:72});
   for(const q of[-1,1]){k.bolts(24,.893,q*.092,.0100,.065,q);k.mat('ORANGE');for(let i=0;i<4;i++)k.rev(q>0?[[.090,.905],[.090,.925],[.096,.925],[.096,.905]]:[[-.096,.905],[-.096,.925],[-.090,.925],[-.090,.905]],{closed:1,b:.002,s:8,a0:i*armoryPi/2+.62,a1:i*armoryPi/2+.95})}
   k.ring(12,.975,0,i=>{k.mat('GUN').box(.110,.026,.050,.007)},0)});
  for(const s of[-1,1]){k.at([s*.880,0,0],[0,s<0?armoryPi:0,0],()=>{k.mat('GRAPH').loft(armoryRR(1.15,1,.4),[[-.040,.08],[-.040,.125],[.10,.125],[.135,.090],[.135,0]],{b:.012});k.mat('HULL').loft(armoryRR(1.15,1,.4),[[.005,.126],[.012,.136],[.062,.136],[.069,.126]],{b:.004});k.mat('BRASS').rev([[-.115,0],[-.115,.034],[-.08,.040],[-.08,.062],[-.035,.062]],{b:.005,s:24});k.mat('STEEL').rev([[.13,.060],[.160,.060],[.160,0]],{b:.007,s:6});k.mat('FIRE').rev([[.1605,.026],[.163,0]],{b:0,s:14})});
   k.at([0,s*.965,0],null,()=>{k.mat('GRAPH').prism([[-.19,-s*.03],[-.12,s*.055],[.12,s*.055],[.19,-s*.03]],.13,{b:.012});k.mat('ORANGE').at([0,s*.056,0],null,()=>k.box(.13,.018,.080,.006));k.mat('STEEL');for(const u of[-1,1])k.at([u*.105,s*.046,0],[0,0,s*armoryPi/2],()=>k.bolt(.016))})}
  // 中環：繞 X 軸
  k.on('a',()=>{k.at([0,0,0],[0,armoryPi/2,0],()=>{hoop(.752,.056,.030,['STEEL'],1,0);hoop(.778,.040,.026,['GRAPH','ORANGE','GRAPH','HULL'],8,.10,{a:armoryPi/8});for(const q of[-1,1])k.bolts(16,.752,q*.056,.0095,armoryPi/16,q)});for(const s of[-1,1]){k.at([s*.775,0,0],[0,s<0?armoryPi:0,0],()=>k.mat('STEEL').rev([[-.05,0],[-.05,.062],[.030,.062],[.030,.030],[.060,.030]],{b:.007,s:20}));k.at([0,s*.745,0],[0,0,s*armoryPi/2],()=>k.mat('BRASS').rev([[-.100,0],[-.100,.024],[-.045,.030],[-.045,.060],[.055,.060],[.055,0]],{b:.007,s:20}))}});
  // 內環：八支聚焦針指向奇點
  k.on('b',()=>{k.at([0,0,0],[0,armoryPi/2,0],()=>{hoop(.622,.040,.024,['TUNG'],1,0);k.mat('COPPER',101).rev(armoryTorus(0,.650,.024,10),{closed:1,b:0,s:72,sm:-1});
    k.ring(8,.618,0,i=>{k.mat('GRAPH').box(.104,.066,.070,.010);k.mat('STEEL').at([0,-.030,0],[0,0,-armoryPi/2],()=>k.rev([[0,.021],[.022,.021],[.030,.012],[.066,.0050],[.066,0]],{b:.002,s:12}));k.mat('FIRE').at([0,-.096,0],[0,0,-armoryPi/2],()=>k.rev([[-.004,.0060],[.014,0]],{s:8,b:0}))},armoryPi/8)})});
  k.on('E',()=>k.mat('WHITE',2).rev(armoryBall(.640),{s:32,b:0}))}},

 /* 動能穿甲棒：長鎢棒、正在綻開的三瓣彈托、磁軌卡箍、尾翼 */
 rod:{light:[[-.16,0,0],[1.1,.34,.045],[-.62,0,0],[.8,.25,.03]],view:[-.50,.26,.74],size:1.18,glow:t=>.9+.12*Math.sin(t*4),build(k){
  // 棒身：槍尖、熱變色前段、環形凹槽傳動段
  k.mat('TUNG').rev([[.54,.068],[.62,.065],[.72,.056],[.84,.040],[.96,.020],[1.06,0]],{b:0,s:32,sm:.4});k.mat('TITAN',13).rev([[.30,.068],[.52,.068]],{s:32});k.mat('TUNG').rev([[-.90,.060],[-.90,.068],[-.52,.068]],{s:28,b:.004});
  {const p=[[-.52,.068]];for(let i=0;i<20;i++){const x=-.51+i*.0405;p.push([x,.068],[x+.006,.057],[x+.019,.057],[x+.025,.068])}p.push([.30,.068]);k.mat('TUNG').rev(p,{b:.002,s:28})}
  k.mat('BRASS').rev([[.515,.068],[.520,.076],[.545,.076],[.552,.066]],{b:.003,s:28});
  // 彈托三瓣：以後緣為鉸點向外綻開
  const A=armoryPi/3-.07;k.ring(3,0,0,()=>k.at([-.42,.085,0],[0,0,.235],()=>k.at([.42,-.085,0],null,()=>{
    k.mat('HULL',5).rev([[-.42,.078],[-.42,.120],[-.385,.165],[-.33,.165],[-.30,.142],[-.05,.128],[.12,.150],[.215,.215],[.265,.232],[.285,.218],[.250,.150],[.200,.105],[.170,.078]],{closed:1,b:.007,s:14,a0:-A,a1:A});
    k.mat('ORANGE').rev([[-.380,.164],[-.380,.171],[-.336,.171],[-.336,.164]],{b:.002,s:14,a0:-A+.02,a1:A-.02});k.mat('COPPER').rev([[.205,.212],[.212,.224],[.262,.240],[.266,.230]],{b:.002,s:14,a0:-A+.02,a1:A-.02});
    k.mat('TUNG');for(let i=0;i<9;i++){const x=-.36+i*.055;k.rev([[x+.012,.074],[x,.070],[x-.012,.074]].reverse().map(p=>[p[0],p[1]+.004]),{b:0,s:10,a0:-A+.05,a1:A-.05,sm:-1})}
    k.mat('GRAPH');for(const s of[-1,0,1])k.at([0,0,0],[s*.60,0,0],()=>k.prism([[-.300,.138],[-.265,.172],[-.03,.156],[.115,.182],[.195,.226],[.205,.205],[.12,.140],[-.05,.122]],.022,{b:.005}));
    k.mat('GUN');for(const x of[-.20,-.10])k.rev([[x-.012,.128],[x-.012,.150],[x+.012,.148],[x+.012,.126]],{b:.003,s:12,a0:-A+.06,a1:A-.06});
    k.mat('STEEL');for(const s of[-1,1])k.at([0,0,0],[s*.30,0,0],()=>k.at([.02,.130,0],[0,0,armoryPi/2],()=>k.bolt(.014)))})),armoryPi/6);
  k.mat('FIRE').rev([[-.41,.0705],[-.36,.0705]],{s:24});k.rev([[.02,.0705],[.05,.0705]],{s:24});
  // 磁軌卡箍：方框、銅導軌靴、鎖栓
  const col=(x,s)=>k.at([x,0,0],null,()=>{k.mat('GRAPH').loft(armoryRR(1,1,.38),[[-.050,.066],[-.050,.138],[.050,.138],[.050,.066]],{closed:1,b:.011,cb:.06});k.mat('STEEL').rev([[-.070,.068],[-.070,.098],[.070,.098],[.070,.068]],{closed:1,b:.007,s:28});
   for(const q of[-1,1]){k.mat('COPPER').at([0,0,q*.160],null,()=>k.box(.25,.062,.046,.011));k.mat('HULL').at([0,0,q*.190],null,()=>k.box(.165,.100,.024,.008));k.mat('FIRE').at([0,q*.1395,0],null,()=>k.box(.060,.006,.105,.002));k.mat('GUN').at([0,q*.1395,0],null,()=>k.box(.030,.018,.125,.004));k.mat('STEEL');for(const u of[-1,1])k.at([u*.058,0,q*.201],[0,-q*armoryPi/2,0],()=>k.bolt(.014))}},s);
  col(-.60,1);col(.40,.86);
  // 尾翼與曳光
  k.ring(6,0,0,i=>{k.mat('GRAPH').prism([[-.70,.06],[-.90,.220],[-1.04,.236],[-1.03,.06]],.018,{b:.006});k.mat(i%2?'HULL':'ORANGE').prism([[-.875,.196],[-.905,.226],[-1.045,.243],[-1.043,.205]],.024,{b:.006})},0);k.mat('STEEL').rev([[-1.035,.040],[-1.035,.076],[-.99,.084],[-.80,.084],[-.76,.070]],{b:.005,s:24});k.mat('FIRE').rev([[-1.018,.042],[-1.022,0]].reverse(),{s:16,b:0});
  k.on('E',()=>armoryFlame(k,-1.03,.044,.20,'FIRE'))}},

 /* 行星切割環：分段環殼、內側聚能齒、外側旋轉鋸齒與熾熱刃口 */
 cutter:{light:[[0,.93,.25],[.9,.28,.035],[0,-.80,-.4],[.9,.28,.035]],view:[-.86,.30,.10],turn:-1.0,glow:t=>.94+.08*Math.sin(t*6),move:{a:(g,t)=>{g.rotation.x=t*.35},Ea:(g,t)=>{g.rotation.x=t*.35}},build(k){
  const seg=12,d=armoryTau/seg;
  k.mat('GUN').rev([[-.070,.590],[-.070,.735],[.070,.735],[.070,.590]],{closed:1,b:.008,s:72});k.mat('COPPER',101).rev(armoryTorus(0,.655,.092,12),{closed:1,b:0,s:72,sm:-1});for(const q of[-1,1])k.mat('FIRE').rev(armoryTorus(q*.094,.655,.010,6),{closed:1,b:0,s:72,sm:-1});
  for(let i=0;i<seg;i++){const pod=i%3===0,g=pod?.026:.040,a0=i*d+g,a1=(i+1)*d-g,s=8;
   if(pod){k.mat('GRAPH').rev([[-.165,.590],[-.165,.700],[-.115,.755],[.115,.755],[.165,.700],[.165,.590],[.120,.545],[-.120,.545]],{closed:1,b:.012,s,a0,a1});
    for(const q of[-1,1])k.mat('HULL').rev(q>0?[[.164,.600],[.164,.694],[.182,.684],[.182,.610]]:[[-.182,.610],[-.182,.684],[-.164,.694],[-.164,.600]],{closed:1,b:.005,s,a0:a0+.035,a1:a1-.035});
    k.at([0,0,0],[(a0+a1)/2,0,0],()=>{k.mat('HAZ',14).at([0,.752,0],null,()=>k.box(.12,.010,.20,.003));for(const q of[-1,1])k.at([q*.182,.647,0],[0,q<0?armoryPi:0,0],()=>{k.mat('KNURL').rev([[0,.046],[.022,.046],[.028,.038],[.028,.026]],{b:.004,s:24});k.mat('CYAN').rev([[.020,.028],[.026,0]],{b:0,s:16});for(const u of[-1,1])for(const y of[-.027,.027])k.mat('STEEL').at([0,y,u*.108],null,()=>k.bolt(.0105))})})}
   else{k.mat('HULL',5).rev([[-.112,.628],[-.112,.700],[-.080,.732],[-.040,.732],[-.040,.628]],{closed:1,b:.008,s,a0,a1});k.rev([[.040,.628],[.040,.732],[.080,.732],[.112,.700],[.112,.628]],{closed:1,b:.008,s,a0,a1});if(i%3===1)for(const q of[-1,1])k.mat('ORANGE').rev(q>0?[[.110,.652],[.110,.680],[.116,.680],[.116,.652]]:[[-.116,.652],[-.116,.680],[-.110,.680],[-.110,.652]],{closed:1,b:.002,s,a0:a0+.07,a1:a1-.07});
    k.at([0,0,0],[(a0+a1)/2,0,0],()=>{for(const q of[-1,1])for(const u of[-1,1])k.mat('STEEL').at([q*.111,.666,u*.130],[0,q<0?armoryPi:0,0],()=>k.bolt(.011))})}}
  // 內側聚能齒
  k.ring(24,0,0,i=>{k.mat('STEEL').prism([[-.040,.605],[.040,.605],[.028,.555],[.010,.505],[-.010,.505],[-.028,.555]],.044,{b:.007});k.mat('FIRE').prism([[-.0090,.507],[.0090,.507],[.0,.480]],.022,{b:.002})},d/4);
  // 轉子與鋸齒
  k.on('a',()=>{k.mat('TUNG').rev([[-.036,.750],[-.036,.786],[-.022,.800],[.022,.800],[.036,.786],[.036,.750]],{closed:1,b:.004,s:84});k.ring(16,0,0,()=>{k.at([0,0,0],[0,armoryPi/2,0],()=>{k.mat('TUNG').prism([[-.165,.775],[-.06,.872],[.085,1.000],[.118,.992],[.092,.900],[.112,.775]],.052,{b:.011});k.mat('FIRE').prism([[.118,1.004],[.098,.900],[.116,.792],[.126,.792],[.109,.900],[.134,1.010]],.022,{b:.003});k.mat('GRAPH').prism([[-.095,.800],[-.03,.862],[.055,.930],[.050,.800]],.066,{b:.007});k.mat('STEEL');for(const s of[-1,1])k.at([.012,.842,s*.033],[0,-s*armoryPi/2,0],()=>k.bolt(.017))})})});
  k.on('Ea',()=>{for(const q of[-1,1])k.mat('FIRE',3).at([0,0,0],[0,q<0?armoryPi:0,0],()=>k.rev([[.002,.945],[.002,.80]],{s:96,b:0,R:.945}))})}},

 /* 冰凍射線：隔熱低溫槽、螺旋霜管、花瓣爪與冰晶發射器 */
 freeze:{light:[[.66,0,0],[.55,1.35,1.7],[.10,0,0],[.12,.30,.38]],frost:[.22,0,0,.72],view:[-.66,.32,.58],size:1.10,glow:t=>.92+.10*Math.sin(t*1.6),build(k){
  // 低溫槽：白陶瓷外殼、鋼箍、檢修蓋
  k.mat('CERAM').rev([[-.90,0],[-.90,.10],[-.885,.20],[-.845,.275],[-.78,.315],[-.70,.325],[-.36,.325],[-.29,.305],[-.235,.255],[-.205,.18],[-.20,.0]],{b:.004,s:56,sm:.7});
  for(const x of[-.72,-.36]){k.mat('GUN').rev([[x-.030,.320],[x-.030,.342],[x+.030,.342],[x+.030,.320]],{b:.007,s:56});k.ring(3,.345,x,()=>{k.mat('STEEL').box(.075,.034,.075,.008);k.at([0,.017,0],[0,0,armoryPi/2],()=>k.bolt(.016))},.6)}
  k.mat('CYAN').rev([[-.56,.3262],[-.52,.3262]],{b:0,s:56});k.mat('GRAPH').rev([[-.60,.3245],[-.60,.332],[-.565,.332],[-.565,.3245]],{b:.003,s:56});k.rev([[-.515,.3245],[-.515,.332],[-.48,.332],[-.48,.3245]],{b:.003,s:56});
  k.mat('STEEL').rev([[-.862,.236],[-.878,.252],[-.858,.282],[-.838,.274]],{b:.004,s:48});k.ring(16,.258,-.868,()=>k.at([0,0,0],[0,armoryPi,.55],()=>k.bolt(.0105)));
  k.ring(6,0,0,()=>k.mat('GUN').prism([[-.905,.10],[-.915,.115],[-.895,.215],[-.880,.232],[-.870,.21],[-.885,.10]],.028,{b:.005}),armoryPi/6);
  for(const s of[-1,1])k.at([0,0,0],[s*1.35,0,0],()=>k.at([-.54,.330,0],null,()=>{k.mat('GRAPH').box(.16,.030,.13,.010);k.mat('ORANGE').at([.0,.017,0],null,()=>k.box(.10,.006,.020,.002));k.mat('STEEL');for(const u of[-1,1])for(const z of[-1,1])k.at([u*.062,.014,z*.048],[0,0,armoryPi/2],()=>k.bolt(.010))}));
  // 尾閥與壓力表
  k.mat('STEEL').rev([[-.985,0],[-.985,.060],[-.955,.075],[-.90,.075],[-.895,.12],[-.88,.12]],{b:.007,s:28});k.bolts(8,.098,-.895,.009,0,-1);
  k.at([-.94,.13,0],null,()=>{k.mat('GUN').at([0,-.03,0],[0,0,armoryPi/2],()=>k.rev([[-.05,.018],[.06,.018]],{s:12}));k.mat('ORANGE').at([0,.040,0],[0,0,armoryPi/2],()=>{k.rev([[-.010,.062],[0,.074],[.010,.062],[0,.050]],{closed:1,b:0,s:28,sm:-1});k.ring(3,.030,0,()=>k.box(.012,.060,.012,.003))})});
  // 上方雙氣瓶與鞍座
  for(const s of[-1,1])k.at([-.55,.350,s*.105],null,()=>{k.mat('GRAPH').rev([[-.25,0],[-.25,.030],[-.225,.058],[-.19,.068],[.16,.068],[.20,.055],[.225,.030],[.225,.022],[.255,.022],[.255,0]],{b:.004,s:26,sm:.75});k.mat('CYAN').rev([[-.02,.0685],[.015,.0685]],{b:0,s:26});k.mat('STEEL').rev([[.225,.030],[.262,.030],[.262,0]],{b:.004,s:6})});
  k.mat('HULL').at([-.66,.335,0],null,()=>k.box(.060,.085,.19,.010));k.at([-.42,.335,0],null,()=>k.box(.060,.085,.19,.010));
  k.mat('BRASS');for(const s of[-1,1])k.tube([[-.29,.350,s*.105],[-.22,.350,s*.115],[-.16,.30,s*.12],[-.10,.215,s*.10],[-.04,.17,s*.07]],.013,{n:20,s:8});
  // 冷鏈：主管＋螺旋霜管＋鰭環
  k.mat('STEEL').rev([[-.21,.17],[-.17,.17],[-.17,.105],[.26,.105],[.26,.16],[.30,.16]],{b:.008,s:36});{const p=[];for(let i=0;i<=66;i++){const a=i/12*armoryTau;p.push([-.135+i/66*.36,Math.cos(a)*.172,Math.sin(a)*.172])}k.mat('COPPER',30).tube(p,.029,{n:132,s:9});k.mat('STEEL');for(const e of[p[0],p[66]])k.at(e,null,()=>k.rev(armoryBall(.036),{s:14,b:0}))}
  k.mat('GRAPH').ring(3,0,0,()=>k.prism([[-.24,.20],[-.20,.255],[.24,.255],[.32,.215],[.32,.175],[.22,.212],[-.18,.212]],.040,{b:.008}),armoryPi);
  // 發射頭：座環、花瓣爪、冰晶簇
  k.mat('HULL',5).rev([[.275,.12],[.275,.215],[.315,.262],[.385,.275],[.41,.262],[.41,.20],[.37,.13]],{b:.010,s:48});k.mat('CYAN').rev([[.4115,.232],[.4115,.215]],{b:0,s:48});k.bolts(12,.248,.41,.0085,.13);
  k.ring(6,0,0,i=>{k.mat('GRAPH').prism([[.34,.262],[.36,.312],[.46,.345],[.62,.335],[.76,.270],[.86,.170],[.835,.165],[.73,.238],[.60,.285],[.47,.290],[.40,.255]],.050,{b:.009});k.mat('STEEL').prism([[.44,.338],[.47,.358],[.61,.349],[.71,.306],[.70,.292],[.60,.325],[.48,.332]],.030,{b:.006});k.mat('CYAN').prism([[.48,.292],[.60,.287],[.73,.240],[.72,.232],[.60,.276],[.48,.281]],.014,{b:.002});k.mat('BRASS').at([.395,.300,0],[0,armoryPi/2,0],()=>k.rev([[-.034,0],[-.034,.020],[.034,.020],[.034,0]],{b:.004,s:14}))},armoryPi/6);
  const ice=(p,d,L,r,n=6)=>k.aim(p,d,()=>k.loft(armoryNg(n,.3).map((q,i)=>[q[0]*(1+.14*Math.sin(i*2.3)),q[1]*(1+.14*Math.cos(i*1.7))]),[[-.02,r*.70],[L*.66,r],[L,0]],{b:r*.05,cb:.07}));
  k.mat('ICE');ice([.36,0,0],[1,0,0],.68,.098);k.ring(6,.055,.37,i=>k.at([0,0,0],[i*.9,0,0],()=>ice([0,0,0],[1,.36+.10*(i%2),.06],.34+.09*(i%3),.050-.006*(i%2),5)),.3);k.ring(7,.125,.375,i=>ice([0,0,0],[1,.85,.12],.13+.035*(i%3),.026,5),.1);
  // 冰柱
  {const r=armoryRnd(77);for(let i=0;i<16;i++){const x=-.33+.55*r(),a=armoryPi+(r()-.5)*.9,y=x<-.21?.300:.205;k.at([0,0,0],[a,0,0],()=>k.at([x,y,0],[0,0,0],()=>k.at([0,0,0],[-a+0,0,0],()=>ice([0,0,0],[0,-1,0],.05+.10*r(),.010+.006*r(),5))))}}
  k.on('E',()=>{k.mat('CYAN',7).at([.70,0,0],null,()=>k.rev(armoryBall(.36),{s:24,b:0}));k.mat('CYAN',1).at([1.02,0,0],null,()=>k.rev(armoryBall(.045),{s:16,b:0}))})}},
 /* 旋管機砲：六管轉子、機匣、側掛彈鼓與供彈帶 */
 gatling:{light:[[1.0,0,0],[.75,.22,.03],[-.2,-.4,.4],[.10,.06,.03]],view:[-.72,.34,.52],size:1.10,glow:t=>.9+.1*Math.sin(t*5),move:{a:(g,t)=>{g.rotation.x=t*.9},Ea:(g,t)=>{g.rotation.x=t*.9}},build(k){
  // 機匣：八角主體、鋼箍、散熱窗
  k.mat('HULL',5).loft(armoryNg(8,armoryPi/8),[[-.72,.0],[-.72,.20],[-.66,.255],[-.20,.255],[-.14,.225],[-.14,0]],{b:.014});k.mat('GUN').rev([[-.15,0],[-.15,.232],[-.08,.246],[-.02,.236],[-.02,.10]],{b:.010,s:48});k.bolts(12,.205,-.02,.0095);
  for(const x of[-.60,-.27]){k.mat('GRAPH').loft(armoryNg(8,armoryPi/8),[[x-.026,.252],[x-.026,.276],[x+.026,.276],[x+.026,.252]],{b:.007});k.ring(8,.262,x,()=>k.mat('STEEL').at([0,0,0],[0,0,armoryPi/2],()=>k.bolt(.011)))}
  k.ring(4,.238,-.435,()=>{k.mat('BLACK').box(.19,.012,.085,.004);k.mat('GRAPH');for(let i=0;i<5;i++)k.at([-.076+i*.038,.007,0],[0,0,.5],()=>k.box(.007,.024,.082,.002))},armoryPi/4);
  // 後方馬達與快拆握環
  k.mat('GRAPH').rev([[-.98,0],[-.98,.095],[-.955,.125],[-.80,.125],[-.76,.17],[-.715,.17]],{b:.009,s:40});k.mat('COPPER',30).rev([[-.93,.126],[-.93,.134],[-.83,.134],[-.83,.126]],{b:.003,s:40});k.mat('ORANGE').rev([[-.795,.130],[-.79,.150],[-.77,.166],[-.765,.160]],{b:.002,s:40});k.bolts(6,.075,-.98,.011,0,-1);
  // 轉子：六根砲管、三道管箍、炙熱砲口
  k.on('a',()=>{k.mat('STEEL').rev([[-.05,.052],[.80,.052],[.84,.030],[.84,0]],{b:.006,s:20});
   k.ring(6,.128,0,()=>{k.mat('GUN').rev([[-.04,.050],[.10,.050],[.13,.040],[.86,.036],[.87,.046],[.985,.046],[.985,.026],[.93,.024]],{b:.004,s:20});k.mat('TUNG').rev([[.60,.0372],[.60,.040],[.63,.040],[.63,.0372]],{b:.001,s:20});k.mat('BLACK').rev([[.95,.026],[.94,0]],{b:0,s:16})});
   for(const[x,w,r]of[[.17,.030,.196],[.50,.020,.188],[.83,.026,.196]]){k.mat(x===.50?'STEEL':'GRAPH').rev([[x-w,.090],[x-w,r],[x+w,r],[x+w,.090]],{closed:1,b:.006,s:48});k.ring(6,r-.004,x,()=>k.mat('STEEL').at([0,0,0],[0,0,armoryPi/2],()=>k.bolt(.0105)),armoryPi/6)}});
  k.on('Ea',()=>{k.ring(6,.128,0,i=>k.mat('FIRE',i%6?0:2).rev([[.955,.0255],[.945,0]],{s:14,b:0}))});
  // 上方瞄具軌
  k.at([-.43,.285,0],null,()=>{k.mat('GRAPH').box(.36,.030,.060,.006);k.mat('GUN');for(let i=0;i<9;i++)k.at([-.16+i*.04,.020,0],null,()=>k.box(.018,.014,.058,.002));k.at([.02,.062,0],null,()=>{k.mat('HULL').box(.15,.070,.075,.012);k.mat('LENS').at([.077,0,0],null,()=>k.rev([[0,.024],[.006,0]],{s:20,b:0}))})});
  // 側掛彈鼓：軸線橫放，露出一圈彈藥
  k.at([-.42,-.36,.02],[0,armoryPi/2,0],()=>{k.mat('GRAPH').rev([[-.20,0],[-.20,.185],[-.175,.215],[-.13,.215],[-.13,.165],[.13,.165],[.13,.215],[.175,.215],[.20,.185],[.20,0]],{b:.010,s:52});k.mat('BRASS').ring(20,.188,0,()=>{k.rev([[-.125,0],[-.125,.022],[.055,.022],[.075,.016],[.095,.016]],{b:.002,s:12});k.mat('COPPER').rev([[.092,.0155],[.118,.007],[.124,0]],{b:0,s:12});k.mat('BRASS')});for(const q of[-1,1]){k.mat('ORANGE').ring(3,.115,q*.201,()=>k.box(.008,.030,.085,.003));k.mat('HULL').rev(q>0?[[.198,.070],[.222,.060],[.222,0]]:[[-.222,0],[-.222,.060],[-.198,.070]],{b:.005,s:32});k.bolts(8,.160,q*.20,.009,0,q)}});
  // 供彈帶：從彈鼓弧形升進機匣
  for(let i=0;i<9;i++){const a=i/8,x=-.24+.05*Math.sin(a*armoryPi),y=-.38+.30*a,z=.17+.10*Math.sin(a*armoryPi);k.at([x,y,z],[.5-a*1.1,0,0],()=>{k.mat('BRASS').rev([[-.085,0],[-.085,.017],[.030,.017],[.044,.012]],{b:.002,s:10});k.mat('COPPER').rev([[.043,.012],[.066,0]],{b:0,s:10});k.mat('GUN').box(.022,.040,.040,.004)})}
  k.mat('RUBBER').hose([[-.90,.10,.08],[-.86,.24,.14],[-.70,.29,.15],[-.58,.25,.13]],.020,{n:26,s:9})}},

 /* 地殼震盪樁：鎢鑽頭、四片穩定臂、外露液壓柱與錘頭；鑽頭根部透出地熱的光 */
 quake:{light:[[.45,0,0],[.75,.24,.03],[-.75,0,0],[.04,.14,.2]],view:[-.78,.34,.36],size:1.12,glow:t=>.75+.3*Math.pow(.5+.5*Math.sin(t*3),4),move:{h:(g,t)=>{const a=t%2.6;g.position.x=-.07*Math.max(0,1-Math.abs(a-1.1)/.9)*(a<2?1:0)}},build(k){
  // 鑽頭：錐體上繞兩圈切削刃
  k.mat('TUNG').rev([[.42,.165],[.50,.165],[.93,.030],[1.02,0]],{b:.004,s:40});for(const o of[0,armoryPi]){const p=[];for(let i=0;i<=40;i++){const u=i/40,a=o+u*7.5,r=lerp(.172,.026,u);p.push([.49+u*.46,Math.cos(a)*r,Math.sin(a)*r])}k.mat('STEEL').tube(p,.017,{n:90,s:6})}
  k.ring(6,.150,.455,()=>k.mat('TUNG').prism([[-.045,-.02],[-.03,.055],[.030,.060],[.075,-.02]],.050,{b:.008}));
  // 熱核頸環與主體
  k.mat('GUN').rev([[.30,.12],[.30,.215],[.335,.235],[.41,.235],[.44,.205],[.44,.10]],{b:.010,s:52});k.bolts(12,.212,.425,.010);k.mat('GRAPH').loft(armoryNg(8,armoryPi/8),[[-.30,.10],[-.30,.215],[-.25,.255],[.20,.255],[.24,.225],[.24,.10]],{b:.013});
  k.ring(4,.246,-.02,i=>{k.mat('HULL',5).prism([[-.235,-.03],[-.205,.040],[.150,.040],[.195,-.03]],.185,{b:.012});k.mat('ORANGE').at([.085,.042,0],null,()=>k.box(.040,.006,.150,.002));k.mat('HAZ',14).at([-.12,.042,0],null,()=>k.box(.10,.006,.150,.002));k.mat('STEEL');for(const z of[-1,1])for(const x of[-.165,.13])k.at([x,.040,z*.070],[0,0,armoryPi/2],()=>k.bolt(.011))},armoryPi/4);
  k.ring(4,.262,-.02,()=>{k.mat('BLACK').box(.30,.014,.042,.003);k.mat('STEEL').at([0,.014,0],null,()=>k.rev([[-.15,0],[-.15,.016],[.15,.016],[.15,0]],{b:.003,s:12}))});
  // 穩定臂：收在鑽頭旁，尖端咬進地面
  k.ring(4,.30,.15,()=>{k.mat('GUN').at([-.02,0,0],[0,armoryPi/2,0],()=>k.rev([[-.055,0],[-.055,.040],[.055,.040],[.055,0]],{b:.006,s:20}));k.mat('GRAPH').prism([[-.04,-.02],[-.03,.045],[.22,.095],[.40,.060],[.50,-.030],[.475,-.045],[.37,.010],[.21,.030]],.058,{b:.010});k.mat('ORANGE').prism([[.24,.094],[.38,.066],[.37,.055],[.24,.080]],.060,{b:.003});k.mat('STEEL').prism([[.44,.012],[.505,-.028],[.565,-.115],[.475,-.045]],.040,{b:.006})});
  // 液壓柱、軟管與會抬起的錘頭
  k.mat('STEEL').rev([[-.86,0],[-.86,.095],[-.28,.095]],{b:.004,s:36});k.ring(4,.150,-.55,()=>{k.mat('STEEL').rev([[-.27,0],[-.27,.016],[.27,.016],[.27,0]],{b:.002,s:12})},armoryPi/4);for(const x of[-.36])k.mat('GUN').rev([[x-.05,.095],[x-.05,.185],[x+.05,.195],[x+.05,.095]],{b:.009,s:44});
  k.on('h',()=>{k.mat('GUN').loft(armoryNg(8,armoryPi/8),[[-1.02,0],[-1.02,.15],[-.97,.205],[-.76,.205],[-.72,.165],[-.72,.097]],{b:.014});k.mat('HULL').loft(armoryNg(8,armoryPi/8),[[-.955,.203],[-.955,.222],[-.80,.222],[-.80,.203]],{b:.007});k.mat('ORANGE').loft(armoryNg(8,armoryPi/8),[[-.785,.200],[-.785,.215],[-.765,.215],[-.765,.200]],{b:.004});k.bolts(8,.115,-1.02,.013,0,-1);k.ring(4,.150,-.74,()=>k.mat('BRASS').rev([[-.02,.030],[.045,.030],[.045,.017]],{b:.004,s:14}),armoryPi/4)});
  for(const s of[-1,1])k.mat('RUBBER').hose([[-.33,.17*s,.10],[-.42,.27*s,.15],[-.24,.33*s,.14],[-.12,.27*s,.10]],.018,{n:26,s:9});
  k.on('E',()=>{k.mat('FIRE',2).rev([[.243,.226],[.297,.214]],{b:0,s:48});k.ring(4,.262,-.02,()=>k.mat('FIRE').at([0,.008,0],null,()=>k.box(.28,.004,.012,0)))})}},

 /* 日冕導流錨：超導線圈筒、三支彎爪，爪心抓著一小束電漿 */
 flare:{light:[[.62,0,0],[1.5,.55,.09],[.2,0,0],[.35,.10,.015]],view:[-.70,.32,.48],size:1.10,glow:t=>.92+.08*Math.sin(t*9)+.05*Math.sin(t*23),move:{Ea:(g,t)=>{g.rotation.x=-t*1.7},Eb:(g,t)=>{g.rotation.x=t*1.1}},build(k){
  // 尾段：配重、錨鏈環
  k.mat('GUN').rev([[-.80,0],[-.80,.14],[-.75,.185],[-.62,.185],[-.58,.15],[-.50,.15]],{b:.010,s:44});k.mat('ORANGE').rev([[-.72,.184],[-.72,.192],[-.66,.192],[-.66,.184]],{b:.002,s:44});k.bolts(8,.10,-.80,.012,0,-1);k.at([-.90,0,0],null,()=>{k.at([0,0,0],[0,armoryPi/2,0],()=>k.mat('STEEL').rev(armoryTorus(0,.075,.022,12),{closed:1,b:0,s:36,sm:-1}));});
  // 主筒與四圈銅線圈
  k.mat('GRAPH').rev([[-.52,.12],[-.52,.200],[-.48,.225],[-.44,.225],[-.40,.17],[.14,.17],[.18,.225],[.24,.225],[.28,.19],[.28,.10]],{b:.010,s:52});for(let i=0;i<4;i++)k.mat('COPPER',60).rev(armoryTorus(-.315+i*.123,.182,.050,12),{closed:1,b:0,s:52,sm:-1});for(let i=0;i<3;i++)k.mat('STEEL').rev([[-.262+i*.123,.17],[-.262+i*.123,.222],[-.245+i*.123,.222],[-.245+i*.123,.17]],{b:.003,s:52});
  k.ring(3,.240,-.12,()=>{k.mat('HULL',5).prism([[-.41,-.03],[-.38,.030],[-.30,.050],[.27,.050],[.35,.020],[.37,-.03]],.115,{b:.012});k.mat('ORANGE').at([.21,.051,0],null,()=>k.box(.045,.006,.085,.002));k.mat('BLACK').at([-.10,.051,0],null,()=>k.box(.24,.006,.050,.002));k.mat('CYAN').at([-.10,.0545,0],null,()=>k.box(.20,.003,.010,0));k.mat('STEEL');for(const x of[-.30,.13])for(const z of[-1,1])k.at([x,.050,z*.036],[0,0,armoryPi/2],()=>k.bolt(.0105))},armoryPi/3);
  // 爪：根部鉸鏈、兩段彎臂、內側陶瓷導電墊
  k.ring(3,.215,.24,()=>{k.mat('GUN').at([0,.02,0],[0,armoryPi/2,0],()=>k.rev([[-.065,0],[-.065,.048],[.065,.048],[.065,0]],{b:.007,s:22}));k.mat('GRAPH').prism([[-.03,-.02],[-.02,.055],[.12,.145],[.34,.165],[.54,.100],[.70,-.030],[.77,-.140],[.745,-.150],[.65,-.055],[.50,.035],[.33,.090],[.15,.075],[.04,-.01]],.068,{b:.011});k.mat('HULL').prism([[.10,.140],[.14,.168],[.34,.184],[.50,.128],[.49,.105],[.34,.150],[.15,.138]],.090,{b:.010});k.mat('ORANGE').prism([[.52,.120],[.60,.062],[.59,.050],[.51,.108]],.070,{b:.003});k.mat('CERAM').prism([[.16,.080],[.33,.094],[.50,.040],[.49,.020],[.33,.068],[.17,.055]],.044,{b:.005});k.mat('STEEL').prism([[.70,-.030],[.785,-.125],[.80,-.205],[.745,-.150]],.036,{b:.006})});
  k.mat('CERAM').rev([[.275,.15],[.31,.135],[.34,.07],[.34,0]],{b:.006,s:36});
  // 電漿束：兩層反向旋轉的細絲
  const S=(n,R,r,x0,x1,tw,f)=>{for(let j=0;j<n;j++){const p=[];for(let i=0;i<=26;i++){const u=i/26,a=j/n*armoryTau+u*tw,q=R*(.35+Math.sin(u*armoryPi)*(1+.25*Math.sin(u*9+j*2)));p.push([x0+u*(x1-x0),Math.cos(a)*q,Math.sin(a)*q])}k.mat('FIRE',f).tube(p,r,{n:70,s:6})}};
  k.on('Ea',()=>S(5,.075,.0085,.34,1.02,5.2,1));k.on('Eb',()=>S(4,.115,.0045,.36,.96,-3.6,0));k.on('E',()=>{k.mat('FIRE',7).at([.64,0,0],null,()=>k.rev(armoryBall(.24),{s:24,b:0}));k.mat('WHITE').rev([[.33,.020],[.60,.026],[.98,.006]],{b:0,s:14})})}},

 /* 自律獵機群：三架鷗翼小獵機編隊，機鼻感測器、翼下雙砲、背鰭與渦輪 */
 drones:{light:[[-.55,.1,0],[.05,.24,.34],[.3,-.6,.3],[.18,.12,.07]],view:[-.66,.44,.30],size:1.16,glow:t=>.93+.09*Math.sin(t*7),build(k){
  const craft=lead=>{const RR=armoryRR;
   k.mat('HULL',5).loft(RR(1.5,.95,.34),[[-.50,.0],[-.50,.105],[-.44,.135],[.12,.150],[.40,.085],[.62,.022],[.64,0]],{b:.010,sm:.7});k.mat('GRAPH').at([.12,.085,0],null,()=>k.prism([[-.42,-.02],[-.36,.030],[-.06,.045],[.22,-.012],[.30,-.05]],.115,{b:.012}));k.mat('BLACK').at([.10,.126,0],[0,0,-.18],()=>k.box(.20,.010,.070,.004));
   k.mat('ORANGE');for(const s of[-1,1])k.at([.26,.035,s*.150],[0,s*.42,0],()=>k.box(.13,.030,.012,.003));
   // 機鼻感測器
   k.mat('GUN').at([.50,-.035,0],null,()=>k.rev(armoryBall(.052),{s:20,b:0}));k.mat('LENS').at([.545,-.040,0],null,()=>k.rev([[0,.024],[.012,.016],[.016,0]],{s:18,b:0}));
   for(const s of[-1,1]){ // 鷗翼：內段上揚、外段下彎
    const wing=(y0,z0,y1,z1,c0,c1,sw,m)=>{const d=Math.hypot(y1-y0,z1-z0),a=Math.atan2(z1-z0,y1-y0);k.at([-.08,y0,z0],[a,0,0],()=>{k.mat(m).prism([[-c0*.55,0],[-c1*.55-sw,d],[c1*.45-sw,d],[c0*.45,0]],.034,{b:.012})})};
    wing(.035,s*.13,.165,s*.40,.44,.30,.05,'HULL');wing(.165,s*.395,.045,s*.76,.30,.13,.16,'GRAPH');
    k.at([-.13,.160,s*.398],null,()=>{k.mat('GUN').rev([[-.17,0],[-.17,.026],[-.13,.036],[.12,.036],[.16,.024],[.16,0]],{b:.005,s:18})});
    k.at([-.02,.085,s*.398],null,()=>{k.mat('GUN').box(.24,.060,.052,.010);k.mat('STEEL').rev([[.10,.020],[.40,.017],[.41,.024],[.47,.024],[.47,.012]],{b:.003,s:16});k.mat('BLACK').rev([[.468,.013],[.46,0]],{b:0,s:12})});
    k.at([-.255,.054,s*.725],[s*-.32,0,0],()=>k.mat('ORANGE').box(.11,.014,.040,.004));
    // 尾翼與渦輪
    k.at([-.42,.09,s*.085],[s*.52,0,0],()=>{k.mat('HULL').prism([[-.13,0],[-.20,.20],[-.09,.20],[.11,0]],.020,{b:.006});k.mat('ORANGE').at([-.142,.172,0],null,()=>k.box(.10,.022,.022,.003))});
    k.at([-.52,.005,s*.075],null,()=>{k.mat('GUN').rev([[-.09,.040],[-.09,.056],[-.02,.066],[.06,.066]],{b:.005,s:24});k.mat('BLACK').rev([[-.07,.046],[-.05,0]],{b:0,s:18})})}
   k.mat('STEEL');for(const s of[-1,1])for(const x of[-.34,-.16,.04])k.at([x,.128,s*.075],[0,0,armoryPi/2],()=>k.bolt(.011))};
  const T=[[[.20,.10,0],null,.86],[[-.46,-.30,.60],[.12,.06,0],.50],[[-.52,.34,-.58],[-.10,-.05,0],.46]];
  for(const[p,r,s]of T)k.at(p,r,()=>craft(),s);
  k.on('E',()=>{for(const[p,r,s]of T)k.at(p,r,()=>{for(const q of[-1,1])k.at([0,.005,q*.075],null,()=>{k.mat('CYAN',2).rev([[-.602,.040],[-.598,0]],{b:0,s:16});armoryFlame(k,-.60,.042,.34)})},s)})}}
};
// 常用輪廓：球、圓環截面、尾焰
function armoryBall(r,n=14){return Array.from({length:n+1},(_,i)=>{const a=armoryPi*(1-i/n);return[Math.cos(a)*r,i===0||i===n?0:Math.sin(a)*r]})}
function armoryTorus(x,R,r,n){return Array.from({length:n},(_,i)=>{const a=-i/n*armoryTau;return[x+Math.cos(a)*r,R+Math.sin(a)*r]})}
function armoryFlame(k,x,r,l,m='CYAN'){const w=k.w;k.mat(m,4);const o=k.o,s=o.n*3;k.rev([[x-l,.001],[x-l*.7,r*.45],[x-l*.35,r*.85],[x,r]],{s:18,b:0,sm:-1});for(let i=s;i<o.n*3;i+=3)o.L[i+2]=1-o.L[i]/l;k.w=w}

/* ── 對外介面 ── */
const armory={
 cache:{},thumbs:{},u:{uT:{value:0},uPal:{value:armoryPal.map(p=>new THREE.Vector4(p[0],p[1],p[2],p[3]))},uPar:{value:armoryPal.map(p=>new THREE.Vector4(p[4],p[5],p[6],0))}},
 // 建立（只做一次）：外層群組給遊戲擺放，內層 root 負責置中、縮放與略朝前的姿態
 get(id){if(this.cache[id])return this.cache[id];const S=armorySpec[id],k=new armoryKit();S.build(k);const L=k.layers,V3=THREE.Vector3,V4=THREE.Vector4,g=armoryGrid(L.S),l=S.light,root=new THREE.Group(),out=new THREE.Group();
  const u={...this.u,uV2R:{value:new THREE.Matrix4()},uGl:{value:1},uGrid:{value:g.t},uG0:{value:g.g0},uG1:{value:g.g1},uH:{value:g.h},uFr:{value:new V4(...(S.frost||[0,0,0,0]))},uLp:{value:[new V3(...l[0]),new V3(...l[2])]},uLc:{value:[new V3(...l[1]),new V3(...l[3])]}};
  const d={defines:{AN:armoryPal.length},uniforms:u,vertexShader:armoryVert},solid=new THREE.ShaderMaterial({...d,fragmentShader:armoryFrag}),glow=new THREE.ShaderMaterial({...d,fragmentShader:armoryGlow,transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor});
  const parts={};let R=0,lo=[9,9,9],hi=[-9,-9,-9],tri=0;
  for(const n in L){const o=L[n];if(!o.m)continue;const b=new THREE.BufferGeometry(),A=THREE.BufferAttribute,E=n[0]==='E',P=o.P,I=o.I.subarray(0,o.m);b.setAttribute('position',new A(P.slice(0,o.n*3),3));b.setAttribute('normal',new A(o.N.slice(0,o.n*3),3));b.setAttribute('aL',new A(o.L.slice(0,o.n*3),3));b.setAttribute('aT',new A(o.T.slice(0,o.n*4),4,true));b.setAttribute('aK',new A(o.K.slice(0,o.n*4),4));
   b.setIndex(new A(o.n>65535?I.slice():new Uint16Array(I),1));tri+=o.m/3;const m=new THREE.Mesh(b,E?glow:solid);m.name=n;m.frustumCulled=false;m.renderOrder=E?1:0;parts[n]=m;root.add(m);
   m.onBeforeRender=(r,s,c)=>u.uV2R.value.multiplyMatrices(c.matrixWorldInverse,root.matrixWorld).invert();
   if(!E)armoryBox(o,lo,hi)}
  const c=lo.map((v,i)=>(v+hi[i])/2);for(const n in L)if(n[0]!=='E'){const o=L[n],P=o.P;for(let i=0;i<o.n*3;i+=3)R=Math.max(R,(P[i]-c[0])**2+(P[i+1]-c[1])**2+(P[i+2]-c[2])**2)}R=Math.sqrt(R);
  const s=(S.size||1)/R,e=new THREE.Euler(0,S.turn??-.32,.07),q=new THREE.Quaternion().setFromEuler(e);root.scale.setScalar(s);root.quaternion.copy(q);root.position.set(-c[0]*s,-c[1]*s,-c[2]*s).applyQuaternion(q);out.add(root);out.name='armory-'+id;
  out.userData={id,root,parts,u,tri,calls:Object.keys(parts).length,c,s};this.cache[id]=out;if(Object.keys(this.cache).length===Object.keys(armorySpec).length){armoryTmp=null;for(const n in armoryPool)delete armoryPool[n]}this.pose(out,this.u.uT.value);return out},
 pose(g,t){const d=g.userData,S=armorySpec[d.id];d.u.uGl.value=S.glow(t);for(const n in S.move)if(d.parts[n])S.move[n](d.parts[n],t)},
 tick(t){this.u.uT.value=t;for(const id in this.cache)this.pose(this.cache[id],t)},
 // 縮圖：獨立場景、4 倍超取樣＋MSAA，自動取景填滿畫面，再於著色器內縮小、泛光、色調映射
 thumb(id,px,r){const key=id+':'+px;if(this.thumbs[key])return this.thumbs[key];const g=this.get(id),d=g.userData,root=d.root,S=armorySpec[id],T=this.u.uT.value,ss=px>160?3:px>64?4:6,W=px*ss;
  const st=this.stage??=(()=>{const scene=new THREE.Scene(),hold=new THREE.Group(),cam=new THREE.PerspectiveCamera(24,1,.1,20),qs=new THREE.Scene(),qg=new THREE.BufferGeometry();scene.add(hold);cam.position.z=5.2;
   qg.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));const mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null},uN:{value:1},uP:{value:1}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`precision highp float;uniform sampler2D t;uniform float uP;uniform int uN;
     vec3 ac(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
     void main(){ivec2 o=ivec2(gl_FragCoord.xy)*uN;vec2 uv=gl_FragCoord.xy/uP;vec3 b=vec3(0.);float L=log2(float(uN));
      for(int i=0;i<16;i++){float a=float(i)*2.4,q=sqrt((float(i)+.5)/16.);vec2 e=vec2(cos(a),sin(a))*q;vec3 s=max(textureLod(t,uv+e*.040,L+1.).rgb-.80,0.);vec3 w=max(textureLod(t,uv+e*.15,log2(uP*float(uN))-5.).rgb-.75,0.);b+=min(s,vec3(5.))*.050+min(w,vec3(4.))*.075;}
      vec4 c=vec4(0.);for(int y=0;y<uN;y++)for(int x=0;x<uN;x++){vec4 s=texelFetch(t,o+ivec2(x,y),0);c+=vec4(min(s.rgb,vec3(5.)),clamp(s.a,0.,1.));}
      c/=float(uN*uN);c.rgb=ac((c.rgb+b*mix(1.,.22,c.a))*1.18);c.a=clamp(max(c.a,max(c.r,max(c.g,c.b))),0.,1.);c.rgb=pow(max(c.rgb/max(c.a,1e-3),vec3(0.)),vec3(1./2.2));gl_FragColor=vec4(clamp(c.rgb,0.,1.),c.a);}`});
   const m=new THREE.Mesh(qg,mat);m.frustumCulled=false;qs.add(m);return{scene,hold,cam,qs,qc:new THREE.Camera(),mat}})();
  // 保存渲染器狀態
  const rt=r.getRenderTarget(),fc=r.getActiveCubeFace(),ml=r.getActiveMipmapLevel(),ca=r.getClearAlpha(),cc=r.getClearColor(new THREE.Color()),ac=r.autoClear;
  const A=new THREE.WebGLRenderTarget(W,W,{type:THREE.HalfFloatType,samples:4,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter}),B=new THREE.WebGLRenderTarget(px,px,{depthBuffer:false});
  this.tick(1.6);const keep={p:root.position.clone(),q:root.quaternion.clone()};st.hold.add(root);root.quaternion.setFromEuler(new THREE.Euler(S.view[1],S.view[0],S.view[2],'XYZ'));root.position.set(-d.c[0]*d.s,-d.c[1]*d.s,-d.c[2]*d.s).applyQuaternion(root.quaternion);st.scene.updateMatrixWorld(true);
  const cam=st.cam;cam.updateMatrixWorld(true);cam.updateProjectionMatrix();{// 以投影後的外框重新取景
   const v=new THREE.Vector3();let x0=9,x1=-9,y0=9,y1=-9;for(const n in d.parts)if(n[0]!=='E'){const m=d.parts[n],a=m.geometry.attributes.position;for(let i=0;i<a.count;i+=3){v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).project(cam);x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);y0=Math.min(y0,v.y);y1=Math.max(y1,v.y)}}
   const k=1.90/Math.max(x1-x0,y1-y0),e=cam.projectionMatrix.elements;const M=new THREE.Matrix4().set(k,0,0,-(x0+x1)/2*k,0,k,0,-(y0+y1)/2*k,0,0,1,0,0,0,0,1);cam.projectionMatrix.premultiply(M);cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()}
  r.autoClear=true;r.setClearColor(0,0);r.setRenderTarget(A);r.clear();r.render(st.scene,cam);
  const U=st.mat.uniforms;U.t.value=A.texture;U.uN.value=ss;U.uP.value=px;r.setRenderTarget(B);r.render(st.qs,st.qc);const buf=new Uint8Array(px*px*4);r.readRenderTargetPixels(B,0,0,px,px,buf);
  // 還原
  g.add(root);root.position.copy(keep.p);root.quaternion.copy(keep.q);g.updateMatrixWorld(true);U.t.value=null;A.dispose();B.dispose();this.tick(T);r.setRenderTarget(rt,fc,ml);r.setClearColor(cc,ca);r.autoClear=ac;
  const cv=document.createElement('canvas');cv.width=cv.height=px;const x=cv.getContext('2d'),im=x.createImageData(px,px);for(let y=0;y<px;y++)im.data.set(buf.subarray((px-1-y)*px*4,(px-y)*px*4),y*px*4);x.putImageData(im,0,0);return this.thumbs[key]=cv}
};
