const {OrbitControls}=THREE;

/* ───────────── 基本工具 ───────────── */
const $=s=>document.querySelector(s), V3=THREE.Vector3, PI=Math.PI, TAU=PI*2;
const rnd=(a,b)=>a+Math.random()*(b-a), clamp=(x,a,b)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t;
const sstep=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const rvec=(s=1)=>{let x,y,z,l;do{x=rnd(-1,1);y=rnd(-1,1);z=rnd(-1,1);l=x*x+y*y+z*z}while(l>1||l<1e-4);l=s/Math.sqrt(l);return new V3(x*l,y*l,z*l)};
const tangent=n=>{const t=rvec();return t.addScaledVector(n,-t.dot(n)).normalize()};
/* 手感倍率（P 鍵面板可即時調整）。欄位：分組、代號、名稱、預設值、最小、最大。 */
const KNOBS=[['手感','crater','坑洞大小',1,.3,3],['手感','damage','傷害',1,.1,5],['手感','rate','連發速度',1,.3,4],['手感','drill','光束貫穿速度',1,.3,4],['手感','cool','岩漿冷卻速度',1,.1,4],
 ['特效','parts','火花與碎片數量',1,0,3],['特效','shake','鏡頭震動',1,0,3],['特效','flash','爆炸閃光',1,0,2],['特效','stop','命中停格',1,0,3],['特效','bloom','光暈',1,0,3],['特效','expo','畫面亮度',1,.5,2],
 ['航行','fly','飛行速度',1,.2,5],['航行','warp','躍遷速度',1,.5,3],['聲音','vol','音效音量',1,0,2]];
const TUNE=Object.fromEntries(KNOBS.map(k=>[k[1],k[3]]));
try{const s=JSON.parse(localStorage.getItem('worldkiln.tune')||'{}');for(const k of KNOBS)if(Number.isFinite(s[k[1]]))TUNE[k[1]]=Math.min(k[5],Math.max(k[4],s[k[1]]))}catch{}
const Q=new URLSearchParams(location.search), CALM=matchMedia('(prefers-reduced-motion:reduce)').matches;

