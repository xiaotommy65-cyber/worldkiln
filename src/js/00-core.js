const {OrbitControls}=THREE;

/* ───────────── 基本工具 ───────────── */
const $=s=>document.querySelector(s), V3=THREE.Vector3, PI=Math.PI, TAU=PI*2;
const rnd=(a,b)=>a+Math.random()*(b-a), clamp=(x,a,b)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t;
const sstep=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const rvec=(s=1)=>{let x,y,z,l;do{x=rnd(-1,1);y=rnd(-1,1);z=rnd(-1,1);l=x*x+y*y+z*z}while(l>1||l<1e-4);l=s/Math.sqrt(l);return new V3(x*l,y*l,z*l)};
const tangent=n=>{const t=rvec();return t.addScaledVector(n,-t.dot(n)).normalize()};
/* 手感倍率（P 鍵面板可即時調整）。欄位：分組、代號、名稱、預設值、最小、最大。 */
const KNOBS=[['手感','crater','坑洞大小',1,.3,3],['手感','damage','傷害',1,.1,5],['手感','rate','連發速度',1,.3,4],['手感','drill','光束貫穿速度',1,.3,4],['手感','cool','岩漿冷卻速度',1,.1,4],
 ['特效','parts','火花與碎片數量',1,0,3],['特效','shake','鏡頭震動',1,0,3],['特效','flash','爆炸閃光',1,0,2],['特效','stop','命中停格',1,0,3],['特效','bloom','光暈',1,0,3],['特效','expo','畫面亮度',1,.5,2],['特效','adapt','自動曝光',1,0,1.5],['特效','blur','動態模糊',1,0,2],
 ['手感','heavy','機體重量',1,.3,3],['戰鬥','foe','敵人強度',1,.2,3],['戰鬥','lock','瞄準吸附',1,0,3],['航行','fly','飛行速度',1,.2,5],['航行','assist','貼地輔助',1,0,2],['航行','warp','躍遷速度',1,.5,3],['聲音','vol','音效音量',1,0,2]];
const TUNE=Object.fromEntries(KNOBS.map(k=>[k[1],k[3]]));
try{const s=JSON.parse(localStorage.getItem('worldkiln.tune')||'{}');for(const k of KNOBS)if(Number.isFinite(s[k[1]]))TUNE[k[1]]=Math.min(k[5],Math.max(k[4],s[k[1]]))}catch{}
/* 畫質分級：scale 解析度、msaa 抗鋸齒、sky 天空貼圖寬、steps 黑洞光線步數、air 大氣取樣數、detail 近看地表細節。
   auto＝桌機用 high、手機用 mid，並依流暢度自動調整解析度；網址 ?q=low|mid|high 優先。 */
const QUALITY={low:{name:'省電',scale:.5,msaa:2,blur:0,shadow:0,sky:512,steps:64,air:6,detail:0,aniso:2},mid:{name:'標準',scale:.8,msaa:2,blur:5,shadow:512,sky:1024,steps:80,air:8,detail:.7,aniso:4},high:{name:'精緻',scale:1,msaa:4,blur:8,shadow:1024,sky:1024,steps:110,air:12,detail:1,aniso:8}};
const Q=new URLSearchParams(location.search), CALM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const gfxPref=(()=>{try{return QUALITY[Q.get('q')]?Q.get('q'):localStorage.getItem('worldkiln.gfx')||'auto'}catch{return QUALITY[Q.get('q')]?Q.get('q'):'auto'}})();
const GFX=QUALITY[gfxPref]||(matchMedia('(pointer:coarse)').matches?QUALITY.mid:QUALITY.high);

/* 星球外觀配方，索引＝星球型態（類地、熔岩、冰封、荒岩、氣態、海洋、結晶、都市）。
   air 大氣濃度、gain 地表亮度、gam 地表對比、det 近看細節強度、con 畫面對比、sat 畫面飽和度 */
// 從機體上看下去，星球的平均反光色與自己發的光（熔岩）：機體的腹面與反射用
const GROUND=[[.13,.19,.22,0,0,0],[.12,.06,.04,.42,.10,.012],[.52,.62,.68,0,0,0],[.27,.23,.20,0,0,0],[.44,.36,.27,0,0,0],[.05,.20,.27,0,0,0],[.24,.27,.42,0,0,0],[.20,.17,.14,.03,.018,.006]];
const LOOKS=[{air:1,gain:1,gam:1,det:1,con:1.03,sat:1.08},{air:.75,gain:1,gam:1.1,det:1.1,con:1.06,sat:1.05},{air:.6,gain:.82,gam:1.15,det:.9,con:1.05,sat:1.05},{air:.02,gain:.92,gam:1.12,det:1.3,con:1.1,sat:1},{air:.5,gain:.74,gam:1.6,det:1,con:1.04,sat:1.12},{air:1.1,gain:1.1,gam:1,det:.9,con:1.04,sat:1.12},{air:.36,gain:1,gam:1.08,det:1.1,con:1.1,sat:1.1},{air:.45,gain:.92,gam:1.12,det:1.1,con:1.1,sat:1.02}];
// 每型的其他外觀數值：bump 近看凹凸、ice 冷色反光（冰面、晶面、金屬板）、tex 細節貼圖（0 丘陵 1 稜線 2 街區 3 晶面）。型態 4 才是氣態，不要用「大於 3」判斷
const SURF=[{bump:.15,ice:0,tex:0},{bump:.18,ice:0,tex:1},{bump:.11,ice:1,tex:1},{bump:.10,ice:0,tex:1},{bump:0,ice:0,tex:0},{bump:.12,ice:0,tex:0},{bump:.13,ice:1.1,tex:3},{bump:.09,ice:.7,tex:2}];

