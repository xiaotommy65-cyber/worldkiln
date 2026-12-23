/* ───────────── HUD ───────────── */
const fmt=n=>n>=1e8?(n/1e8).toFixed(3)+' 億':n>=1e4?(n/1e4).toLocaleString('zh-TW',{minimumFractionDigits:1,maximumFractionDigits:1})+' 萬':Math.round(n).toLocaleString('zh-TW');
const hud={lastT:1,say:0,
 init(){this.bar();ui.init();foes.init();taps.init();stick.init();pwa.init();$('#gskip').onclick=()=>guide.go(99);$('#bNext').onclick=()=>this.jump();
  // 再按一次暫停或 2x 就回到原本的速度（直向手機只放得下這兩顆）
  document.querySelectorAll('#time [data-t]').forEach(b=>b.onclick=()=>{const t=+b.dataset.t;this.time(t!==game.time?t:t?1:this.lastT||1)});
  $('#mute').onclick=()=>this.mute();$('#again').onclick=$('#bAgain').onclick=()=>rebuild();this.initNav();$('#bMech').onclick=()=>ship.morph();$('#bView').onclick=()=>cockpit.toggle();$('#bSlash').addEventListener('pointerdown',e=>{e.preventDefault();input.touch=e.pointerType==='touch';blade.go()});$('#bSlash').onclick=e=>{if(!e.detail)blade.go()};wheel.init();
  document.addEventListener('click',e=>{sfx.unlock();if(e.detail)e.target.closest('button')?.blur()});
  this.arm(0,true);this.time(1)},
 thumb(P){const c=P.btn?.firstChild;if(!c)return;const W=512,H=256,rd=rt=>{const b=new Uint8Array(W*H*4);renderer.readRenderTargetPixels(rt,0,0,W,H,b);return b},a=rd(P.la),b=rd(P.lb),x=c.getContext('2d'),im=x.createImageData(92,92);
  for(let v=0;v<92;v++)for(let u=0;u<92;u++){const X=(u-45.5)/(P.ring?34:44),Y=(45.5-v)/(P.ring?34:44),r=X*X+Y*Y,q=(v*92+u)*4;if(r>1)continue;const Z=Math.sqrt(1-r),w=((Math.atan2(Z,-X)/TAU)+1)%1,j=Math.min(H-1,(1-Math.acos(Y)/PI)*H|0),k=(j*W+(w*W|0))*4,l=Math.max(.05,X*.55+Y*.4+Z*.72),f=Math.pow(1-Z,3);
   for(let c=0;c<3;c++){let s=Math.pow(a[k+c]/255,2)*1.9*l+P.atm[c]*f*.8*l;if(P.lava)s+=[1.3,.32,.05][c]*Math.pow(b[k+1]/255,1.5);im.data[q+c]=Math.pow(Math.min(1,s),1/2.2)*255}im.data[q+3]=255*clamp((1-Math.sqrt(r))*44,0,1)}
  x.putImageData(im,0,0);if(P.ring){x.strokeStyle='rgba(190,222,235,.85)';x.lineWidth=5;x.beginPath();x.ellipse(46,46,43,11,-.3,-.25,PI+.25);x.stroke()}ui.keep(P,c)},
 // 快捷列：桌機 8 格、手機 5 格，數字鍵對應格子；內容存在 store.s.slots
 bar(){const all=WEAPONS.map((_,i)=>i),n=FAN.matches?all.length:SMALL.matches?5:8,s=store.s.slots,l=(s?s.map(id=>WEAPONS.findIndex(w=>w.id===id)).filter(i=>i>=0):[]);this.slots=[...new Set([...l,...all])].slice(0,Math.min(n,all.length));if(!this.slots.includes(game.weapon))this.slots[this.slots.length-1]=game.weapon;
  $('#arms').innerHTML=this.slots.map((i,k)=>{const w=WEAPONS[i];return`<button class="arm" data-w="${i}" aria-label="${w.name}（${k+1}）" aria-pressed="${i===game.weapon}"><img alt="" src="${bay.thumb(w.id)}"><kbd>${k+1}</kbd><em>${w.name}</em></button>`}).join('')+`<button id="bArms" aria-label="武器庫（B）"><svg viewBox="0 0 24 24"><path d="M3 20.500h18M4.500 16h15M7 20V8.500L8.500 4 10 8.500V20M14 20V8.500L15.500 4 17 8.500V20"/></svg><kbd>B</kbd></button>`;
  document.querySelectorAll('.arm').forEach(b=>b.onclick=()=>this.arm(+b.dataset.w));$('#bArms').onclick=()=>ui.open('arms');this.arc()},
 // 武器掛在一條與星球同心的弧形滑軌上：每格離右緣的距離由弧線決定，滑軌與夾座畫在 #rail
 arc(){if(FAN.matches)return this.fan();const E=[...document.querySelectorAll('.arm')],H=innerHeight/ui.z,W=innerWidth/ui.z,R=Math.max(H*.62,W*.42),wide=!matchMedia('(max-width:760px),(max-height:620px)').matches,n=E.length,off=d=>wide?R-Math.sqrt(R*R-d*d):0;E.forEach((e,i)=>e.style.setProperty('--o',off((i-(n-1)/2)*54).toFixed(1)+'px'));$('#bArms')?.style.setProperty('--o',off(n/2*54+37).toFixed(1)+'px');
  const c=$('#rail'),two=!wide&&W>H;c.style.display=two?'none':'';if(two||!n)return;const st=wide?54:46,h=n*st+44,w=120,dp=Math.min(devicePixelRatio||1,2)*ui.z;c.width=w*dp;c.height=h*dp;c.style.width=w+'px';c.style.height=h+'px';c.style.marginTop=(wide?-32:-23)+'px';const x=c.getContext('2d');x.scale(dp,dp);
  const P=d=>[w-off(d)-(wide?5:2),h/2+d],line=(dx,s,lw)=>{x.strokeStyle=s;x.lineWidth=lw;x.beginPath();for(let d=-h/2+8;d<=h/2-8;d+=6){const[a,b]=P(d);x.lineTo(a+dx,b)}x.stroke()};
  x.shadowColor='rgba(0,0,0,.7)';x.shadowBlur=8;line(0,'#14191b',10);x.shadowBlur=0;line(0,'#3a4447',8);line(-2.6,'#87928f',1.1);line(1.200,'#0c1011',2.400);line(3.300,'#20282a',1);
  for(let i=0;i<n;i++){const d=(i-(n-1)/2)*st,[a,b]=P(d),s=wide?d/R:0;x.save();x.translate(a,b);x.rotate(-s);const g=x.createLinearGradient(0,-9,0,9);g.addColorStop(0,'#8d9896');g.addColorStop(.2,'#4c5759');g.addColorStop(1,'#1b2224');x.fillStyle='#07090a';x.fillRect(-9,-9,17,20);x.fillStyle=g;x.fillRect(-9,-10,17,19);x.fillStyle='#0c1011';x.beginPath();x.arc(-1,0,2.600,0,TAU);x.fill();x.strokeStyle='#9aa5a2';x.lineWidth=.8;x.beginPath();x.arc(-1,0,2.600,.3,2.600);x.stroke();x.restore()}},
 // 手機：武器排成以右下角為圓心的轉輪（位置由 wheel 每幀計算），武器庫鍵固定在弧的左下端
 fan(){const B=$('#bArms'),n=6,r=this.fr=174,o=36,c=$('#rail'),S=r+o+16,dp=Math.min(devicePixelRatio||1,2);if(!B)return;const at=i=>i/(n-1)*PI/2;B.style.setProperty('--ax',o+r+'px');B.style.setProperty('--ay',o+'px');wheel.lay(true);
  c.style.display='';c.style.marginTop=0;c.width=c.height=S*dp;c.style.width=c.style.height=S+'px';const x=c.getContext('2d');x.scale(dp,dp);const X=S-o,line=(d,s,w)=>{x.strokeStyle=s;x.lineWidth=w;x.beginPath();x.arc(X,X,r+d,PI-.16,PI*1.5+.16);x.stroke()};x.shadowColor='rgba(0,0,0,.7)';x.shadowBlur=8;line(0,'#14191b',12);x.shadowBlur=0;line(0,'#3a4447',9);line(3.4,'#87928f',1.1);line(-1,'#0c1011',2.6);line(-3.8,'#20282a',1);
  for(let i=0;i<n-1;i++){const a=PI+(at(i)+at(i+1))/2;x.save();x.translate(X+Math.cos(a)*r,X+Math.sin(a)*r);x.rotate(a);const g=x.createLinearGradient(-8,0,8,0);g.addColorStop(0,'#1b2224');g.addColorStop(.8,'#4c5759');g.addColorStop(1,'#8d9896');x.fillStyle='#07090a';x.fillRect(-10,-5,20,11);x.fillStyle=g;x.fillRect(-9,-5,18,9);x.restore()}},
 equip(i){if(!this.slots.includes(i)){this.slots[this.slots.length-1]=i;store.s.slots=this.slots.map(i=>WEAPONS[i].id);game.weapon=i;this.bar()}this.arm(i)},
 arm(i,silent){game.weapon=i;wheel.to(i,silent);document.querySelectorAll('.arm').forEach(b=>{const on=+b.dataset.w===i;b.setAttribute('aria-pressed',on);b.classList.toggle('say',on&&!silent)});clearTimeout(this.say);this.say=setTimeout(()=>document.querySelector('.arm.say')?.classList.remove('say'),1300)},
 time(t){game.time=t;if(t)this.lastT=t;sfx.pause(!t);document.querySelectorAll('#time [data-t]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.t===t))},
 mute(){const m=$('#mute'),on=m.getAttribute('aria-pressed')!=='true';m.setAttribute('aria-pressed',on);m.querySelector('.w').setAttribute('d',on?'m15.500 9.500 5 5M20.500 9.500l-5 5':'M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11');sfx.mute(on)},
 planet(){const p=univ.focus,S=info(univ.star);document.body.classList.toggle('void',!p);$('#pname').innerHTML=p?`${p.name}<small>${p.kind}</small>`:`${S.name}<small>${S.cls}</small>`;for(const q of univ.planets){q.btn?.setAttribute('aria-pressed',q===p);q.btn?.classList.toggle('dead',!!q.st.dead||q===p&&game.mode==='dead')}this.nav(true)},
 hit(){const r=$('#rDead');r.classList.remove('hit');void r.offsetWidth;r.classList.add('hit')},
 quiet(){const h=$('#hint');if(!this.q){this.q=1;setTimeout(()=>{h.style.opacity=0},2500)}},
 end(on){$('#end').classList.toggle('on',on);document.body.classList.toggle('over',on);if(!on)ui.pop();if(on)$('#end p').textContent=`${game.planet.name}已化為碎片，${fmt(game.total)}人無一倖存。`;if(on)ui.result()},
 cache:{},set(id,v){if(this.cache[id]!==v){this.cache[id]=v;$(id).textContent=v}},
 tick(rd){wheel.tick(rd);document.body.classList.toggle('mech',ship.mech);store.tick(rd);guide.tick();this.nav();this.marks();if(!univ.focus)return;const I=game.integrity;game.shown+=(game.alive-game.shown)*(1-Math.exp(-rd*(game.alive?7:16)));if(Math.abs(game.shown-game.alive)<1)game.shown=game.alive;
  const s=game.shown;this.set('#iv',I>=100?'100':I>0&&I<.1?'0.1':I.toFixed(1));this.set('#alive',fmt(s));this.set('#dead',fmt(game.total-s));
  this.set('#status',I<=0?'崩解':I<20?'核心失穩':I<50?'地殼龜裂':I<90?'受創':'穩定');
  gauge.draw(I);const c=I<50?'#ff7a45':'';if(this.bc!==c){this.bc=c;$('#status').style.color=c}}};

