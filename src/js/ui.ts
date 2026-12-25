/* ───────────── 選單、武器庫、圖鑑、設定、教學、開始畫面 ───────────── */
import { $, CALM, KNOBS, PI, PLANETS, Q, TUNE, clamp, gfxPref, lerp, rnd, saveTune, sstep } from './core';
import { game } from './state';
import { camera, orbit } from './render';
import { scars } from './planet';
import { FEATS, store } from './store';
import { CLS, ODD, info, rig, tint, univ } from './universe';
import { CLASS_IDS, ODD_IDS } from '../sim/index';
import { backup } from './backup';
import { WEAPONS } from './weapons';
import { foes } from './foes';
import { sfx } from './sound';
import { input } from './input';
import { lance } from './lance';
import { bus } from './bus';
import { late, lateFill, lateSrc, openTuner } from './late';
import { kit } from './kit';
import { crew } from './crew';
import { buzz } from './haptics';
import { fmt, hud } from './hud';
import { bay } from './bay';
import { map } from './map';
import { pace } from './loop';
import { pwa } from './touch';
import { back } from './back';
import { course } from './course';
import { keys } from './keys';
import { skin as forge } from './forge';

export const SMALL = matchMedia('(max-width:760px),(max-height:480px)'),
  LOW = matchMedia('(max-height:480px) and (orientation:landscape)'),
  TALL = matchMedia('(max-width:760px) and (orientation:portrait)'),
  FAN = matchMedia('(max-height:480px) and (orientation:landscape),(max-width:760px) and (orientation:portrait)');
const clockText = (t: number) => {
  t = Math.round(t);
  const h = (t / 3600) | 0,
    m = ((t / 60) % 60) | 0,
    s = t % 60;
  return h ? `${h} 小時 ${m} 分` : m ? `${m} 分 ${s} 秒` : `${s} 秒`;
};
/** 開關：左邊是名稱，右邊是推桿和「開／關」 */
export const flip = (id: string, name: string, on: any) => {
  const b = $(id);
  b.setAttribute('aria-pressed', !!on);
  b.innerHTML = `<span>${name}</span><i></i><em aria-hidden="true">${on ? '開' : '關'}</em>`;
};
// 段落名：目前看到哪一段就亮哪一個。剛點過的一直亮著，直到自己捲動（最後幾段太短，捲不到最上面）
let pin = -1;
const spot = () => {
  const J = $('#jumps'),
    B = $('#sbody'),
    H = [...document.querySelectorAll<any>(`#t-${ui.tab}-p [data-j]`)].filter(h => h.offsetParent),
    y = J.getBoundingClientRect().bottom + 60 * ui.z;
  let k = 0;
  H.forEach((h, i) => {
    if (h.getBoundingClientRect().top < y) k = i;
  });
  if (B.scrollTop > 0 && B.scrollTop + B.clientHeight >= B.scrollHeight - 2) k = H.length - 1;
  if (pin >= 0) k = pin;
  [...J.children].forEach((b, i) => b.setAttribute('aria-current', String(i === k)));
};
/* 介面音：短促的金屬輕敲。開選單時遊戲音訊會暫停，所以自己用一個音訊環境 */
export const chime = {
  c: null as any,
  s: null as any,
  t: 0,
  // 有錄音就播錄音，沒有就敲合成音（f 是 0 代表沒錄音時不出聲）。
  // 一個動作只留一聲：按鈕打開選單時，開門聲會蓋過按鍵聲
  cue(name: string, gain = 0.5, f = 1, g = 0.05, rate = 1) {
    const b = sfx.source[name] === 'file' && sfx.buffers[name];
    if (!b || !(b instanceof AudioBuffer)) return f && this.play(f, g);
    if (sfx.muted || !sfx.ctx) return;
    try {
      const c = (this.c ||= new AudioContext()),
        s = c.createBufferSource(),
        v = c.createGain(),
        now = performance.now();
      if (now - this.t < 80) this.s?.stop();
      this.t = now;
      this.s = s;
      this.last = name;
      s.buffer = b;
      s.playbackRate.value = rate;
      v.gain.value = gain * Math.min(1, TUNE.vol as any);
      s.connect(v).connect(c.destination);
      s.start();
    } catch {}
  },
  last: '',
  /** 一下很短的敲擊，從 a 赫茲滑到 b。錄音的按鍵聲要 12 毫秒才到最響、又幾乎沒有低頻，靠它補上「到底」的那一下 */
  knock(a: number, b: number, d: number, g: number) {
    if (sfx.muted || !sfx.ctx) return;
    try {
      const c = (this.c ||= new AudioContext()),
        t = c.currentTime,
        o = c.createOscillator(),
        v = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(a, t);
      o.frequency.exponentialRampToValueAtTime(b, t + d);
      v.gain.setValueAtTime(g * Math.min(1, TUNE.vol as any), t);
      v.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(v).connect(c.destination);
      o.start(t);
      o.stop(t + d);
    } catch {}
  },
  play(f = 1, g = 0.05) {
    if (sfx.muted || !sfx.ctx) return;
    try {
      const c = (this.c ||= new AudioContext()),
        t = c.currentTime;
      for (const [k, a, d] of [
        [1240, 1, 0.05],
        [2710, 0.5, 0.035],
        [410, 0.7, 0.07],
      ]) {
        const o = c.createOscillator(),
          v = c.createGain();
        o.frequency.value = k * f;
        v.gain.setValueAtTime(g * a * Math.min(1, TUNE.vol as any), t);
        v.gain.exponentialRampToValueAtTime(1e-4, t + d);
        o.connect(v).connect(c.destination);
        o.start(t);
        o.stop(t + d);
      }
    } catch {}
  },
  seal() {
    this.cue('ui_feat', 0.6, 0.5, 0.16);
  },
};
// 臂章轉成圖片並快取：瀏覽器只需描繪一次，捲動時不必重算上千條繡線。
// 在背景執行緒繡，繡好才補上圖片；戰鬥中跳出成就時畫面才不會頓。背景不能用就一格畫面繡一枚
const seals: Record<string, string> = {},
  stitch = {
    w: null as Worker | false | null,
    n: 0,
    draw: null as ReturnType<typeof import('./patches').sewing> | null,
    make: (k: string) => (seals[k] ||= (stitch.draw ||= late.patches.now!.sewing())(k.slice(0, -1), k.endsWith('1'))),
    async ask(k: string) {
      const m = await late.patches.load().catch(() => null);
      if (!m) return;
      this.w ??=
        crew(
          `const draw=(${m.sewing})();onmessage=e=>postMessage([e.data,draw(e.data.slice(0,-1),e.data.endsWith('1'))])`,
          ([k, src]) => {
            seals[k] = src;
            document.querySelectorAll<HTMLImageElement>(`img[data-late="seal:${k}"]`).forEach(e => {
              e.src = src;
              delete e.dataset.late;
            });
            // 都繡完就收掉，不佔記憶體
            if (--this.n || !this.w) return;
            this.w.terminate();
            this.w = null;
          },
          () => {
            this.w = false;
            lateFill('seal', this.make);
          },
        ) || false;
      if (!this.w) return lateFill('seal', this.make);
      this.n++;
      this.w.postMessage(k);
    },
  },
  sealOf = (f: { id: string }, on: number) => {
    const k = f.id + (on ? 1 : 0);
    if (!seals[k]) stitch.ask(k);
    return `<img class="patch" alt="" ${lateSrc('seal', k, seals[k])}>`;
  },
  big = (v: string, u: string) => `${v}<em>${u}</em>`;
