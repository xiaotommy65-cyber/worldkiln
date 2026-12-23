/* ═════════════════════ 宇宙 ═════════════════════
   座標：銀河座標（光年，雙精度）＋恆星系座標（u＝6371 km，雙精度）。
   渲染：有焦點星球時，原點＝星球中心、單位＝星球半徑；否則原點＝鏡頭。GPU 永遠只拿到小數字。 */
const AU=23481,LY=1.48496e9,LIGHT=47.06,FOV=38;
const mix32=(a,b,c,d,e)=>{let h=(0x9e3779b9^Math.imul(a,0x27d4eb2d))|0;for(const v of[b,c,d,e]){h=Math.imul(h^(v|0),0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h=(h^h>>>16)+0x6d2b79f5|0}return h>>>0};
const prng=s=>()=>{s=(s+0x6d2b79f5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
// 銀河密度：指數盤 × 對數螺旋臂 ＋ 核球（與天空著色器同一公式）
const galaxy=(x,y,z)=>{const r=Math.hypot(x,z)/1e3,h=Math.abs(y)/1e3;if(r>60)return 0;const a=Math.atan2(z,x)-Math.log(Math.max(r,.6)/4)/.2236;
 return 11*(Math.exp(-r/9.5-h/(.3+.008*r))*sstep(58,42,r)*(.22+.95*Math.pow(.5+.5*Math.cos(2*a),3)+.45*Math.pow(.5+.5*Math.cos(4*a+1.3),4))+.9*Math.exp(-(r*r+h*h*2.4)/6.5))};
const GN=new V3(.35,.86,-.36).normalize(),GA=new V3().crossVectors(GN,new V3(0,0,1)).normalize(),GB=new V3().crossVectors(GA,GN);
const G2W=new THREE.Matrix3().set(GA.x,GN.x,GB.x,GA.y,GN.y,GB.y,GA.z,GN.z,GB.z),W2G=G2W.clone().transpose();

/* 恆星：八層尺度網格，每格由座標雜湊決定，不儲存任何星表 */
const LV=Array.from({length:8},(_,l)=>({S:14*3**l,flat:l>3,m:l>3?24:10}));
const CLS=['紅矮星','橙矮星','黃矮星','白色主序星','藍白亮星','橙巨星','藍巨星','超巨星'];
const N1='青赤玄素霽紺緋墨黛縹茜蒼琥銀曜霜煙金',N2='釉窯瓷陶胎甕盞壺盤坯砂紋燼磬簋罍';
function cellStars(l,ix,iy,iz,out){const{S,flat,m}=LV[l],r=prng(mix32(l+1,ix,iy,iz,77));
 for(let k=0;k<m;k++){const x=(ix+r())*S,v=r(),z=(iz+r())*S,u=r(),w=r();let y;if(flat){const q=v*2-1;y=-Math.sign(q)*Math.log(1-Math.abs(q)*.98)*260}else y=(iy+v)*S;
  if(u<galaxy(x,flat?0:y,z)*.6)out.push({id:`${l}:${ix}:${iy}:${iz}:${k}`,l,x,y,z,w,seed:mix32(l,ix,iy,iz,k+991)})}return out}
const tint=T=>{const k=[[2600,1,.42,.2],[4000,1,.62,.36],[5800,1,.9,.74],[7600,.92,.95,1],[12000,.68,.8,1],[26000,.52,.68,1]];let i=0;while(i<4&&T>k[i+1][0])i++;const f=clamp((T-k[i][0])/(k[i+1][0]-k[i][0]),0,1);return[1,2,3].map(c=>lerp(k[i][c],k[i+1][c],f))};
function info(s){if(s.i)return s.i;const r=prng(s.seed),l=s.l,t=r(),T=s.home?5750:[2700+t*900,3800+t*1100,5100+t*1000,7200+t*2400,10000+t*9000,3500+t*1000,16000+t*12000,t<.5?3400:21000][l];
 s.i={T,col:tint(T),R:109*[.35,.62,1,1.6,3,9,16,38][l]*(.8+r()*.5),cls:CLS[l]};const q=prng(s.seed^0x3c6ef372)();if(!s.home&&l<6&&q<.07)Object.assign(s.i,q<.035?{kind:'pulsar',cls:'脈衝星',T:28000,col:[.62,.8,1],R:8,a0:560}:{kind:'hole',cls:'黑洞',T:9000,col:[1,.72,.45],R:50,a0:820});
 s.i.name=s.home?'爐心':l>3?N1[r()*18|0]+N1[r()*18|0]+'宿':N1[r()*18|0]+'-'+(100+(r()*8900|0));return s.i}
const HOME={id:'home',home:true,l:2,x:27000*Math.cos(2.257),y:40,z:27000*Math.sin(2.257),w:.6,seed:20261222};

/* 行星系：種子 → 軌道根數、型態、人口。每顆星球的損傷狀態掛在 st 上 */
const KIND=['類地行星','熔岩星','冰封行星','荒岩星','氣態巨行星'];
function mkPlanet(star,type,name,a,r,o={}){const j=()=>.82+r()*.36,atm=[[.22,.58,1],[1,.36,.15],[.42,.8,1],[.16,.13,.11],[.75,.6,.42]][type];
 const p={star,type,name,a,R:type===4?6+r()*5:type===3?.4+r()*.5:.7+r()*.8,seed:[r()*40,r()*40,r()*40],atm:atm.map(c=>c*j()),city:[[1,.7,.34],[.5,.92,1],[.72,1,.9],[1,.85,.6],[1,.8,.5]][type],tint:type===0?[j(),1,j()]:[j()*1.05,j(),j()],
  cloud:[1,.5,.55,0,.35][type],lava:type===1?1:0,ring:type===4?r()<.5:type===2&&r()<.4,pop:[1.2e9+r()*1.1e10,2e7+r()*9e7,1e8+r()*1.2e9,1e5+r()*4e6,3e5+r()*3e7][type],e:r()*r()*.22,inc:(r()-.5)*.09,w:r()*TAU,M0:r()*TAU,tilt:.05+r()*.4,spin:.012+r()*.02,rot:r()*6,tough:type===4?2:1,v:r()*2-1,
  pos:new V3(),prev:new V3(),st:{integrity:100,alive:-1,dead:false,snap:null},...o};
 p.kind=p.kind||(type===2&&p.ring?'冰環星':KIND[type]);p.T=43200*Math.pow(a/AU,1.5);p.st.alive=p.pop;return p}
const systems=new Map();
function systemOf(s){let y=systems.get(s.id);if(y)return y;const r=prng(s.seed^0x5bd1e995),S=info(s);y=[];
 if(s.home)y.push(mkPlanet(s,1,'赤窯',.42*AU,r,{R:.92,v:0,seed:[11.3,2.4,8.8],pop:4.73e7,atm:[1,.36,.15],tint:[1,1,1],spin:.028,ring:false}),
  mkPlanet(s,0,'青釉',AU,r,{R:1,v:0,seed:[3.1,7.7,1.9],pop:8.264e9,atm:[.22,.58,1],tint:[1,1,1],tilt:.16,rot:0,spin:.02,w:0,M0:2.2,e:.017}),mkPlanet(s,3,'灰胎',1.55*AU,r),mkPlanet(s,4,'大甕',4.8*AU,r,{ring:false,R:10.4}),
  mkPlanet(s,2,'霜環',9.2*AU,r,{R:1.3,v:0,seed:[5.6,14.2,6.1],pop:9.12e8,atm:[.42,.8,1],tint:[1,1,1],ring:true,kind:'冰環星',tilt:.16,spin:.016}));
 else{const n=3+(r()*6|0);let a=S.a0||Math.max(.34*AU*Math.sqrt(S.R/109),S.R*11);for(let k=0;k<n;k++){if(k)a*=1.42+r()*.7;const t=k/(n-1),q=r();y.push(mkPlanet(s,t<.28?q<.6?1:3:t<.62?q<.68?0:q<.85?3:1:q<.52?4:2,N1[r()*18|0]+N2[r()*16|0],a,r))}}
 y.forEach((p,i)=>store.apply(p,s.id+'/'+i));systems.set(s.id,y);return y}
// 克卜勒方程 M=E−e·sinE：Danby 初值 ＋ 牛頓法
function kepler(p,t){const m=(p.M0+TAU*t/p.T)%TAU;let E=m+.85*p.e*Math.sign(Math.sin(m));for(let i=0;i<6;i++){const d=(E-p.e*Math.sin(E)-m)/(1-p.e*Math.cos(E));E-=d;if(Math.abs(d)<1e-10)break}
 const x=p.a*(Math.cos(E)-p.e),z=p.a*Math.sqrt(1-p.e*p.e)*Math.sin(E),c=Math.cos(p.w),s=Math.sin(p.w),X=x*c-z*s,Z=x*s+z*c;p.pos.set(X,Z*Math.sin(p.inc),Z*Math.cos(p.inc));return p.pos}

/* 恆星場：每層一段實例緩衝；速度越快，小尺度層淡出（速度 LOD）；光行差與都卜勒在頂點著色器計算 */
const AB=`uniform vec3 uV;uniform float uB;vec3 ab(vec3 n){float c=dot(n,uV),k=1.+uB*c;return normalize(uV*((c+uB)/k)+(n-uV*c)*(sqrt(1.-uB*uB)/k));}`;
const STREAK=`vec4 P0=projectionMatrix*vec4(mat3(viewMatrix)*d0,1.),P1=projectionMatrix*vec4(mat3(viewMatrix)*d1,1.);if(P0.w<.05||P1.w<.05){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 a=P0.xy/P0.w*uRes,b=P1.xy/P1.w*uRes,dl=a-b;float L=length(dl);vec2 e=L>.5?dl/L:vec2(1.,0.);q=position.xy;vec2 s=mix(b,a,q.x*.5+.5)+e*q.x*sz+vec2(-e.y,e.x)*q.y*sz;gl_Position=vec4(s/uRes,.99999,1.);`;
const quadGeo=n=>{const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);g.instanceCount=n;return g};
const viewU={uV:{value:new V3(0,0,-1)},uB:{value:0},uRes:{value:new THREE.Vector2(1,1)},uPx:{value:1}};
const stars=new class{
 constructor(){let n=1;this.L=LV.map((v,l)=>{const cap=(v.flat?49:343)*v.m,o={l,S:v.S,flat:v.flat,at:n,cap,key:'',c:[0,0,0],list:[],al:0};n+=cap;return o});this.A=new Float32Array(n*4);this.C=new Float32Array(n*4);this.n=n;
  const g=quadGeo(n);this.aA=new THREE.InstancedBufferAttribute(this.A,4).setUsage(THREE.DynamicDrawUsage);this.aC=new THREE.InstancedBufferAttribute(this.C,4).setUsage(THREE.DynamicDrawUsage);g.setAttribute('aA',this.aA);g.setAttribute('aC',this.aC);
  this.u={...viewU,uAn:{value:Array.from({length:8},()=>new THREE.Vector4())},uG:{value:G2W},uMv:{value:new V3()}};
  this.mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:this.u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`/*@glsl stars.vert*/`,
   fragmentShader:`varying vec2 q;varying vec3 vC;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vC*(exp(-r*4.)-.018),1.);}`}));this.mesh.frustumCulled=false;this.mesh.renderOrder=-2;scene.add(this.mesh)}
 put(i,s,c,l){const k=tint(s.home?5750:info(s).T),q=i*4;this.A[q]=s.x-c[0];this.A[q+1]=s.y-c[1];this.A[q+2]=s.z-c[2];this.A[q+3]=s===univ.star||s.id===univ.star?.id?0:LV[s.l].S**2*(1.2+11*s.w**6);this.C.set([k[0],k[1],k[2],l],q)}
 fill(o,g){const{S,flat,l}=o,I=[g.x,g.y,g.z].map(v=>Math.floor(v/S));if(flat)I[1]=0;o.key=I.join();o.c=[(I[0]+.5)*S,flat?0:(I[1]+.5)*S,(I[2]+.5)*S];const out=o.list=[];for(let x=-3;x<4;x++)for(let y=flat?0:-3;y<(flat?1:4);y++)for(let z=-3;z<4;z++)cellStars(l,I[0]+x,flat?0:I[1]+y,I[2]+z,out);
  for(let i=0;i<o.cap;i++)if(i<out.length)this.put(o.at+i,out[i],o.c,l);else this.A[(o.at+i)*4+3]=0;for(const a of[this.aA,this.aC]){a.addUpdateRange(o.at*4,o.cap*4);a.needsUpdate=true}}
 cells=cellStars;
 dirty(){for(const o of this.L)o.key=''}
 update(g,v){ // g：鏡頭銀河座標；v：速度（光年／秒，銀河座標系）
  const sp=v.length()/40;for(const a of[this.aA,this.aC])a.clearUpdateRanges();let budget=2;
  for(const o of this.L){o.al=1-sstep(.12,.55,sp/o.S);const k=[g.x,g.y,g.z].map(x=>Math.floor(x/o.S));if(o.flat)k[1]=0;if(o.al>0&&k.join()!==o.key&&(budget-->0||o.key===''))this.fill(o,g);this.u.uAn.value[o.l].set(o.c[0]-g.x,o.c[1]-g.y,o.c[2]-g.z,o.al)}
  const h=this.L[2];this.put(0,HOME,h.c,2);this.aA.addUpdateRange(0,4);this.aC.addUpdateRange(0,4);this.aA.needsUpdate=this.aC.needsUpdate=true;this.u.uMv.value.copy(v).multiplyScalar((1+rig.wf*1.3)/40)}
 wonders(g){const b={};for(const o of this.L)if(o.l<6)for(const s of o.list){const k=info(s).kind;if(!k)continue;const d=Math.hypot(s.x-g.x,s.y-g.y,s.z-g.z);if(s.id!==univ.star.id&&(!b[k]||d<b[k].d))b[k]={s,d}}return Object.values(b)} // 最近的黑洞與脈衝星
 near(g,n){const a=[];const t=s=>{const d=Math.hypot(s.x-g.x,s.y-g.y,s.z-g.z);if(s.id!==univ.star.id)a.push({s,d})};t(HOME);for(const o of this.L)if(o.l<6&&o.al>.5)for(const s of o.list)t(s);a.sort((x,y)=>x.d-y.d);return a.slice(0,n)}
};
/* 無尺度太空塵：兩層單位方盒依速度的對數接力淡入淡出，任何速度都有掠過感 */
const dust=new class{constructor(n=360){const g=quadGeo(n*2),a=new Float32Array(n*8);for(let i=0;i<n*2;i++)a.set([Math.random(),Math.random(),Math.random(),i<n?0:1],i*4);g.setAttribute('aA',new THREE.InstancedBufferAttribute(a,4));this.o=[new V3(),new V3()];
  this.u={...viewU,uO:{value:[new V3(),new V3()]},uS:{value:[new V3(),new V3()]},uAl:{value:[0,0]}};this.mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:this.u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`attribute vec4 aA;varying vec2 q;varying vec3 vC;uniform vec3 uO[2],uS[2];uniform float uAl[2],uPx;uniform vec2 uRes;${AB}
void main(){int l=int(aA.w+.5);vec3 r=fract(aA.xyz-uO[l])-.5;float D=length(r),k=uAl[l]*smoothstep(.5,.34,D)*smoothstep(.015,.06,D);if(k<.01){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 d0=ab(r/D),d1=ab(normalize(r+uS[l]));float sz=(.55+.05/D)*uPx;${STREAK}vC=vec3(.5,.66,.78)*k*(.55+uB*1.6)*sz/(sz+L*.06);}`,
  fragmentShader:`varying vec2 q;varying vec3 vC;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vC*(1.-r),1.);}`}));this.mesh.frustumCulled=false;this.mesh.renderOrder=-1;scene.add(this.mesh)}
 update(v,dt){const sp=v.length(),s=Math.log(Math.max(sp,1e-3))/Math.log(8)+.35,i=Math.floor(s),f=s-i;for(let k=0;k<2;k++){const box=8**(i+k),slot=((i+k)%2+2)%2,o=this.o[slot];if(o.box!==box){o.box=box;o.set(Math.random(),Math.random(),Math.random())}o.addScaledVector(v,dt/box);o.set(o.x-Math.floor(o.x),o.y-Math.floor(o.y),o.z-Math.floor(o.z));
   this.u.uO.value[slot].copy(o);this.u.uS.value[slot].copy(v).multiplyScalar(1/40/box);this.u.uAl.value[slot]=(k?f:1-f)*sstep(.02,.4,sp)}}};

