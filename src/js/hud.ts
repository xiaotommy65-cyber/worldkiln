/* ───────────── HUD ───────────── */
import { $, CALM, PI, TAU, clamp } from './core';
import { game } from './state';
import { renderer } from './render';
import { store } from './store';
import { far, info, univ } from './universe';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { WEAPONS } from './weapons';
import { foes } from './foes';
import { fort } from './fort';
import { sfx } from './sound';
import { askRebuild } from './ruin';
import { slash } from './input';
import { instant, keys, trigger } from './keys';
import { gauge } from './gauge';
import { FAN, ui } from './ui';
import { guide } from './guide';
import { hush } from './hush';
import { bay } from './bay';
import { hand, pwa, stick, taps, wheel } from './touch';
import { course } from './course';
import { openDrone, openReplay } from './late';
import { trace } from './trace';

export const fmt = (n: number) =>
  n >= 1e8
    ? (n / 1e8).toFixed(3) + ' 億'
    : n >= 1e4
      ? (n / 1e4).toLocaleString('zh-TW', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' 萬'
      : Math.round(n).toLocaleString('zh-TW');
interface HudShape {
  [more: string]: any; // nav.ts 併進來的導航介面
  bc?: any;
  marks?: any;
  q?: any;
  fr?: any;
  initNav?: any;
  lastT: number;
  say: number;
  init(): void;
  thumb(P: any): Promise<void>;
  keys: string;
  key(k: any): any;
  bar(): void;
  arc(): any;
  fan(): void;
  arm(i: any, silent?: any): void;
  time(t: any): void;
  mute(): void;
  planet(): void;
  hit(): void;
  quiet(): void;
  end(on: any): void;
  cache: any;
  was: number;
  on: any;
  loss: number;
  rest: number;
  mem: Record<string, boolean>;
  flag(k: string, v: boolean): void;
  set(id: any, v: any): void;
  tick(rd: any): void;
  system?: any;
  nav?: any;
  tip?: any;
  jump?: any;
  slots?: any;
  hm?: any;
  dist?: any;
}
export const hud: HudShape = {
  lastT: 1,
  say: 0,
  init() {
    this.bar();
    ui.init();
    $('#bShot').onclick = () => openDrone();
    $('#bFilm').onclick = $('#reel').onclick = () => openReplay();
    foes.init();
    taps.init();
    keys.init();
    trigger.init();
    stick.init();
    pwa.init();
    $('#gskip').onclick = () => guide.done();
    $('#bNext').onclick = () => this.jump();
    // 再按一次暫停或 2x 就回到原本的速度（直向手機只放得下這兩顆）
    document.querySelectorAll<any>('#time [data-t]').forEach(
      b =>
        (b.onclick = () => {
          const t = +b.dataset.t;
          this.time(t !== game.time ? t : t ? 1 : this.lastT || 1);
        }),
    );
    $('#mute').onclick = () => this.mute();
    $('#again').onclick = $('#bAgain').onclick = () => askRebuild();
    this.initNav();
    instant('#bMech', () => ship.morph());
    instant('#bView', () => cockpit.next());
    instant('#bSlash', slash);
    wheel.init();
    hush.init();
    document.addEventListener('click', e => {
      sfx.unlock();
      if (e.detail) (e.target as any).closest('button')?.blur();
    });
    this.arm(
      Math.max(
        0,
        WEAPONS.findIndex(w => w.id === store.meta?.gun),
      ),
      true,
    ); // 接著用上次那把
    this.time(1);
  },
  // 剛烤完就呼叫：讀的是最後畫進去的那一層。不等顯示卡，資料到了才畫
  async thumb(P) {
    const c = P.btn?.firstChild;
    if (!c) return;
    const W = 512,
      H = 256,
      rd = (rt: any) => renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H, new Uint8Array(W * H * 4)),
      got = await Promise.all([rd(far.a), rd(far.b)]).catch(() => null);
    if (!got || P.btn?.firstChild !== c) return; // 顯示卡中斷，或已經離開這個恆星系
    const [a, b] = got,
      x = c.getContext('2d'),
      im = x.createImageData(92, 92);
    for (let v = 0; v < 92; v++)
      for (let u = 0; u < 92; u++) {
        const X = (u - 45.5) / (P.ring ? 34 : 44),
          Y = (45.5 - v) / (P.ring ? 34 : 44),
          r = X * X + Y * Y,
          q = (v * 92 + u) * 4;
        if (r > 1) continue;
        const Z = Math.sqrt(1 - r),
          w = (Math.atan2(Z, -X) / TAU + 1) % 1,
          j = Math.min(H - 1, ((1 - Math.acos(Y) / PI) * H) | 0),
          k = (j * W + ((w * W) | 0)) * 4,
          l = Math.max(0.05, X * 0.55 + Y * 0.4 + Z * 0.72),
          f = Math.pow(1 - Z, 3);
        for (let c = 0; c < 3; c++) {
          let s = Math.pow(a[k + c] / 255, 2) * 1.9 * l + P.atm[c] * f * 0.8 * l;
          if (P.lava) s += [1.3, 0.32, 0.05][c] * Math.pow(b[k + 1] / 255, 1.5);
          im.data[q + c] = Math.pow(Math.min(1, s), 1 / 2.2) * 255;
        }
        im.data[q + 3] = 255 * clamp((1 - Math.sqrt(r)) * 44, 0, 1);
      }
    x.putImageData(im, 0, 0);
    if (P.ring) {
      x.strokeStyle = 'rgba(190,222,235,.85)';
      x.lineWidth = 5;
      x.beginPath();
      x.ellipse(46, 46, 43, 11, -0.3, -0.25, PI + 0.25);
      x.stroke();
    }
    ui.keep(P, c);
  },
  // 武器列：全部武器都掛在上面，順序就是配方表的順序；數字鍵 1–9、0、−、=、[、]、;、\ 對應前 16 格
  keys: "1234567890-=[];\\'",
  key(k) {
    return (this.keys[k] || '').replace('-', '−');
  },
  bar() {
    this.slots = WEAPONS.map((_, i) => i);
    $('#arms').innerHTML =
      this.slots
        .map((i: number, k: any) => {
          const w = WEAPONS[i],
            n = this.key(k);
          return `<button class="arm" data-w="${i}" aria-label="${w.name}${n ? `（${n}）` : ''}" aria-pressed="${i === game.weapon}"><img alt="" ${bay.src(w.id)}><kbd>${n}</kbd><em>${w.name}</em><small>${w.desc}</small></button>`;
        })
        .join('') +
      `<button id="bArms" aria-label="武器庫（B）"><svg viewBox="0 0 24 24"><path d="M3 20.500h18M4.500 16h15M7 20V8.500L8.500 4 10 8.500V20M14 20V8.500L15.500 4 17 8.500V20"/></svg><kbd>B</kbd></button>`;
    document.querySelectorAll<any>('.arm').forEach(
      b =>
        (b.onclick = () => {
          // 點手上這把＝換回上一把，兩把之間來回切
          const i = +b.dataset.w;
          this.arm(i === game.weapon && FAN.matches ? (this.prev ?? i) : i);
        }),
    );
    $('#bArms').onclick = () => ui.open('arms');
    this.arc();
  },
  /* 武器掛在一條與星球同心的弧形滑軌上：每格離右緣的距離由弧線決定，滑軌與夾座畫在 #rail。
    格距依視窗高度算，要讓開右下的航行鍵；矮到圖示會太小時才改成兩欄。夾座上的刻痕是分類：一道光束、兩道投射、三道特裝 */
  arc() {
    if (FAN.matches) return this.fan();
    const A = $('#arms'),
      E = [...document.querySelectorAll<any>('.arm')],
      n = E.length;
    if (!n) return;
    const H = innerHeight / ui.z,
      W = innerWidth / ui.z,
      top = 16,
      low = matchMedia('(hover:hover) and (pointer:fine)').matches ? 82 : 148,
      room = H - top - low,
      two = room / (n + 1.15) < 36,
      row = two ? Math.ceil(n / 2) : n,
      st = Math.min(two ? 52 : 54, room / (row + 1.15)),
      mid = top + room / 2,
      R = Math.max(H * 0.8, W * 0.5),
      y0 = mid - ((row + 1.15) * st) / 2 + st / 2,
      off = (y: number) => (two ? 0 : R - Math.sqrt(Math.max(0, R * R - (y - H / 2) ** 2)));
    A.classList.toggle('two', two);
    A.style.setProperty('--at', mid.toFixed(1) + 'px');
    A.style.setProperty('--gh', st.toFixed(1) + 'px');
    E.forEach((e, i) => e.style.setProperty('--o', off(y0 + i * st).toFixed(1) + 'px'));
    $('#bArms').style.setProperty('--o', off(y0 + (row + 0.15) * st).toFixed(1) + 'px');
    const c = $('#rail'),
      h = row * st + 44,
      w = 150,
      dp = Math.min(devicePixelRatio || 1, 2) * ui.z,
      t0 = y0 - st / 2 - 22;
    c.style.display = '';
    c.width = w * dp;
    c.height = h * dp;
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    c.style.top = t0 + 'px';
    c.style.marginTop = 0;
    const x = c.getContext('2d');
    x.scale(dp, dp);
    const P = (y: number) => [w - off(y) - 5, y - t0],
      line = (dx: number, s: string, lw: number) => {
        x.strokeStyle = s;
        x.lineWidth = lw;
        x.beginPath();
        for (let y = 8; y <= h - 8; y += 6) {
          const [a, b] = P(y + t0);
          x.lineTo(a + dx, b);
        }
        x.stroke();
      };
    x.shadowColor = 'rgba(0,0,0,.7)';
    x.shadowBlur = 8;
    line(0, '#14191b', 10);
    x.shadowBlur = 0;
    line(0, '#3a4447', 8);
    line(-2.6, '#87928f', 1.1);
    line(1.2, '#0c1011', 2.4);
    line(3.3, '#20282a', 1);
    for (let i = 0; i < row; i++) {
      const y = y0 + i * st,
        [a, b] = P(y),
        s = two ? 0 : (y - H / 2) / R,
        m = two ? 0 : { 光束: 1, 投射: 2, 特裝: 3 }[WEAPONS[this.slots[i]].kind] || 0;
      x.save();
      x.translate(a, b);
      x.rotate(s);
      const g = x.createLinearGradient(0, -9, 0, 9);
      g.addColorStop(0, '#8d9896');
      g.addColorStop(0.2, '#4c5759');
      g.addColorStop(1, '#1b2224');
      x.fillStyle = '#07090a';
      x.fillRect(-9, -9, 17, 20);
      x.fillStyle = g;
      x.fillRect(-9, -10, 17, 19);
      if (m)
        for (let k = 0; k < m; k++) {
          const v = (k - (m - 1) / 2) * 5;
          x.fillStyle = '#07090a';
          x.fillRect(-6, v - 1.6, 10, 2.4);
          x.fillStyle = '#c9d0ca';
          x.fillRect(-6, v + 0.8, 10, 0.8);
        }
      else {
        x.fillStyle = '#0c1011';
        x.beginPath();
        x.arc(-1, 0, 2.6, 0, TAU);
        x.fill();
        x.strokeStyle = '#9aa5a2';
        x.lineWidth = 0.8;
        x.beginPath();
        x.arc(-1, 0, 2.6, 0.3, 2.6);
        x.stroke();
      }
      x.restore();
    }
  },
  // 手機：武器排成以右下角為圓心的轉輪（位置由 wheel 每幀計算），武器庫鍵固定在弧的左下端
  fan() {
    const B = $('#bArms'),
      n = 6,
      r = (this.fr = 174),
      o = 36,
      c = $('#rail'),
      S = r + o + 16,
      dp = Math.min(devicePixelRatio || 1, 2);
    if (!B) return;
    const at = (i: number) => ((i / (n - 1)) * PI) / 2;
    B.style.setProperty('--ax', o + r + 'px');
    B.style.setProperty('--ay', o + 'px');
    wheel.lay(true);
    c.style.display = c.style.top = '';
    c.style.marginTop = 0;
    c.width = c.height = S * dp;
    c.style.width = c.style.height = S + 'px';
    const x = c.getContext('2d');
    x.scale(dp, dp);
    const X = S - o,
      line = (d: number, s: string, w: number) => {
        x.strokeStyle = s;
        x.lineWidth = w;
        x.beginPath();
        x.arc(X, X, r + d, PI - 0.16, PI * 1.5 + 0.16);
        x.stroke();
      };
    x.shadowColor = 'rgba(0,0,0,.7)';
    x.shadowBlur = 8;
    line(0, '#14191b', 12);
    x.shadowBlur = 0;
    line(0, '#3a4447', 9);
    line(3.4, '#87928f', 1.1);
    line(-1, '#0c1011', 2.6);
    line(-3.8, '#20282a', 1);
    for (let i = 0; i < n - 1; i++) {
      const a = PI + (at(i) + at(i + 1)) / 2;
      x.save();
      x.translate(X + Math.cos(a) * r, X + Math.sin(a) * r);
      x.rotate(a);
      const g = x.createLinearGradient(-8, 0, 8, 0);
      g.addColorStop(0, '#1b2224');
      g.addColorStop(0.8, '#4c5759');
      g.addColorStop(1, '#8d9896');
      x.fillStyle = '#07090a';
      x.fillRect(-10, -5, 20, 11);
      x.fillStyle = g;
      x.fillRect(-9, -5, 18, 9);
      x.restore();
    }
  },
  arm(i, silent?) {
    if (i !== game.weapon) this.prev = game.weapon;
    game.weapon = i;
    if (hand.burn) hand.cool();
    wheel.to(i, silent);
    document.querySelectorAll<any>('.arm').forEach(b => {
      const on = +b.dataset.w === i;
      b.setAttribute('aria-pressed', on);
      b.classList.toggle('say', on && !silent);
    });
    clearTimeout(this.say);
    this.say = setTimeout(() => document.querySelector('.arm.say')?.classList.remove('say'), 1300);
  },
  time(t) {
    game.time = t;
    if (t) this.lastT = t;
    sfx.pause(!t);
    document.querySelectorAll<any>('#time [data-t]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.t === t));
  },
  mute() {
    const m = $('#mute'),
      on = m.getAttribute('aria-pressed') !== 'true';
    m.setAttribute('aria-pressed', on);
    m.querySelector('.w').setAttribute(
      'd',
      on ? 'm15.500 9.500 5 5M20.500 9.500l-5 5' : 'M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
    );
    sfx.mute(on);
  },
  planet() {
    const p = univ.focus,
      S = info(univ.star);
    document.body.classList.toggle('void', !p);
    $('#pname').innerHTML = p
      ? `${p.name}<small>${fort.held(p) ? `<u>${p.kind}　</u>聯邦駐軍` : p.kind}</small>`
      : `${S.name}<small>${S.cls}</small>`;
    for (const q of univ.planets) {
      q.btn?.setAttribute('aria-pressed', q === p);
      if (q.btn) {
        q.btn.classList.toggle('fort', fort.held(q));
        q.btn.querySelector('small').textContent =
          (course.gone(q) ? '已毀滅' : q.kind) + (fort.note(q) && '　' + fort.note(q));
      }
      q.btn?.classList.toggle('dead', course.gone(q));
    }
    // 手機上星球排不下時，把眼前這顆捲到看得到的地方
    const b = p?.btn,
      set = b?.parentElement;
    set?.classList.toggle('more', set.scrollWidth > set.clientWidth + 2);
    if (set && set.scrollWidth > set.clientWidth) set.scrollLeft = b.offsetLeft - (set.clientWidth - b.offsetWidth) / 2;
    this.nav(true);
  },
  hit() {
    // 不用重掛 class 的方式：那要逼瀏覽器當場重排，正好卡在爆炸那一幀
    if (!CALM) $('#dead').animate([{ transform: 'scale(1.12)', color: '#fff' }, {}], 250);
  },
  quiet() {
    const h = $('#hint');
    if (!this.q) {
      this.q = 1;
      setTimeout(() => {
        h.style.opacity = 0;
      }, 2500);
    }
  },
  end(on) {
    $('#end').classList.toggle('on', on);
    document.body.classList.toggle('over', on);
    if (!on) ui.pop();
    if (on) {
      const t = course.goal(),
        n = course.left(univ.star);
      $('#end p').textContent =
        `${game.planet.name}已化為碎片，${fmt(game.total)}人無一倖存。` +
        (n
          ? `${info(univ.star).name}還剩 ${n} 顆。`
          : `${info(univ.star).name}已經全部清空，你的版圖有 ${trace.scan().clear.length} 個星系。`);
      $('#bNext span:last-child').textContent = t ? '前往' + course.name(t) : '前往下一站';
    }
    if (on) ui.result();
  },
  cache: {},
  was: 100,
  on: null,
  loss: 0,
  rest: 0,
  mem: {},
  flag(k, v) {
    if (this.mem[k] !== v) document.body.classList.toggle(k, (this.mem[k] = v));
  },
  set(id, v) {
    if (this.cache[id] !== v) {
      this.cache[id] = v;
      $(id).textContent = v;
    }
  },
  tick(rd) {
    wheel.tick(rd);
    trigger.tick(rd);
    document.body.classList.toggle('mech', ship.mech);
    // 直向的座艙儀表會被「鎖定」蓋住，所以要知道現在是不是坐在艙裡（頭盔沒有那三個錶）
    this.flag('cabin', cockpit.on && cockpit.kind !== 2);
    hush.tick(rd);
    store.tick(rd);
    this.nav();
    this.marks();
    if (!univ.focus) return;
    const I = game.integrity;
    game.shown += (game.alive - game.shown) * (1 - Math.exp(-rd * (game.alive ? 7 : 16)));
    if (Math.abs(game.shown - game.alive) < 1) game.shown = game.alive;
    const s = game.shown;
    // 完好的星球沒有東西可以重建，也還沒有死人：這兩樣打了才出現
    this.flag('pure', I > 99.95 && game.mode === 'play' && s >= game.total);
    // 這一下（或這一陣）打掉多少：錶上留一段餘光，字的位置暫時換成扣掉的量，停手後再收
    if (I < this.was - 1e-4 && game.planet === this.on) {
      this.loss += this.was - I;
      this.rest = 1.2;
    } else if (I > this.was + 0.5 || game.planet !== this.on) this.loss = this.rest = 0;
    this.was = I;
    this.on = game.planet;
    this.rest = Math.max(0, this.rest - rd);
    if (!this.rest) this.loss = Math.abs(this.loss) < 0.05 ? 0 : this.loss * Math.exp(-rd * 7);
    const cut = this.rest > 0 && this.loss >= 0.1 && I > 0;
    this.set('#iv', I >= 100 ? '100' : I > 0 && I < 0.1 ? '0.1' : I.toFixed(1));
    this.set('#alive', fmt(s));
    this.set('#dead', fmt(game.total - s));
    this.set(
      '#status',
      cut
        ? `−${this.loss.toFixed(1)}`
        : I <= 0
          ? '崩解'
          : I < 20
            ? '核心失穩'
            : I < 50
              ? '地殼龜裂'
              : I < 90
                ? '受創'
                : '穩定',
    );
    this.flag('cut', cut);
    gauge.draw(I, CALM ? I : I + this.loss);
    const c = I < 50 ? '#ff7a45' : '';
    if (this.bc !== c) {
      this.bc = c;
      $('#status').style.color = c;
    }
  },
};