interface UiShape {
  busy?: any;
  fresh?: any;
  sh?: any;
  g?: any;
  wk?: any;
  wy?: any;
  wx?: any;
  t0?: any;
  el?: any;
  on: boolean;
  title: boolean;
  tab: string;
  z: number;
  lift: number;
  fit(): void;
  safe(): any;
  look: number;
  init(): void;
  open(tab: any): any;
  pace(): void;
  close(): void;
  show(tab: any): void;
  port(): void;
  skin(): void;
  pics: HTMLImageElement[];
  worn: Promise<void>;
  side(a: any, b: any, c?: string): void;
  here(): void;
  view(cam: any, rd: any): void;
  arms(): void;
  last: string;
  jumps(): void;
  codex(): void;
  keep(P: any, c: any): void;
  foes(): void;
  drag(): void;
  pct(i: any): void;
  set(): void;
  q: any[];
  held: number;
  feat(f: any): void;
  pop(): void;
  result(): void;
  enter(): void;
  start(): void;
  wr?: any;
}
export const ui: UiShape = {
  on: false,
  pics: [],
  worn: Promise.resolve(),
  title: false,
  tab: 'arms',
  last: 'codex', // 選單鈕打開上次看的那一頁；武器庫有自己的鍵，不算
  z: 1,
  lift: 0,
  // 大螢幕把整套介面等比放大（--z），版面仍以約 1280×720 的邏輯尺寸計算
  fit() {
    this.z = clamp(Math.min(innerHeight / 760, innerWidth / 1330), 1, 2.5);
    const root = document.documentElement;
    root.style.setProperty('--z', String(this.z));
    // 畫面和螢幕一樣高，狀態列就只能蓋在遊戲上；iPhone 回報的安全區是準的，不用補
    root.classList.toggle('flush', /Android/.test(navigator.userAgent) && innerHeight >= screen.height - 1);
  },
  safe() {
    const s = getComputedStyle($('#safe')),
      f = (k: string) => parseFloat((s as any)['padding' + k]) / this.z || 0;
    return { l: f('Left'), r: f('Right'), t: f('Top'), b: f('Bottom') };
  },
  look: 0,
  init() {
    this.el = $('#sheet');
    this.skin();
    document.querySelectorAll<any>('#tabs [data-tab]').forEach(b => (b.onclick = () => this.show(b.dataset.tab)));
    $('#sx').onclick = () => this.close();
    $('#bMenu').onclick = () => this.open(this.last);
    $('#sbody').addEventListener('scroll', () => spot(), { passive: true });
    for (const t of ['wheel', 'touchmove']) $('#sbody').addEventListener(t, () => (pin = -1), { passive: true });
    this.el.addEventListener('click', (e: any) => {
      if (e.target === this.el) this.close();
    });
    this.el.addEventListener('cancel', (e: any) => {
      if (e.target !== this.el) return; // 選檔視窗按取消也會送出 cancel
      e.preventDefault();
      this.close();
    });
    backup.init();
    $('#tabs').addEventListener('keydown', (e: any) => {
      const d = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 } as any)[e.key];
      if (!d) return;
      e.preventDefault();
      const T = ['arms', 'codex', 'set'];
      this.show(T[(T.indexOf(this.tab) + d + 3) % 3]);
      $(`#tabs [data-tab=${this.tab}]`).focus();
    });
    $('#bTune').addEventListener('click', () => this.close());
    $('#bGuide').onclick = () => {
      this.close();
      if (this.title) this.start();
      guide.begin();
    };
    let sure = 0;
    $('#bWipe').onclick = async (e: any) => {
      const b = e.target;
      if (!sure) {
        sure = 1;
        b.textContent = '確定清除？再按一次';
        setTimeout(() => {
          sure = 0;
          b.textContent = '清除所有進度';
        }, 4000);
        return;
      }
      await store.wipe();
      location.reload();
    };
    {
      const b = $('#bFoes');
      b.onclick = () => {
        foes.set(!store.s.foes);
        this.foes();
      };
      this.foes();
    }
    for (const b of document.querySelectorAll<any>('#gfx button')) {
      b.setAttribute('aria-pressed', b.dataset.q === gfxPref);
      b.onclick = () => {
        if (b.dataset.q === gfxPref) return;
        try {
          localStorage.setItem('worldkiln.gfx', b.dataset.q);
        } catch {}
        store.save();
        sessionSet('go');
        if (Q.has('q')) {
          const u = new URL(location.href);
          u.searchParams.delete('q');
          location.replace(u);
        } else location.reload();
      };
    }
    for (const b of document.querySelectorAll<any>('#pace button'))
      b.onclick = () => {
        pace.set(b.dataset.f);
        this.pace();
      };
    this.pace();
    const bar = (id: string) => {
        const k = KNOBS.find(k => k[1] === id);
        return `<label for="s-${id}"><span>${k![2]}</span><input id="s-${id}" type="range" min="${k![4]}" max="${k![5]}" step=".05"><output for="s-${id}"></output></label>`;
      },
      put = (i: any) => {
        TUNE[i.id.slice(2)] = +i.value;
        this.pct(i);
        saveTune();
      };
    for (const v of document.querySelectorAll<any>('.vols')) {
      v.innerHTML = v.dataset.k.split(' ').map(bar).join('');
      v.addEventListener('input', (e: any) => put(e.target));
      // 捲動頁面時手指剛好落在滑桿上，瀏覽器會先把滑桿移過去才開始捲：捲起來就還原
      let was = '';
      v.addEventListener('pointerdown', (e: any) => (was = e.target.value ?? ''), true);
      v.addEventListener('pointercancel', (e: any) => {
        if (!was || e.target.value === undefined) return;
        e.target.value = was;
        put(e.target);
      });
    }
    $('#bDrag').onclick = () => {
      store.s.inv = store.s.inv ? 0 : 1;
      store.mark = '';
      this.drag();
    };
    for (const [id, k] of [
      ['#bSpace', 'space'],
      ['#bRadio', 'radio'],
      ['#bOrb', 'orbits'],
      ['#bBuzz', 'buzz'],
      ['#bPoke', 'poke'],
    ] as const)
      $(id).onclick = () => {
        store.s[k] = store.s[k] ? 0 : 1;
        store.mark = '';
        this.drag();
        if (k === 'buzz') buzz(24);
      };
    $('#bBuzz').hidden = !('vibrate' in navigator);
    $('#bTune').onclick = () => openTuner();
    $('#bLab').onclick = () => {
      store.save();
      sessionSet('bench');
      if (sessionHas('bench')) return location.reload();
      // 不准記東西的瀏覽器帶不過重新載入：就地測，之後都不存檔，按「結束」才重新載入
      store.off = true;
      this.close();
      if (this.title) this.start();
      openTuner().then(() => {
        late.tuner.now!.tuner.open(false);
        late.tuner.now!.bench.auto(Promise.resolve());
      });
    };
    $('#bTune').setAttribute(
      'aria-pressed',
      KNOBS.some(k => TUNE[k[1]] !== k[3]),
    );
    this.drag();
    for (const m of [SMALL, FAN])
      m.addEventListener('change', () => {
        forge();
        hud.bar();
      });
    addEventListener('resize', () => {
      if (this.on) this.port();
    });
    document.addEventListener(
      'click',
      e => {
        const b = (e.target as any).closest('button');
        if (!b || keys.heard.delete(b)) return; // 遊戲中的按鍵在按下時就響過了
        const k =
          b.id === 'sx' || b.id === 'mx'
            ? 'cancel'
            : b.id === 'go' || b.id === 'mgo'
              ? 'confirm'
              : b.hasAttribute('aria-pressed') || b.hasAttribute('aria-selected')
                ? 'toggle'
                : 'click';
        chime.cue('ui_' + k, { confirm: 1, toggle: 1.5, cancel: 0.5, click: 0.5 }[k], rnd(0.94, 1.06));
      },
      true,
    );
    // 滑鼠移到選單的按鈕上：很輕的一聲，沒有錄音時不出聲
    this.el.addEventListener('pointerover', (e: any) => {
      const b = (e.target as any).closest('button');
      if (e.pointerType === 'mouse' && b && !b.contains(e.relatedTarget as any)) chime.cue('ui_hover', 0.6, 0);
    });
    $('#go').onclick = () => {
      pwa.enter();
      this.start();
    };
    $('#gNew').onclick = async (e: any) => {
      const b = e.currentTarget;
      if (!b.dataset.sure) {
        b.dataset.sure = 1;
        b.textContent = '會清除進度，再按一次';
        chime.cue('ui_error', 0.4, 0);
        setTimeout(() => {
          delete b.dataset.sure;
          b.textContent = '新的開始';
        }, 4000);
        return;
      }
      await store.wipe();
      sessionSet('go');
      location.reload();
    };
    $('#gCodex').onclick = () => this.open('codex');
    $('#gSet').onclick = () => this.open('set');
  },
  open(tab) {
    if (this.on || map.on || (rig.mode === 'warp' && tab === 'arms' && !univ.focus)) return this.on && this.show(tab);
    this.on = true;
    chime.cue('ui_panel_open', 0.5, 0);
    this.t0 = game.time;
    if (lance.on) lance.cancel(); // 開選單是中斷，不是放手擲槍
    input.down = false;
    input.keys = {};
    if (!this.title) hud.time(0);
    $('#tune').hidden = true;
    this.show(tab);
    document.body.classList.add('menu');
    this.el.showModal();
    this.port();
    this.jumps(); // 打開之後才量得到標題
    $(`#tabs [data-tab=${tab}]`).focus();
  },
  pace() {
    for (const b of document.querySelectorAll<any>('#pace button'))
      b.setAttribute('aria-pressed', b.dataset.f === pace.pref);
    $('#pace small').textContent = `最順，目前 ${pace.hz}`;
  },
  close() {
    if (!this.on) return;
    this.on = false;
    chime.cue('ui_panel_close', 0.5, 0);
    document.body.classList.remove('menu');
    this.el.close();
    if (!this.title && this.t0) hud.time(this.t0);
  },
  show(tab) {
    this.tab = document.body.dataset.tab = tab;
    if (tab !== 'arms') this.last = tab;
    $('#sx span').textContent = this.title ? '回到開始畫面' : '回到遊戲';
    document.querySelectorAll<any>('#tabs [data-tab]').forEach(b => {
      const s = b.dataset.tab === tab;
      b.setAttribute('aria-selected', s);
      b.tabIndex = s ? 0 : -1;
      $('#t-' + b.dataset.tab + '-p').hidden = !s;
    });
    (this as any)[tab]();
    $('#sbody').scrollTop = 0;
    this.jumps();
  },
  // 長的頁面在最上面放一排段落名，點了直接跳過去。段落就是帶 data-j 的標題
  jumps() {
    const J = $('#jumps'),
      H = [...document.querySelectorAll<any>(`#t-${this.tab}-p [data-j]`)].filter(h => h.offsetParent);
    pin = -1;
    J.hidden = H.length < 2;
    J.innerHTML = H.map(h => `<button>${h.dataset.j}</button>`).join('');
    [...J.children].forEach((b: any, i) => {
      b.onclick = () => {
        const B = $('#sbody');
        pin = i;
        spot();
        B.scrollTo({
          top: i
            ? B.scrollTop + (H[i].getBoundingClientRect().top - J.getBoundingClientRect().bottom) / this.z - 12
            : 0,
          behavior: CALM ? 'auto' : 'smooth',
        });
      };
    });
    spot();
  },
  // 舷窗：窗的位置與大小、艙壁材質，以及窗框上的完整度刻度（橘色＝低於一半）
  port() {
    const z = this.z,
      W = innerWidth / z,
      H = innerHeight / z,
      S = $('#slab').style,
      low = H <= 480,
      tall = W <= 760 && H > W,
      sf = this.safe(),
      r = (this.wr = tall ? 0 : low ? H * 0.42 : Math.min(H * 0.3, W * 0.18)),
      x = (this.wx = low ? W - r * 0.74 : W - r * 1.24 - 14),
      y = (this.wy = low ? H * 0.5 : r * 1.24 + 8);
    S.setProperty('--wr', r + 'px');
    S.setProperty('--wx', x + 'px');
    S.setProperty('--wy', y + 'px');
    S.setProperty('--wc', (low ? W - x + r * 1.24 + 6 : r * 2.48 + 40) + 'px');
    const p = univ.focus,
      hurt = p ? (game.mode === 'dead' ? 1 : sstep(65, 8, game.integrity)) : 0,
      lit = (p ? p.atm : [0.7, 0.75, 0.8]).map((v: number, i: any) => lerp(v, [1, 0.3, 0.1][i], hurt)),
      key = [W, H, sf.l, sf.t, p?.name, Math.round(hurt * 5)].join(),
      dp = Math.min(devicePixelRatio || 1, 2, 3000 / innerWidth) * z,
      c = $('#wall'),
      h = tall ? H - 20 - sf.t : H; // 20 與 #slab 的 top 一致
    if (key !== this.wk) {
      this.wk = key;
      this.g = kit.wall(c, {
        w: W,
        h,
        dp,
        wx: x,
        wy: y,
        wr: r,
        cols: tall ? [] : low ? [136 + Math.round(sf.l)] : W <= 1000 ? [168] : [216, Math.round(x - r * 1.24 - 22)],
        light: lit,
        horizon: tall,
        head: 112,
        foot: 76 + sf.b, // 放得下最底下的返回鍵
      });
      S.setProperty('--wo', (this.g.outerR || 0) + 'px');
    }
    if (tall) return;
    const g = this.g,
      I = p ? (game.mode === 'dead' ? 0 : game.integrity) : 0;
    let on = '',
      off = '';
    for (let i = 0; i < 120; i++) {
      const a = (i / 60) * PI,
        l = g.gaugeW * (i % 10 ? 0.36 : 0.6),
        cx = Math.sin(a),
        cy = -Math.cos(a),
        q = g.gaugeR,
        d = `M${(x + cx * (q - l)).toFixed(1)} ${(y + cy * (q - l)).toFixed(1)}L${(x + cx * (q + l)).toFixed(1)} ${(y + cy * (q + l)).toFixed(1)}`;
      if (i < I * 1.2) on += d;
      else off += d;
    }
    $('#dial').innerHTML =
      `<path d="${off}" stroke="rgba(200,214,211,.2)" stroke-width="2.200" stroke-linecap="butt"/><path d="${on}" stroke="${I < 50 ? 'var(--fire)' : '#eef4f2'}" stroke-width="2.600" stroke-linecap="butt"/>`;
  },
  /* 把材質畫成圖片，交給 CSS 變數。
     變數裡只放短短的 blob 網址：直接放圖片內容的話共兩百萬字，每個用到的按鈕換樣式時瀏覽器都要整串重讀，
     選單打開、星球崩解時會頓好幾幀。圖先解碼好、留著不放（pics），第一次出現才不會閃 */
  skin() {
    const jobs: Promise<[string, string]>[] = [],
      v = (k: string, w: number, h: number, f: any) => {
        const c = document.createElement('canvas');
        f(c, { w, h, dp: 2 });
        jobs.push(
          new Promise<Blob | null>(r => c.toBlob(r)).then(async b => {
            if (!b) return [k, c.toDataURL()];
            const i = new Image();
            i.src = URL.createObjectURL(b);
            this.pics.push(i);
            await i.decode().catch(() => {});
            return [k, i.src];
          }),
        );
      },
      b =
        (tone: string, state = 'up') =>
        (c: any, o: any) =>
          kit.button(c, { ...o, tone, state });
    forge();
    v('--kw', 340, 56, b('white'));
    v('--kf', 340, 56, b('fire'));
    v('--kd', 340, 56, b('dark'));
    v('--ks', 340, 56, kit.slot);
    const sq = (tone: string) => (c: any, o: any) => {
      const t = document.createElement('canvas');
      kit.button(t, { w: 260, h: o.h, dp: 2, tone, state: 'up' });
      c.width = o.w * 2;
      c.height = o.h * 2;
      const x = c.getContext('2d');
      x.drawImage(t, (o.w - 260) * 2, 0);
      x.save();
      x.beginPath();
      x.rect(0, 0, o.w, o.h * 2);
      x.clip();
      x.translate(o.w * 2, 0);
      x.scale(-1, 1);
      x.drawImage(t, (o.w - 260) * 2, 0);
      x.restore();
    };
    v('--kq', 120, 44, sq('white'));
    v('--kg', 120, 44, sq('dark'));
    v('--kl', 30, 30, (c: any) => kit.lamp(c, { r: 5, dp: 2, on: true }));
    v('--kn', 18, 32, kit.fader);
    v('--kr', 300, 34, kit.rail);
    v('--kp', 340, 760, (c: any, o: any) =>
      kit.wall(c, { ...o, dp: 1.5, wr: 0, wx: 0, wy: 0, cols: [], light: [0.6, 0.7, 0.75], horizon: false }),
    );
    // 一次換上：每改一個，整頁的樣式都要重算
    this.worn = Promise.all(jobs).then(L => {
      for (const [k, u] of L) document.documentElement.style.setProperty(k, `url(${u})`);
    });
  },
  side(a, b, c = '') {
    $('#side').innerHTML = `<b>${a}</b><p>${b}</p><small>${c}</small>`;
  },
  here() {
    const p = univ.focus;
    p
      ? this.side(
          p.name,
          `${p.kind}，${game.mode === 'dead' ? '已毀滅' : '完整度 ' + game.integrity.toFixed(1) + '%'}`,
          game.mode === 'dead' ? '' : `存活 ${fmt(game.alive)}`,
        )
      : this.side(info(univ.star).name, info(univ.star).cls);
  },
  // 選單打開時把畫面縮進舷窗
  view(cam, rd) {
    const W = innerWidth,
      H = innerHeight;
    this.sh = (this.sh || 0) + ((this.on && this.wr ? 1 : 0) - (this.sh || 0)) * (CALM ? 1 : 1 - Math.exp(-rd * 11));
    const s = this.sh;
    if (s < 0.003) {
      this.sh = 0;
      return;
    }
    const z = this.z,
      k = lerp(1, (this.wr * z) / (Math.min(W, H) * 0.475), s),
      x = lerp(W / 2, this.wx * z, s),
      y = lerp(H / 2, this.wy * z, s);
    cam.setViewOffset(W, H, W / 2 - x / k, H / 2 - y / k, W / k, H / k);
  },
  /* 武器庫：依類別分組，點一張就裝備；不在快捷列的會換進最後一格 */
  arms() {
    const G: Record<string, any> = {};
    WEAPONS.forEach((w, i) => (G[w.kind] ||= []).push([w, i]));
    const used = (w: any) => (store.s.w[w.id] ? `用過 ${store.s.w[w.id].toLocaleString('zh-TW')} 次` : '還沒用過');
    $('#t-arms-p').innerHTML = `${Object.entries(G)
      .map(
        ([k, l]) =>
          `<h3>${k}</h3>${(l as any)
            .map(([w, i]: any) => {
              const s = hud.slots.indexOf(i);
              return `<button class="card" data-w="${i}" aria-pressed="${game.weapon === i}"><img alt="" ${bay.src(w.id)}><span><b><i>${w.name}</i>${s >= 0 ? `<kbd>${hud.key(s)}</kbd>` : ''}</b><small>${w.desc}</small><u>${w.gist}</u></span></button>`;
            })
            .join('')}`,
      )
      .join('')}`;
    const look = (i: number) => {
      this.look = i;
      const w = WEAPONS[i];
      this.side(w.name, w.desc, TALL.matches ? '點一下換上，按久一點先看說明' : used(w));
      if (LOW.matches) {
        const b = document.createElement('button');
        b.textContent = '裝備';
        b.onclick = () => {
          this.close();
          hud.arm(i);
        };
        $('#side').append(b);
        document.querySelectorAll<any>('.card').forEach(c => c.setAttribute('aria-pressed', +c.dataset.w === i));
      }
    };
    look(game.weapon);
    document.querySelectorAll<any>('.card').forEach(b => {
      let t = 0;
      b.onpointerdown = (e: any) => {
        t = e.pointerType === 'touch' ? e.timeStamp : 0;
      };
      b.onclick = (e: any) => {
        const i = +b.dataset.w;
        if (TALL.matches && t && e.timeStamp - t > 350) return look(i);
        if (LOW.matches && b.getAttribute('aria-pressed') !== 'true') return look(i);
        this.close();
        hud.arm(i);
      };
      b.onpointerenter = b.onfocus = () => LOW.matches || look(+b.dataset.w);
    });
  },
  codex() {
    this.here();
    const s = store.s,
      n = FEATS.filter(f => s.feats[f.id]).length,
      row = (a: string, b: string) => `<div><dt>${a}</dt><dd>${b}</dd></div>`,
      // 剛拿到的在最前面，接著是快要達成的
      near = (f: any) => (s.feats[f.id] ? 2 : Math.min(1, f.val(s) / f.goal)),
      list = [...FEATS].sort((a, b) => near(b) - near(a) || (s.feats[b.id] || 0) - (s.feats[a.id] || 0)),
      cls = [...CLS, ...ODD],
      clsId = [...CLASS_IDS, ...ODD_IDS],
      loc = (v: number) => Math.floor(v).toLocaleString('zh-TW'),
      kill = fmt(s.kills).split(' ');
    $('#t-codex-p').innerHTML =
      `<h3 data-j="紀錄" class="top">紀錄</h3><dl class="stats">${row('毀滅星球', big(loc(s.dead), '顆'))}${row('消滅人口', big(kill[0], kill[1] || '人'))}${row('最快毀滅', s.best ? clockText(s.best).replace(/ ?([^\d ]+) ?/g, '<em>$1</em> ') : '—')}${row('航行', big(loc(s.ly), '光年'))}${row('擊落敵機', big(loc(s.down), '架'))}${row('躍遷', big(loc(s.warps), '次'))}${row('遊玩', clockText(s.time).replace(/ ?([^\d ]+) ?/g, '<em>$1</em> '))}</dl>${s.dead ? `<div class="kills" role="img" aria-label="擊毀標記">${'<i></i>'.repeat(Math.min(s.dead, 80))}</div>` : ''}
   <h3 data-j="成就">成就　${n}／${FEATS.length}</h3><div class="feats">${list
     .map(f => {
       const d = s.feats[f.id],
         v = Math.min(f.goal, f.val(s));
       return `<div class="feat${d ? ' done' : ''}">${sealOf(f, d)}<span><b>${f.name}</b><small>${f.desc}${d || f.goal < 3 ? '' : `　<u>${fmt(v)}／${fmt(f.goal)}</u>`}</small></span></div>`;
     })
     .join('')}</div>
   <h3 data-j="星球">星球</h3><div class="orbs">${PLANETS.map(k => `<div class="${s.seen[k.id] ? '' : 'no'}">${s.seen[k.id] && s.th[k.id] ? `<img class="orb" alt="" src="${s.th[k.id]}">` : '<i class="orb"></i>'}<b>${s.seen[k.id] ? k.name : '未發現'}</b><small>${s.seen[k.id] ? `毀滅 ${s.broke[k.id] || 0} 顆` : '躍遷去找'}</small></div>`).join('')}</div>
   <dl class="kinds">${PLANETS.filter(k => s.seen[k.id])
     .map(k => `<div><dt>${k.name}</dt><dd>${k.note}</dd></div>`)
     .join('')}</dl>
   <h3 data-j="恆星">恆星</h3><div class="orbs">${cls
     .map((k, i) => {
       const T = [3100, 4300, 5700, 8400, 15000, 4000, 22000, 3400, 28000, 0, 5600, 3000, 17000, 7600][i],
         c = T ? tint(T).map(v => (v * 255) | 0) : [0, 0, 0],
         d = [26, 34, 42, 50, 60, 68, 78, 90, 18, 44, 46, 86, 14, 20][i];
       const n = s.stars[clsId[i]];
       return `<div class="${n ? '' : 'no'}"><i class="orb ${T ? 'st' : 'bh'}${k === '雙星' ? ' b2' : ''}" style="--c:${c};--d:${d}px"></i><b>${n ? k : '未發現'}</b><small>${n ? `造訪 ${n} 次` : '　'}</small></div>`;
     })
     .join('')}</div>`;
  },
  keep(P, c) {
    store.s.th[PLANETS[P.type].id] ||= c.toDataURL();
  },
  foes() {
    flip('#bFoes', '敵方小隊會反擊', store.s.foes);
  },
  drag() {
    flip('#bDrag', '拖曳方向相反', store.s.inv);
    for (const [id, k, t] of [
      ['#bSpace', 'space', '立體音效（耳機）'],
      ['#bRadio', 'radio', '截聽無線電'],
      ['#bOrb', 'orbits', '軌道弧線與鄰星標記'],
      ['#bBuzz', 'buzz', '震動回饋'],
      ['#bPoke', 'poke', '點空白處開火'],
    ] as const)
      flip(id, t, store.s[k]);
  },
  pct(i) {
    i.nextElementSibling.textContent = Math.round(i.value * 100) + '%';
  },
  set() {
    this.here();
    backup.reset();
    this.drag();
    for (const i of document.querySelectorAll<any>('.vols input')) {
      i.value = TUNE[i.id.slice(2)];
      this.pct(i);
    }
    $('#sstat').textContent = store.newer
      ? '這台裝置上的存檔來自較新的版本，請重新整理更新遊戲；在那之前進度不會保留。'
      : store.lost
        ? '最近的進度沒有存進去，多半是這台裝置空間不足。遊戲會自動再試，請先清出空間，或匯出備份。'
        : store.slow
          ? '這次沒有讀到星球的損傷，新的損傷也不會保留。舊的還在，重新整理就會再讀一次。'
          : store.got
            ? '進度會自動存在這個瀏覽器裡，換瀏覽器或清除瀏覽資料就會消失，重要的進度請匯出備份。'
            : '這個瀏覽器目前不允許儲存，關掉分頁後進度不會保留。';
    $('#sstat').textContent += pwa.note();
  },
  // 成就提示：一次一則；崩解與結算時不跳，改列在結算畫面。直向手機的提示在畫面中間，有敵人時先收著，打完再跳
  q: [],
  held: 0,
  feat(f) {
    this.fresh = [...(this.fresh || []), f];
    if ($('#end').classList.contains('on')) this.result();
    if (game.mode !== 'dead' && game.mode !== 'critical') {
      this.q.push(f);
      this.pop();
    }
  },
  pop() {
    if (this.busy || !this.q.length || document.body.classList.contains('over')) return;
    if (TALL.matches && foes.busy) {
      clearTimeout(this.held);
      this.held = setTimeout(() => this.pop(), 400);
      return;
    }
    this.busy = true;
    const f = this.q.shift(),
      e = document.createElement('div');
    e.className = 'toast';
    e.innerHTML = `${sealOf(f, 1)}<span><small>成就達成</small><b>${f.name}</b></span>`;
    $('#toasts').append(e);
    setTimeout(() => chime.seal(), 240);
    setTimeout(() => e.classList.add('off'), 2400);
    setTimeout(() => {
      e.remove();
      this.busy = false;
      this.pop();
    }, 2900);
  },
  /* 毀滅結算 */
  result() {
    const p = game.planet,
      r = p.st.run || { t: 0, w: {} as Record<string, any> },
      w = WEAPONS.filter(w => r.w[w.id]).sort((a, b) => r.w[b.id] - r.w[a.id]),
      f = (this.fresh || []).filter((f: any) => store.s.feats[f.id] >= (r.at || 0));
    this.q = this.q.filter((x: any) => !f.includes(x)); // 已經列在結算的，之後不再跳一次
    $('#sum').innerHTML =
      `<dl><div><dt>用時</dt><dd>${clockText(r.t).replace(/ ?([^\d ]+) ?/g, '<em>$1</em> ')}</dd></div><div><dt>累計毀滅</dt><dd>${store.s.dead} <em>顆</em></dd></div></dl><div class="kills stamp" aria-hidden="true">${'<i></i>'.repeat(Math.min(store.s.dead, 20))}</div><div class="used">${w.map(w => `<span title="${w.name}"><img alt="${w.name}" ${bay.src(w.id)}>${r.w[w.id]}</span>`).join('')}${r.w.blade ? `<span><b>光刃</b>${r.w.blade}</span>` : ''}</div><div id="newf">${f.map((f: any) => `<div>${sealOf(f, 1)}${f.name}</div>`).join('')}</div>`;
  },
  enter() {
    this.title = true;
    document.body.classList.add('title');
    orbit.autoRotate = true;
    orbit.autoRotateSpeed = 0.35;
    orbit.enabled = false;
    $('#title').hidden = false;
    const m = store.meta,
      p = univ.focus;
    $('#go b').textContent = m ? '繼續' : '開始';
    $('#go small').textContent = m
      ? `${p.name}　${game.mode === 'dead' ? '已毀滅' : '完整度 ' + game.integrity.toFixed(1) + '%'}　${course.left(univ.star) ? `${info(univ.star).name}還剩 ${course.left(univ.star)} 顆` : `${info(univ.star).name}已清空`}`
      : '';
    $('#gNew').hidden = !m;
    $('#go').focus({ focusVisible: false });
  },
  start() {
    if (!this.title) return;
    this.title = false;
    sfx.unlock();
    document.body.classList.remove('title');
    orbit.autoRotate = false;
    orbit.enabled = rig.mode === 'orbit';
    $('#title').hidden = true;
    hud.hm = 0;
    back.arm();
    if (!store.s.guide) guide.begin();
  },
};
export const sessionSet = (k: string) => {
    try {
      sessionStorage.setItem('worldkiln.' + k, '1');
    } catch {}
  },
  sessionHas = (k: string) => {
    try {
      return !!sessionStorage.getItem('worldkiln.' + k);
    } catch {
      return false;
    }
  },
  sessionTake = (k: string) => {
    try {
      const v = sessionStorage.getItem('worldkiln.' + k);
      sessionStorage.removeItem('worldkiln.' + k);
      return v;
    } catch {
      return null;
    }
  };