/* 天空：從飛船所在位置對銀河密度做體積光線步進，分條帶逐幀更新並交叉淡入 */
const SKYW=GFX.sky,skies=[0,1].map(()=>new THREE.WebGLRenderTarget(SKYW,SKYW/2,{type:THREE.HalfFloatType,depthBuffer:false,wrapS:THREE.RepeatWrapping}));
const skyBake=pass(`/*@glsl sky-bake.frag*/`,{uPos:{value:new V3()},uW:{value:W2G}});
const skyU={...viewU,t0:{value:skies[0].texture},t1:{value:skies[1].texture},uMix:{value:0}};
const sky=new THREE.Mesh(new THREE.SphereGeometry(1,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,uniforms:skyU,vertexShader:`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
 fragmentShader:`/*@glsl sky.frag*/`}));sky.frustumCulled=false;sky.renderOrder=-3;scene.add(sky);
const skyJob={cur:0,at:new V3(1e9,0,0),row:-1,to:new V3(),N:8,
 strip(){const rt=skies[1-this.cur],h=rt.height/this.N;rt.scissorTest=true;rt.scissor.set(0,this.row*h,rt.width,h);skyBake.uniforms.uPos.value.copy(this.to).multiplyScalar(1e-3);blit(skyBake,rt);renderer.setRenderTarget(null);if(++this.row>=this.N){this.row=-1;this.at.copy(this.to);this.cur=1-this.cur;this.fade=0}},
 update(g,rd,all){if(this.fade<1){this.fade=Math.min(1,this.fade+rd*5);skyU.uMix.value=this.cur?this.fade:1-this.fade;if(!all)return}
  if(this.row<0&&g.distanceTo(this.at)>150+Math.abs(g.y)*.03){this.to.copy(g);this.row=0}if(this.row>=0)do this.strip();while(all&&this.row>=0);if(all){this.fade=1;skyU.uMix.value=this.cur}},fade:1};

/* 天體：恆星本體、眩光、遠方行星 */
const sunU={uC:{value:new V3(1,1,1)},uTime:{value:0},uSz:{value:.2},uI:{value:1},uCo:{value:.1},uNr:{value:0}};
const sunBall=new THREE.Mesh(new THREE.SphereGeometry(1,64,40),new THREE.ShaderMaterial({uniforms:sunU,vertexShader:`varying vec3 vO,vN,vV;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*position);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`/*@glsl sun.frag*/`}));
const sunGlow=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({uniforms:sunU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`uniform float uSz;varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=q*uSz;gl_Position=projectionMatrix*m;}`,
 fragmentShader:`/*@glsl sun-glow.frag*/`}));
