/* ───────────── 選單、武器庫、圖鑑、設定、教學、開始畫面 ───────────── */
const SMALL=matchMedia('(max-width:760px),(max-height:480px)'),esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const svg=(p,v=32)=>`<svg viewBox="0 0 ${v} ${v}" aria-hidden="true">${p}</svg>`;
const TICK='<path d="m6 16.500 7 7 13-15"/>',clockText=t=>{t=Math.round(t);const h=t/3600|0,m=t/60%60|0,s=t%60;return h?`${h} 小時 ${m} 分`:m?`${m} 分 ${s} 秒`:`${s} 秒`};
const ui={on:false,title:false,tab:'arms',
 init(){this.el=$('#sheet');document.querySelectorAll('#tabs [data-tab]').forEach(b=>b.onclick=()=>this.show(b.dataset.tab));$('#sx').onclick=()=>this.close();$('#bMenu').onclick=()=>this.open('codex');
  this.el.addEventListener('click',e=>{if(e.target===this.el)this.close()});this.el.addEventListener('cancel',e=>{e.preventDefault();this.close()});
  $('#tabs').addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(!d)return;const T=['arms','codex','set'];this.show(T[(T.indexOf(this.tab)+d+3)%3]);$(`#tabs [data-tab=${this.tab}]`).focus()});
  $('#bTune').addEventListener('click',()=>this.close());$('#bGuide').onclick=()=>{this.close();if(this.title)this.start();guide.begin()};
  let sure=0;$('#bWipe').onclick=async e=>{const b=e.target;if(!sure){sure=1;b.textContent='確定清除？再按一次';setTimeout(()=>{sure=0;b.textContent='清除所有進度'},4000);return}await store.wipe();location.reload()};
  for(const b of document.querySelectorAll('#gfx button')){b.setAttribute('aria-pressed',b.dataset.q===gfxPref);b.onclick=()=>{if(b.dataset.q===gfxPref)return;try{localStorage.setItem('worldkiln.gfx',b.dataset.q)}catch{}store.save();sessionSet('go');if(Q.has('q')){const u=new URL(location.href);u.searchParams.delete('q');location.replace(u)}else location.reload()}}
  $('#vols').innerHTML=['vol','shake','flash','expo'].map(id=>{const k=KNOBS.find(k=>k[1]===id);return`<label for="s-${id}"><span>${k[2]}</span><input id="s-${id}" type="range" min="${k[4]}" max="${k[5]}" step=".05"></label>`}).join('');
  $('#vols').addEventListener('input',e=>{TUNE[e.target.id.slice(2)]=+e.target.value;tuner.save()});
  SMALL.addEventListener('change',()=>hud.bar());$('#go').onclick=()=>this.start();$('#gNew').onclick=async e=>{const b=e.currentTarget;if(!b.dataset.sure){b.dataset.sure=1;b.textContent='會清除進度，再按一次';setTimeout(()=>{delete b.dataset.sure;b.textContent='新的開始'},4000);return}await store.wipe();sessionSet('go');location.reload()};
  $('#gCodex').onclick=()=>this.open('codex');$('#gSet').onclick=()=>this.open('set')},
 open(tab){if(this.on||map.on||rig.mode==='warp'&&tab==='arms'&&!univ.focus)return this.on&&this.show(tab);this.on=true;this.t0=game.time;input.down=false;input.keys={};if(!this.title)hud.time(0);$('#tune').hidden=true;this.show(tab);this.el.showModal();$(`#tabs [data-tab=${tab}]`).focus()},
 close(){if(!this.on)return;this.on=false;this.el.close();if(!this.title&&this.t0)hud.time(this.t0)},
 show(tab){this.tab=tab;document.querySelectorAll('#tabs [data-tab]').forEach(b=>{const s=b.dataset.tab===tab;b.setAttribute('aria-selected',s);b.tabIndex=s?0:-1;$('#t-'+b.dataset.tab+'-p').hidden=!s});this[tab]();$('#sbody').scrollTop=0},
 /* 武器庫：依類別分組，點一張就裝備；不在快捷列的會換進最後一格 */
 arms(){const G={};WEAPONS.forEach((w,i)=>(G[w.kind]||=[]).push([w,i]));$('#t-arms-p').innerHTML=Object.entries(G).map(([k,l])=>`<h3>${k}</h3><div class="cards">${l.map(([w,i])=>{const s=hud.slots.indexOf(i);return`<button class="card" data-w="${i}" aria-pressed="${game.weapon===i}">${svg(w.icon)}<span><b>${w.name}${s>=0?`<kbd>${s+1}</kbd>`:''}</b><small>${w.desc}</small><i>${store.s.w[w.id]?`已使用 ${store.s.w[w.id].toLocaleString('zh-TW')} 次`:'還沒用過'}</i></span></button>`}).join('')}</div>`).join('');
  document.querySelectorAll('.card').forEach(b=>b.onclick=()=>{this.close();hud.equip(+b.dataset.w)})},
 codex(){const s=store.s,n=FEATS.filter(f=>s.feats[f.id]).length,row=(a,b)=>`<div><dt>${a}</dt><dd>${b}</dd></div>`,cls=[...CLS,'脈衝星','黑洞'];
  $('#t-codex-p').innerHTML=`<dl class="stats">${row('毀滅星球',s.dead.toLocaleString('zh-TW')+' 顆')}${row('消滅人口',fmt(s.kills))}${row('最快毀滅',s.best?clockText(s.best):'—')}${row('航行距離',s.ly.toLocaleString('zh-TW',{maximumFractionDigits:0})+' 光年')}${row('躍遷',s.warps+' 次')}${row('遊玩時間',clockText(s.time))}</dl>
   <h3>成就　${n}／${FEATS.length}</h3><div class="feats">${FEATS.map(f=>{const d=s.feats[f.id],v=Math.min(1,f.val(s)/f.goal);return`<div class="feat${d?' done':''}">${d?svg(TICK):'<i></i>'}<span><b>${f.name}</b><small>${f.desc}</small>${d||f.goal<3?'':`<u style="--v:${v}"></u>`}</span></div>`}).join('')}</div>
   <h3>星球</h3><div class="orbs">${KIND.map((k,i)=>`<div class="${s.seen[i]?'':'no'}"><i class="orb k${i}"></i><b>${s.seen[i]?k:'未發現'}</b><small>${s.seen[i]?`毀滅 ${s.broke[i]||0} 顆`:'躍遷去找'}</small></div>`).join('')}</div>
   <h3>恆星</h3><div class="orbs">${cls.map((k,i)=>{const T=[3100,4300,5700,8400,15000,4000,22000,3400,28000,0][i],c=T?tint(T).map(v=>v*255|0):[255,150,60];return`<div class="${s.stars[k]?'':'no'}"><i class="orb ${T?'st':'bh'}" style="--c:${c}"></i><b>${s.stars[k]?k:'未發現'}</b><small>${s.stars[k]?`造訪 ${s.stars[k]} 次`:''}</small></div>`}).join('')}</div>`},
 set(){for(const i of document.querySelectorAll('#vols input'))i.value=TUNE[i.id.slice(2)];$('#sstat').textContent=store.ok&&store.db?'進度會自動存在這個瀏覽器裡，換瀏覽器或清除瀏覽資料就會消失。':'這個瀏覽器目前不允許儲存，關掉分頁後進度不會保留。'},
 // 成就提示：一次一則；崩解與結算時不跳，改列在結算畫面
 q:[],feat(f){this.fresh=[...(this.fresh||[]),f];if($('#end').classList.contains('on'))this.result();if(game.mode!=='dead'&&game.mode!=='critical'){this.q.push(f);this.pop()}},
 pop(){if(this.busy||!this.q.length)return;this.busy=true;const f=this.q.shift(),e=document.createElement('div');e.className='toast';e.innerHTML=`${svg(TICK)}<span><small>成就達成</small><b>${f.name}</b></span>`;$('#toasts').append(e);setTimeout(()=>e.classList.add('off'),2400);setTimeout(()=>{e.remove();this.busy=false;this.pop()},2900)},
 /* 毀滅結算 */
 result(){const p=game.planet,r=p.st.run||{t:0,w:{}},w=WEAPONS.filter(w=>r.w[w.id]).sort((a,b)=>r.w[b.id]-r.w[a.id]),f=(this.fresh||[]).filter(f=>store.s.feats[f.id]>=(r.at||0));
  $('#sum').innerHTML=`<dl><div><dt>用時</dt><dd>${clockText(r.t)}</dd></div><div><dt>累計毀滅</dt><dd>${store.s.dead} 顆</dd></div></dl><div class="used">${w.map(w=>`<span title="${w.name}">${svg(w.icon)}${r.w[w.id]}</span>`).join('')}</div><div id="newf">${f.length?'新成就：'+f.map(f=>f.name).join('、'):''}</div>`},
 enter(){this.title=true;document.body.classList.add('title');orbit.autoRotate=true;orbit.autoRotateSpeed=.35;orbit.enabled=false;$('#title').hidden=false;const m=store.meta,p=univ.focus;$('#go b').textContent=m?'繼續':'開始';$('#go small').textContent=m?`${p.name}　${game.mode==='dead'?'已毀滅':'完整度 '+game.integrity.toFixed(1)+'%'}`:'';$('#gNew').hidden=!m;$('#go').focus({focusVisible:false})},
 start(){if(!this.title)return;this.title=false;sfx.unlock();document.body.classList.remove('title');orbit.autoRotate=false;orbit.enabled=rig.mode==='orbit';$('#title').hidden=true;hud.hm=0;if(!store.s.guide)guide.begin()}
};
const sessionSet=k=>{try{sessionStorage.setItem('worldkiln.'+k,'1')}catch{}},sessionTake=k=>{try{const v=sessionStorage.getItem('worldkiln.'+k);sessionStorage.removeItem('worldkiln.'+k);return v}catch{return null}};