/* 新手教學：每一步做到了才前進，隨時可略過 */
export const guide = {
  b: undefined as any,
  i: -1,
  steps: [
    {
      t: '打到 0% 星球就會崩解。先<b>按住左鍵拖曳</b>，燒出熔岩',
      m: '打到 0% 星球就會崩解。先<b>按住右下的橘色開火鍵拖曳</b>試試',
      p: '打到 0% 星球就會崩解。先用<b>一根手指拖曳</b>試試',
      of: () => scars.stamps,
      done: (v: number, b: number) => v >= b + 15,
    },
    {
      t: '<b>停在同一點按住不放</b>約 4 秒，打穿地核',
      m: '<b>按住開火鍵不動</b>約 4 秒，打穿地核',
      p: '<b>按住同一點不放</b>約 4 秒，打穿地核',
      of: () => store.s.pierce,
      done: (v: number, b: number) => v > b,
      prep: () => {
        if (game.weapon) hud.arm(0);
      },
    },
    {
      t: '<b>按住右鍵拖曳</b>，繞到背面看出口',
      m: '<b>左手推搖桿</b>移動，<b>右手拖曳</b>轉視角，繞到背面',
      p: '<b>兩指拖曳</b>，繞到背面看出口',
      of: () => camera.position.clone().normalize(),
      done: (v: any, b: any) => v.angleTo(b) > 0.9,
    },
    {
      t: '按 <b>B</b> 打開武器庫，挑一種新武器試射',
      m: '<b>滑動右下的武器轉輪</b>，換一種武器試射',
      of: () => store.s.shots - (store.s.w.laser || 0),
      done: (v: number, b: number) => v > b,
    },
    {
      t: '按 <b>F</b> 離開軌道，飛到地表上空',
      m: '點右上的<b>離軌鍵</b>，再把<b>搖桿往上推</b>，飛到地表',
      p: '點右上的<b>離軌鍵</b>，飛到地表上空',
      of: () => 0,
      done: () => rig.mode === 'flight' && camera.position.length() < 1.5,
    },
    {
      t: '<b>Shift</b> 衝刺，按住就直飛亮框的星球。再按 <b>F</b> 回到軌道',
      m: '<b>衝刺</b>點一下噴射，看到亮框就按住直飛。再點<b>入軌鍵</b>回去',
      of: () => 0,
      done: () => rig.mode === 'orbit',
    },
    {
      t: '按 <b>J</b> 躍遷到下一顆星球',
      m: '點橘色的<b>躍遷鍵</b>，飛往下一顆星球',
      of: () => store.s.warps,
      done: (v: number, b: number) => v > b,
    },
  ],
  begin() {
    this.go(0);
  },
  go(i: any) {
    this.i = i;
    document.body.dataset.step = this.steps[i] ? i : '';
    const s = this.steps[i],
      e = $('#guide');
    if (!s) {
      this.i = -1;
      e.hidden = true;
      store.s.guide = 1;
      store.mark = '';
      return;
    }
    s.prep?.();
    this.b = s.of();
    e.hidden = false;
    $('#gt').innerHTML = !input.touch && !matchMedia('(pointer:coarse)').matches ? s.t : FAN.matches ? s.m : s.p || s.m; // p：沒有搖桿的平板
    $('#gn').textContent = `${i + 1}／${this.steps.length}`;
    e.classList.remove('in');
    void e.offsetWidth;
    e.classList.add('in');
  },
  tick() {
    const s = this.steps[this.i];
    if (s && s.done(s.of() as any, this.b)) this.go(this.i + 1);
  },
};
bus.on('feat.done', f => ui.feat(f));