/* 特殊恆星：一片面向鏡頭的四邊形，逐像素追蹤光線。單位＝恆星半徑（黑洞為事件視界） */
const exoU={...skyU,uO:{value:new V3()},uSz:{value:1},uTime:sunU.uTime,uAx:{value:new V3(.34,.9,.27).normalize()}};
const EXV=`uniform float uSz;varying vec3 vR;void main(){vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=position.xy*uSz;vR=transpose(mat3(viewMatrix))*m.xyz;gl_Position=projectionMatrix*m;}`;
const exoMat=f=>new THREE.ShaderMaterial({uniforms:exoU,transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,vertexShader:EXV,fragmentShader:`precision highp float;varying vec3 vR;uniform vec3 uO,uAx;uniform float uTime,uMix;uniform sampler2D t0,t1;${NOISE}${f}`});
const EXO={
 // 黑洞：數值積分史瓦西時空的光子路徑（a=−1.5h²r/r⁵），吸積盤穿越平面時取樣，背景星空跟著彎曲
 hole:{r:15,m:exoMat(`/*@glsl blackhole.frag*/`)},
 // 脈衝星：兩道傾斜於自轉軸的輻射束，視線與光束中心線的最近距離決定亮度
 pulsar:{r:64,m:exoMat(`/*@glsl pulsar.frag*/`)}};