/* 新手教學：每一步做到了才前進，隨時可略過 */
const guide={i:-1,
 steps:[
  {t:'在星球上<b>按住左鍵拖曳</b>，燒出一道熔岩',m:'用<b>一根手指</b>在星球上拖曳，燒出一道熔岩',of:()=>scars.stamps,done:(v,b)=>v>=b+15},
  {t:'<b>停在同一點按住不放</b>約 4 秒，打穿地核',m:'<b>按住同一點不放</b>約 4 秒，打穿地核',of:()=>store.s.pierce,done:(v,b)=>v>b,prep:()=>{if(game.weapon)hud.equip(0)}},
  {t:'<b>按住右鍵拖曳</b>，繞到背面看出口',m:'用<b>兩根手指拖曳</b>，繞到背面看出口',of:()=>camera.position.clone().normalize(),done:(v,b)=>v.angleTo(b)>.9},
  {t:'按 <b>B</b> 打開武器庫，挑一種新武器試射',m:'點右側的<b>武器庫</b>，挑一種新武器試射',of:()=>store.s.shots-(store.s.w.laser||0),done:(v,b)=>v>b},
  {t:'按 <b>J</b> 躍遷到下一顆星球',m:'點右上角的<b>躍遷</b>箭頭，飛往下一顆星球',of:()=>store.s.warps,done:(v,b)=>v>b}],
 begin(){this.go(0)},
 go(i){this.i=i;const s=this.steps[i],e=$('#guide');if(!s){this.i=-1;e.hidden=true;store.s.guide=1;store.mark='';return}s.prep?.();this.b=s.of();e.hidden=false;$('#gt').innerHTML=input.touch||matchMedia('(pointer:coarse)').matches?s.m:s.t;$('#gn').textContent=`${i+1}／${this.steps.length}`;e.classList.remove('in');void e.offsetWidth;e.classList.add('in')},
 tick(){const s=this.steps[this.i];if(s&&s.done(s.of(),this.b))this.go(this.i+1)}
};

