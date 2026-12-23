/* ───────────── 觸控操控：左拇指搖桿、右拇指開火 ─────────────
   環繞時搖桿繞著星球轉、開火鍵朝畫面中央射擊；自由飛行時搖桿轉向，同一個位置換成推進鍵。
   手指直接點星球開火、雙指縮放照舊，兩種玩法可以混用。 */
const stick={id:null,x:0,y:0,
 init(){const e=$('#stick'),n=e.querySelector('i'),R=()=>e.getBoundingClientRect(),set=v=>{const b=R(),r=b.width/2,m=r*.52;let x=(v.clientX-b.left-r)/m,y=(v.clientY-b.top-r)/m;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}const d=Math.min(1,l),k=d<.12?0:(d-.12)/.88/(d||1);this.x=x*k;this.y=y*k;n.style.transform=`translate(${(x*m/ui.z).toFixed(1)}px,${(y*m/ui.z).toFixed(1)}px)`},
   off=v=>{if(v&&v.pointerId!==this.id)return;this.id=null;this.x=this.y=0;n.style.transform='';e.classList.remove('on')};
  e.addEventListener('pointerdown',v=>{if(this.id!==null)return;v.preventDefault();sfx.unlock();input.touch=true;this.id=v.pointerId;try{e.setPointerCapture(v.pointerId)}catch{}e.classList.add('on');set(v)});e.addEventListener('pointermove',v=>{if(v.pointerId===this.id)set(v)});for(const t of['pointerup','pointercancel','lostpointercapture'])e.addEventListener(t,off);addEventListener('blur',()=>off());
  const f=$('#bFire');let fid=null;const up=v=>{if(v&&v.pointerId!==fid)return;fid=null;input.aim=false;input.down=false};
  f.addEventListener('pointerdown',v=>{if(fid!==null)return;v.preventDefault();sfx.unlock();fid=v.pointerId;try{f.setPointerCapture(v.pointerId)}catch{}input.touch=true;input.aim=true;this.sight=1.6;setPos({clientX:innerWidth/2,clientY:innerHeight/2});press();if(game.weapon){fire();input.cd=WEAPONS[game.weapon].hold/TUNE.rate}});for(const t of['pointerup','pointercancel','lostpointercapture'])f.addEventListener(t,up);addEventListener('blur',()=>up())},
 sight:0,
 // 環繞：左右繞圈、上下繞過兩極附近為止
 orbit(o,rd){if(input.aim||this.id!==null)this.sight=1.6;else this.sight=Math.max(0,this.sight-rd);if(!this.x&&!this.y)return;o.applyAxisAngle(camera.up,this.x*rd*1.5);const r=_ray.d.crossVectors(camera.up,o).normalize(),p=o.angleTo(camera.up),q=clamp(p+this.y*rd*1.2,.18,PI-.18);o.applyAxisAngle(r,q-p)}};

/* ───────────── 安裝成 App（PWA） ─────────────
   只有 tools/build.mjs --pwa 產生的網站版帶有 manifest，單檔版不會註冊任何東西。 */
const pwa={ask:null,state:'',on:!!document.querySelector('link[rel=manifest]'),alone:matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches||navigator.standalone===true,
 init(){const F=$('#bFull'),d=document;F.hidden=!d.fullscreenEnabled||this.alone;const lab=()=>F.textContent=d.fullscreenElement?'離開全螢幕':'全螢幕';lab();d.addEventListener('fullscreenchange',lab);F.onclick=()=>(d.fullscreenElement?d.exitFullscreen():d.documentElement.requestFullscreen({navigationUI:'hide'})).catch(()=>{});
  const B=$('#bInst');addEventListener('beforeinstallprompt',e=>{e.preventDefault();this.ask=e;B.hidden=false});addEventListener('appinstalled',()=>{B.hidden=true;this.ask=null});B.onclick=async()=>{const a=this.ask;if(!a)return;this.ask=null;B.hidden=true;a.prompt()};
  if(!this.on||!('serviceWorker'in navigator)||!isSecureContext)return;const had=!!navigator.serviceWorker.controller;if(this.alone)navigator.storage?.persist?.().catch(()=>{});
  navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{this.state||='ready'}).catch(()=>{});navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)this.state='new'})},
 note(){if(!this.on)return'';if(this.state==='new')return'新版本已下載，關掉再開就會套用。';const ios=/iPhone|iPad/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;return(this.state==='ready'?'遊戲已存在這台裝置，沒有網路也能玩。':'')+(!this.alone&&ios?'想裝到主畫面，請按 Safari 的分享鍵，再選「加入主畫面」。':'')}};