const exo=new THREE.Mesh(new THREE.PlaneGeometry(2,2),EXO.hole.m);exo.frustumCulled=false;exo.renderOrder=-1;exo.visible=false;scene.add(exo);
sunBall.frustumCulled=sunGlow.frustumCulled=false;sunGlow.renderOrder=-1;scene.add(sunBall,sunGlow);
const farGeo=new THREE.SphereGeometry(1,64,32);
const farMat=p=>new THREE.ShaderMaterial({uniforms:{tA:{value:null},tB:{value:null},uS:{value:new V3()},uAt:{value:new V3(...p.atm)},uCi:{value:new V3(...p.city)},uSc:sunLight,uLava:{value:p.lava},uFr:{value:0},uDead:{value:0},uOn:{value:0}},vertexShader:`varying vec2 vUv;varying vec3 vN,vV,vO;void main(){vUv=uv;vO=position;vN=normalize(mat3(modelMatrix)*position);vec4 w=modelMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`/*@glsl far-planet.frag*/`});
const sunLight=U.uSunC;

/* 導航與躍遷 */
const rig={mode:'orbit',pos:new V3(),vel:new V3(),thr:0,hold:0,yaw:0,pit:0,roll:0,w:null,t:0,wf:0,speed:0,q0:new THREE.Quaternion(),q1:new THREE.Quaternion(),m:new THREE.Matrix4()};
const qLook=(q,dir)=>q.setFromRotationMatrix(rig.m.lookAt(new V3(),dir,camera.up));
const comp=d=>d<100?d:200-1e4/d; // 距離壓縮：單調遞增、上限 200，遮擋順序不變
const univ={star:HOME,planets:[],focus:null,near:null,target:null,t:0,job:null,low:[],gal:new V3(),pg:new V3(),vg:new V3(),scan:0,nearStars:[],want:null,
 galOf(){return new V3().copy(rig.pos).applyMatrix3(W2G).multiplyScalar(1/LY).add(new V3(this.star.x,this.star.y,this.star.z))},
 enter(s){if(this.job&&!this.job.big)this.job=null;for(const p of this.planets){scene.remove(p.mesh);p.mesh.material.dispose();p.rg?.material.dispose();p.la?.dispose();p.lb?.dispose();p.la=p.lb=null}
  this.star=s;this.planets=systemOf(s);this.low=[...this.planets];const c=info(s).col;sunLight.value.set(...c.map(v=>lerp(v,1,.45)));sunU.uC.value.set(...c);
  for(const p of this.planets){kepler(p,this.t);p.prev.copy(p.pos);p.mesh=new THREE.Mesh(farGeo,farMat(p));p.mesh.frustumCulled=false;p.mesh.rotation.order='ZYX';p.mesh.renderOrder=-1;scene.add(p.mesh);if(p.ring){const u={uSunW:p.mesh.material.uniforms.uS,uFade:{value:1}};p.rg=new THREE.Mesh(ring.geometry,ringMat({...u,uSunC:sunLight}));p.rg.rotation.x=-PI/2;p.rg.frustumCulled=false;p.rg.renderOrder=1;p.mesh.add(p.rg)}}
  stars.dirty();hud.system()},
 // 分時載入：地表烘焙 12 步、CPU 查表 8 步，每幀一步，避免躍遷途中卡頓
 *load(p){while(this.focus&&this.focus!==p)yield;baked=null;for(const[rt,k]of[[texA,0],[texB,1],[texC,2]])for(let s=0;s<4;s++){bake(rt,p,k,s,4);yield}let sum=0;for(let s=0;s<8;s++){sum+=scars.loadStrip(p,s,8);yield}scars.popK=p.pop/sum;scars.clear();if(p.st.snap){const im=p.st.snap.z?unpackScar(p.st.snap.z):p.st.snap;for(let s=0;s<4;s++){yield;scars.restore(im,s,4)}}baked=p},
 *small(p){p.la||=mapRT(512,256);p.lb||=mapRT(512,256);bake(p.la,p,0);bake(p.lb,p,1);yield;const u=p.mesh.material.uniforms;u.tA.value=p.la.texture;u.tB.value=p.lb.texture;u.uOn.value=1;hud.thumb(p);yield},
 step(){if(!this.job){if(this.want&&baked!==this.want&&!(this.focus&&this.focus!==this.want)){this.job=this.load(this.want);this.job.big=true}else if(this.low.length){const i=Math.max(0,this.low.indexOf(this.want)),p=this.low.splice(i,1)[0];if(p.star===this.star)this.job=this.small(p)}}if(this.job&&this.job.next().done)this.job=null},
 // 顯示卡中斷後，畫在顯示卡裡的貼圖全沒了：眼前的星球立刻重烤，沒載完的重新載入，遠方行星與天空排隊補上。傷痕在記憶體裡，不受影響
 regen(){this.job=null;this.low=[...this.planets];if(baked)for(const[rt,k]of[[texA,0],[texB,1],[texC,2]])bake(rt,baked,k);skyJob.row=-1;skyJob.at.set(1e9,0,0);skyJob.update(this.gal,0,true)},
 finish(p){this.want=p;let n=0;while(baked!==p&&n++<400)this.step()},
 setFocus(p){this.focus=p;game.planet=p;surf.load(p.st);parts.n=0;rocks.clear();const g=game,s=p.st;U.uAtm.value.set(...p.atm);{const L=LOOKS[p.type];U.uAir.value=L.air;U.uLook.value.set(L.gain,L.gam,L.det*GFX.detail,p.type)}U.uCity.value.set(...p.city);U.uLava.value=p.lava;U.uCloud.value=p.cloud;U.uIce.value=p.type===2?1:0;U.uHeal.value=2;U.uCrit.value=0;ring.visible=p.ring;ringU.uFade.value=1;ring.scale.setScalar(1);world.rotation.z=p.tilt;world.visible=true;
  g.total=p.pop;g.integrity=s.integrity;g.alive=g.shown=s.alive;g.slow=1;U.uFrac.value=sstep(82,6,g.integrity);if(s.dead){whole(false);ruinT.value=60;ember.quaternion.copy(camera.quaternion);ring.visible=false;ruin.told=true;ruin.t=9;g.mode='dead';hud.end(rig.mode==='orbit')}else{whole(true);g.mode='play'}hud.planet()},
 dropFocus(){const p=this.focus,g=game;if(!p)return;p.st.dead=g.mode==='dead'||g.mode==='critical';p.st.integrity=g.integrity;p.st.alive=g.alive;p.st.snap=p.st.dead||!scars.stamps?p.st.dead?null:p.st.snap:scars.snapshot();const u=p.mesh.material.uniforms;u.uFr.value=p.st.dead?0:sstep(82,6,p.st.integrity);u.uDead.value=p.st.dead?1:0;
  g.mode='void';g.slow=1;for(let i=entities.length-1;i>=0;i--)if(entities[i](0,0)===false)entities.splice(i,1);missiles.list.length=0;rocks.clear();parts.n=0;whole(true);phys.solid=false;U.uCrit.value=0;body.scale.setScalar(1);ruin.snd?.stop(.4);ruin.snd=null;world.visible=false;ring.visible=false;ember.visible=novaRing.visible=false;this.focus=null;hud.end(false);hud.planet();store.put(p)},
 best(s){const y=systemOf(s);return y.reduce((a,b)=>b.pop*(b.st.dead?0:1)>a.pop*(a.st.dead?0:1)?b:a)},
 distTo(t){if(!t)return 0;if(t.pos)return t.star===this.star?t.pos.distanceTo(rig.pos):Math.hypot(t.star.x-this.gal.x,t.star.y-this.gal.y,t.star.z-this.gal.z)*LY;return Math.hypot(t.x-this.gal.x,t.y-this.gal.y,t.z-this.gal.z)*LY},
 aim(t){this.target=t;hud.nav(true)},
 /* 對數躍遷：前半程 x=a(e^{kt}−1)，後半程鏡像；時間只隨距離的對數成長。
    前半用起點座標、後半用終點座標計算，兩端都有完整精度。 */
 jump(t=this.target){if(!t||!['play','dead','void'].includes(game.mode)||rig.mode==='warp')return false;const p=t.pos?t:this.best(t);if(!game.time)hud.time(hud.lastT);if(p===this.focus){if(rig.mode==='flight')this.dock();return false}kepler(p,this.t);
  const o0=rig.pos.clone().sub(p.pos);if(p.star!==this.star)o0.add(new V3(this.star.x-p.star.x,this.star.y-p.star.y,this.star.z-p.star.z).applyMatrix3(G2W).multiplyScalar(LY));
  const od=o0.clone().normalize(),end=niceDir(p);for(let i=0;i<20&&end.dot(od)<.3;i++)end.addScaledVector(od,.25).normalize();const o1=end.multiplyScalar(fitD*p.R),dir=o1.clone().sub(o0),D=dir.length();dir.divideScalar(D);
  const a0=.5*(this.focus?.R||1),a1=.45*p.R,La=Math.log(D/2/a0+1),Lb=Math.log(D/2/a1+1),T=clamp(1.9+.36*Math.log(D),3.2,14)/TUNE.warp,k=(La+Lb)/T;
  rig.w={p,dir,D,o1,a0,a1,k,ta:La/k,T,t:0,f:this.focus,p0:this.focus?rig.pos.clone().sub(this.focus.pos):rig.pos.clone(),half:false,b0:[],b1:[]};const dodge=(c,o,r,rel)=>{const d=dir.clone().multiplyScalar(rel),x=c.clone().sub(o).dot(d),n=o.clone().addScaledVector(d,x).sub(c),l=n.length();if(x>0&&x<D/2&&l<r){if(l<r*.05)n.copy(tangent(d));n.normalize();return[{x,v:n.multiplyScalar(r-l)}]}return[]};
  const O=new V3();if(this.focus)rig.w.b0.push(...dodge(this.focus.pos,rig.pos,this.focus.R*2.1,1));rig.w.b0.push(...dodge(O,rig.pos,info(this.star).R*3,1));rig.w.b1.push(...dodge(O,p.pos.clone().add(o1),info(p.star).R*3,-1));
  rig.mode='warp';rig.t=0;rig.q0.copy(camera.quaternion);orbit.enabled=false;input.down=false;this.want=p;this.target=p;ship.kick(1);{const s=store.s,l=D/LY;s.warps++;s.ly+=l;s.far=Math.max(s.far,l)}sfx.play('jump',{gain:.9,prio:true});hud.end(false);hud.planet();return true},
 warp(fd){const w=rig.w,W=rig;if((W.t+=fd)<.85){W.pos.copy(w.p0);if(w.f)W.pos.add(w.f.pos);camera.quaternion.slerpQuaternions(W.q0,qLook(W.q1,w.dir),sstep(0,.85,W.t));W.speed=0;return}
  const bump=(l,x)=>{for(const b of l)W.pos.addScaledVector(b.v,sstep(0,1,1-Math.abs(x-b.x)/b.x))};if(!w.t){fx.punch(.4,0,.18,[.6,1,.95]);ship.kick(1)}w.t+=fd;
  if(w.t<w.ta){const x=w.a0*(Math.exp(w.k*w.t)-1);W.pos.copy(w.p0).addScaledVector(w.dir,x);if(w.f)W.pos.add(w.f.pos);bump(w.b0,x);W.speed=w.k*(x+w.a0);camera.quaternion.slerp(qLook(W.q1,w.dir),1-Math.exp(-fd*6))}
  else{if(!w.half){w.half=true;if(w.p.star!==this.star){if(this.focus)this.dropFocus();this.enter(w.p.star)}}const r=Math.max(0,w.a1*(Math.exp(w.k*Math.max(0,w.T-w.t))-1));W.pos.copy(w.p.pos).add(w.o1).addScaledVector(w.dir,-r);bump(w.b1,r);W.speed=w.k*(r+w.a1);
   camera.quaternion.slerp(qLook(W.q1,w.p.pos.clone().sub(W.pos)),1-Math.exp(-fd*(r<w.p.R*30?7:4)));
   if(w.t>=w.T){if(baked!==w.p)this.finish(w.p);if(this.focus!==w.p){this.dropFocus();this.setFocus(w.p)}store.arrive(w.p);W.w=null;W.vel.set(0,0,0);this.dock(true);sfx.play('jump',{gain:.5,rate:.62,offset:.8});fx.punch(.3,0,.1,[.6,1,.95])}}},
 dock(nice){const F=this.focus,a=rig.d0=rig.pos.clone().sub(F.pos).divideScalar(F.R),n=a.clone().normalize(),d=nice?niceDir(F):n.clone();if(!nice&&Math.abs(d.y)>.9)d.setY(.8*Math.sign(d.y)).normalize();rig.dq=new THREE.Quaternion().setFromUnitVectors(n,d);rig.dT=.95+n.angleTo(d)*.6;rig.mode='dock';rig.t=0;rig.vel.set(0,0,0);rig.q0.copy(camera.quaternion);orbit.enabled=false},
 undock(){rig.mode='flight';orbit.enabled=false;rig.vel.set(0,0,0);rig.yaw=rig.pit=rig.roll=rig.hold=0;hud.end(false);hud.nav(true)},
 toggle(){if(!game.time)hud.time(hud.lastT);if(rig.mode==='orbit')this.undock();else if(rig.mode==='flight'){const n=this.near;if(!n)return;if(this.focus===n.p&&n.d<14*n.p.R)this.dock();else this.jump(n.p)}hud.nav(true)},
 /* 自由飛行：速限與最近天體的距離成正比（距離比例調速），靠近自動減速、遠離自動加速 */
 fly(fd){const k=input.keys,R=rig,ax=(a,b)=>(k[a]?1:0)-(k[b]?1:0),un=this.focus?this.focus.R:1,s=1-Math.exp(-fd*6);
  R.yaw+=((ax('arrowleft','arrowright'))*1.1+input.sx-stick.x*1.4-R.yaw)*s;R.pit+=((ax('arrowup','arrowdown'))*.9+input.sy-stick.y*1.1-R.pit)*s;R.roll+=(ax('q','e')*1.4-R.roll)*s;input.sx*=Math.exp(-fd*9);input.sy*=Math.exp(-fd*9);
  camera.quaternion.multiply(rig.q1.setFromEuler(new THREE.Euler(R.pit*fd,R.yaw*fd,R.roll*fd,'YXZ'))).normalize();
  const f=new V3(0,0,-1).applyQuaternion(camera.quaternion),rt=new V3(1,0,0).applyQuaternion(camera.quaternion),n=this.near;let d=n?n.d:1e9;const to=n?n.p.pos.clone().sub(R.pos).normalize():f;const ds=R.pos.length()-info(this.star).R;if(ds<d){d=ds;to.copy(R.pos).normalize().negate()}
  if(this.nearStars[0])d=Math.min(d,Math.max(this.nearStars[0].d*LY,1e6));d=Math.min(d,4000*LY);const boost=k.shift||R.pad>1.2?(f.dot(to)>.35?1.6:5):1,G=Math.max(.45*un,d*.55)*boost*TUNE.fly;
  if(k.s)R.hold=0;R.pad=R.hold>=1?(R.pad||0)+fd:0;R.thr=clamp(ax('w','s')+R.hold,-.5,1);const v=f.multiplyScalar(R.thr*G).addScaledVector(rt,ax('d','a')*G*.4);R.vel.lerp(v,1-Math.exp(-fd*3));R.pos.addScaledVector(R.vel,fd);R.speed=R.vel.length();
  if(n&&n.d<300*n.p.R)R.pos.add(n.p.pos).sub(n.p.prev); // 鎖定最近行星的參考系
  const push=(c,r)=>{const o=R.pos.clone().sub(c),l=o.length();if(l<r){o.divideScalar(l||1);R.pos.copy(c).addScaledVector(o,r);const vn=R.vel.dot(o);if(vn<0)R.vel.addScaledVector(o,-vn)}};
  if(n&&!(this.focus===n.p&&game.mode==='dead'))push(n.p.pos,n.p.R*1.24);push(new V3(),info(this.star).R*1.35)},
 update(dt,rd){const fd=game.time?rd:0,R=rig;this.t+=dt;for(const p of this.planets){p.prev.copy(p.pos);kepler(p,this.t);p.rot+=dt*p.spin}
  if(R.mode==='orbit'){const k=input.keys,o=camera.position,a=((k.a||k.arrowleft?1:0)-(k.d||k.arrowright?1:0))*fd*.9,z=(k.w?1:0)-(k.s?1:0);if(a)o.applyAxisAngle(camera.up,-a);if(z)o.setLength(clamp(o.length()*Math.exp(-z*fd*.8),orbit.minDistance,orbit.maxDistance));stick.orbit(o,fd);orbit.update();R.pos.copy(this.focus.pos).addScaledVector(o,this.focus.R);R.speed=0;R.thr=0}
  else if(R.mode==='warp')this.warp(fd);else if(R.mode==='flight')this.fly(fd);
  else{const F=this.focus,o=R.d0.clone(),l=o.length();R.t+=fd;const x=sstep(0,R.dT,R.t);o.applyQuaternion(R.q1.identity().slerp(R.dq,x)).setLength(lerp(l,fitD,sstep(0,.95,R.t)));R.pos.copy(F.pos).addScaledVector(o,F.R);camera.quaternion.slerpQuaternions(R.q0,qLook(R.q1,o.clone().negate()),x);R.speed=0;R.thr=0;
   if(x>=1){R.mode='orbit';orbit.enabled=true;camera.position.copy(o);if(game.mode==='dead')hud.end(true);hud.nav(true)}}
  // 最近天體、焦點切換、恆星系切換
  let n=null;for(const p of this.planets){const d=p.pos.distanceTo(R.pos)-p.R;if(!n||d<n.d)n={p,d}}this.near=n;const F=this.focus;
  if(F&&F.pos.distanceTo(R.pos)>70*F.R&&['play','dead'].includes(game.mode))this.dropFocus();
  if(!this.focus&&n&&n.d<900*n.p.R&&R.mode==='flight')this.want=n.p;if(!this.focus&&n&&n.d<58*n.p.R&&baked===n.p&&!(R.mode==='warp'&&R.w.p!==n.p))this.setFocus(n.p);
  this.step();const f=this.focus;if(f)camera.position.copy(R.pos).sub(f.pos).divideScalar(f.R);else camera.position.set(0,0,0);
  const g=this.galOf();if((this.scan-=rd)<0){this.scan=.4;this.nearStars=stars.near(g,7);const c=this.nearStars[0],ds=R.pos.length()/LY;if(R.mode==='flight'&&!f&&c&&c.d<ds*.8&&ds>.05){const o=new V3(g.x-c.s.x,g.y-c.s.y,g.z-c.s.z).applyMatrix3(G2W).multiplyScalar(LY);this.enter(c.s);R.pos.copy(o)}}
  this.gal.copy(g);const vd=new V3();if(R.mode==='warp'&&R.speed)vd.copy(R.w.dir).multiplyScalar(R.speed);else if(R.mode==='flight')vd.copy(R.vel);const sp=vd.length();
  R.wf+=(sstep(3.1,8.6,Math.log10(sp+1))-R.wf)*(1-Math.exp(-rd*5));const fov=FOV+(CALM?10:34)*R.wf;if(Math.abs(fov-camera.fov)>.02){camera.fov=fov;camera.updateProjectionMatrix()}
  if(sp>1e-6)viewU.uV.value.copy(vd).divideScalar(sp);viewU.uB.value=R.wf*.62;const s=renderer.getDrawingBufferSize(viewU.uRes.value);viewU.uPx.value=Math.max(1,s.y/850);
  stars.update(g,vd.clone().applyMatrix3(W2G).multiplyScalar(1/LY));dust.update(vd,fd);skyJob.update(g,rd);camera.updateMatrixWorld(true);if(R.wf>.02)fx.shake=Math.max(fx.shake,R.wf*.16);this.place();
  ship.update(rd,f?camera.position.length()-1:null,R.mode==='warp'?(R.w&&R.w.t<R.w.ta&&R.t>.85?1:.35):R.mode==='orbit'?.12:Math.abs(R.thr)*(input.keys.shift||R.pad>1.2?1:.7),R.roll*.12);
  const su=ship.u;su.uSunC.value.copy(sunLight.value);if(f&&game.mode!=='dead'){const cd=camera.position.length();su.uFd.value.copy(camera.position).divideScalar(-cd);su.uFill.value.set(...f.atm).multiplyScalar(.55*Math.max(.05,.5-.5*su.uFd.value.dot(SUN))/Math.max(1,cd*.4))}else su.uFill.value.set(.02,.03,.04)},
 place(){const f=this.focus,un=f?f.R:1,o=new V3(),cam=camera.position,px=2*Math.tan(camera.fov*PI/360)/innerHeight;const put=(m,pos,R,min)=>{o.copy(pos).sub(rig.pos);const d=o.length(),D=comp(d/un),r=Math.max(R/d*D,min*px*D);m.position.copy(cam).addScaledVector(o,D/d);m.scale.setScalar(r);return d};
  const S=info(this.star),O=new V3(),d=put(sunBall,O,S.R,.5),D=sunBall.position.distanceTo(cam);SUN.copy(O).sub(f?f.pos:rig.pos).normalize();sunGlow.position.copy(sunBall.position);const an=Math.asin(Math.min(.99,S.R/d)),sz=Math.max(an*4.6,.20/(1+Math.pow(d/(900*AU),.7)),px*7);sunU.uSz.value=D*Math.tan(Math.min(sz,1.35));sunU.uCo.value=an>.012?Math.min(.98,Math.tan(an)/Math.tan(Math.min(sz,1.35))):Math.max(an/sz,.045);sunU.uI.value=clamp(.35+1/(1+d/(3000*AU)),.3,1)*(an>.3?.45:1)*(S.kind==='pulsar'?lerp(1,.16,sstep(.012,.09,an)):1);sunBall.visible=an>.0012&&S.kind!=='hole';sunU.uTime.value=this.t;sunU.uNr.value=S.kind?0:sstep(.012,.03,an);
  const X=EXO[S.kind],ea=X?Math.asin(Math.min(.97,S.R*X.r/d)):0;exo.visible=!!X&&ea>.004;sunGlow.visible=!(S.kind==='hole'&&ea>.02);if(exo.visible){exo.material=X.m;exo.position.copy(sunBall.position);exo.quaternion.identity();exoU.uO.value.copy(rig.pos).divideScalar(S.R);exoU.uSz.value=D*Math.tan(Math.min(1.36,ea*1.03))*1.25}
  for(const p of this.planets){const m=p.mesh;m.visible=p!==f;if(!m.visible)continue;const q=put(m,p.pos,p.R*(p.st.dead?.45:1),.9);if(q>2000*AU)m.visible=false;m.rotation.set(0,p.rot,p.tilt,'ZYX');m.material.uniforms.uS.value.copy(p.pos).normalize().negate();if(p.rg)p.rg.visible=!p.st.dead}}
};
// 進場視角：太陽在右前方，明暗交界線落在畫面偏左
function niceDir(p){const s=p.pos.clone().normalize().negate();s.y=0;return s.normalize().applyAxisAngle(new V3(0,1,0),info(p.star).kind?-2.68:-1.29).setY(.17).normalize()}
let baked=null;

