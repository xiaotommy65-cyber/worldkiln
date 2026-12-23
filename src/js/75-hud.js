/* ───────────── HUD ───────────── */
const fmt=n=>n>=1e8?(n/1e8).toFixed(3)+' 億':n>=1e4?(n/1e4).toLocaleString('zh-TW',{minimumFractionDigits:1,maximumFractionDigits:1})+' 萬':Math.round(n).toLocaleString('zh-TW');
const hud={lastT:1,say:0,
 init(){this.bar();ui.init();$('#gskip').onclick=()=>guide.go(99);$('#bNext').onclick=()=>this.jump();
  document.querySelectorAll('#time [data-t]').forEach(b=>b.onclick=()=>this.time(+b.dataset.t));
  $('#mute').onclick=()=>this.mute();$('#again').onclick=$('#bAgain').onclick=()=>rebuild();this.initNav();
  document.addEventListener('click',e=>{sfx.unlock();if(e.detail)e.target.closest('button')?.blur()});
  this.arm(0,true);this.time(1)},
 thumb(P){const c=P.btn?.firstChild;if(!c)return;const W=512,H=256,rd=rt=>{const b=new Uint8Array(W*H*4);renderer.readRenderTargetPixels(rt,0,0,W,H,b);return b},a=rd(P.la),b=rd(P.lb),x=c.getContext('2d'),im=x.createImageData(92,92);
  for(let v=0;v<92;v++)for(let u=0;u<92;u++){const X=(u-45.5)/(P.ring?34:44),Y=(45.5-v)/(P.ring?34:44),r=X*X+Y*Y,q=(v*92+u)*4;if(r>1)continue;const Z=Math.sqrt(1-r),w=((Math.atan2(Z,-X)/TAU)+1)%1,j=Math.min(H-1,(1-Math.acos(Y)/PI)*H|0),k=(j*W+(w*W|0))*4,l=Math.max(.05,X*.55+Y*.4+Z*.72),f=Math.pow(1-Z,3);
   for(let c=0;c<3;c++){let s=Math.pow(a[k+c]/255,2)*1.9*l+P.atm[c]*f*.8*l;if(P.lava)s+=[1.3,.32,.05][c]*Math.pow(b[k+1]/255,1.5);im.data[q+c]=Math.pow(Math.min(1,s),1/2.2)*255}im.data[q+3]=255*clamp((1-Math.sqrt(r))*44,0,1)}
  x.putImageData(im,0,0);if(P.ring){x.strokeStyle='rgba(190,222,235,.85)';x.lineWidth=5;x.beginPath();x.ellipse(46,46,43,11,-.3,-.25,PI+.25);x.stroke()}ui.keep(P,c)},
 // 快捷列：桌機 8 格、手機 5 格，數字鍵對應格子；內容存在 store.s.slots
 bar(){const n=SMALL.matches?5:8,s=store.s.slots,all=WEAPONS.map((_,i)=>i),l=(s?s.map(id=>WEAPONS.findIndex(w=>w.id===id)).filter(i=>i>=0):[]);this.slots=[...new Set([...l,...all])].slice(0,Math.min(n,all.length));if(!this.slots.includes(game.weapon))this.slots[this.slots.length-1]=game.weapon;
  $('#arms').innerHTML=this.slots.map((i,k)=>{const w=WEAPONS[i];return`<button class="arm" data-w="${i}" aria-label="${w.name}（${k+1}）" aria-pressed="${i===game.weapon}"><img alt="" src="${bay.thumb(w.id)}"><kbd>${k+1}</kbd><em>${w.name}</em></button>`}).join('')+`<button id="bArms" aria-label="武器庫（B）"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500"/><path d="M16.800 13.800v6M13.800 16.800h6"/></svg><kbd>B</kbd></button>`;
  document.querySelectorAll('.arm').forEach(b=>b.onclick=()=>this.arm(+b.dataset.w));$('#bArms').onclick=()=>ui.open('arms');this.arc()},
 // 每一格沿著以星球為圓心的弧線排，上下兩端離右緣較遠
 arc(){const E=[...$('#arms').children],R=Math.max(innerHeight*.62,innerWidth*.42),wide=!matchMedia('(max-width:760px),(max-height:620px)').matches;E.forEach((e,i)=>{const d=(i-(E.length-1)/2)*55;e.style.setProperty('--o',(wide?R-Math.sqrt(R*R-d*d):0).toFixed(1)+'px')})},
 equip(i){if(!this.slots.includes(i)){this.slots[this.slots.length-1]=i;store.s.slots=this.slots.map(i=>WEAPONS[i].id);game.weapon=i;this.bar()}this.arm(i)},
 arm(i,silent){game.weapon=i;document.querySelectorAll('.arm').forEach(b=>{const on=+b.dataset.w===i;b.setAttribute('aria-pressed',on);b.classList.toggle('say',on&&!silent)});clearTimeout(this.say);this.say=setTimeout(()=>document.querySelector('.arm.say')?.classList.remove('say'),1300)},
 time(t){game.time=t;if(t)this.lastT=t;sfx.pause(!t);document.querySelectorAll('#time [data-t]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.t===t))},
 mute(){const m=$('#mute'),on=m.getAttribute('aria-pressed')!=='true';m.setAttribute('aria-pressed',on);m.querySelector('.w').setAttribute('d',on?'m15.500 9.500 5 5M20.500 9.500l-5 5':'M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11');sfx.mute(on)},
 planet(){const p=univ.focus,S=info(univ.star);document.body.classList.toggle('void',!p);$('#pname').innerHTML=p?`${p.name}<small>${p.kind}</small>`:`${S.name}<small>${S.cls}</small>`;for(const q of univ.planets){q.btn?.setAttribute('aria-pressed',q===p);q.btn?.classList.toggle('dead',!!q.st.dead||q===p&&game.mode==='dead')}this.nav(true)},
 hit(){const r=$('#rDead');r.classList.remove('hit');void r.offsetWidth;r.classList.add('hit')},
 quiet(){const h=$('#hint');if(!this.q){this.q=1;setTimeout(()=>{h.style.opacity=0},2500)}},
 end(on){$('#end').classList.toggle('on',on);if(on)$('#end p').textContent=`${game.planet.name}已化為碎片，${fmt(game.total)}人無一倖存。`;if(on)ui.result()},
 cache:{},set(id,v){if(this.cache[id]!==v){this.cache[id]=v;$(id).textContent=v}},
 tick(rd){store.tick(rd);guide.tick();this.nav();this.marks();if(!univ.focus)return;const I=game.integrity;game.shown+=(game.alive-game.shown)*(1-Math.exp(-rd*(game.alive?7:16)));if(Math.abs(game.shown-game.alive)<1)game.shown=game.alive;
  const s=game.shown;this.set('#iv',I>=100?'100':I>0&&I<.1?'0.1':I.toFixed(1));this.set('#alive',fmt(s));this.set('#dead',fmt(game.total-s));
  this.set('#status',I<=0?'崩解':I<20?'核心失穩':I<50?'地殼龜裂':I<90?'受創':'穩定');
  gauge.draw(I);const c=I<50?'#ff7a45':'';if(this.bc!==c){this.bc=c;$('#status').style.color=c}}};

