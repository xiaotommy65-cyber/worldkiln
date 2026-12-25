/* ───────────── 觸控操控：左手移動、右手看 ─────────────
   環繞與自由飛行是同一套：搖桿往哪推，機體就往哪移動（flight.drive）；右邊空白處拖曳是轉視角（hand）；
   衝刺鍵點一下往搖桿方向噴射，按住越來越快；「飛往」鍵才會自動飛去準心旁的星球（flight.pilot）。
   按住開火鍵或衝刺鍵拖曳也能轉視角，方向和空白處一樣，一根拇指就能瞄準兼射擊、加速兼轉彎。
   在搖桿上輕甩一下（碰到就放）等於點衝刺鍵。搖桿會跟著拇指的落點走，左邊的空白處都算。 */
import { $, PI, TUNE, clamp, lerp, sstep } from './core';
import { game } from './state';
import { camera, canvas, orbit, roam } from './render';
import { store } from './store';
import { rig } from './universe';
import { flight } from './flight';
import { foes } from './foes';
import { lance } from './lance';
import { mark } from './hits';
import { oggFirst, sfx } from './sound';
import { buzz } from './haptics';
import { fire, hitAt, input, mid, pause, press, setPos } from './input';
import { hud } from './hud';
import { trigger } from './keys';
import { FAN, LOW, chime, ui } from './ui';
import { latch } from './latch';
import { gyro } from './gyro';

/* 空白處的手指：拖曳轉視角；點到敵人就鎖定它。兩指縮放。右手只管看，開火都交給開火鍵。
   設定裡打開「點空白處開火」才會：點一下打那裡、按住不動約 0.3 秒改成直接用手指燒。
   沒有搖桿的平板，環繞時單指仍然一按就燒。 */
export const hand = {
  m: new Map(),
  tt: 0, // 上一次拖曳的時刻與速度（像素／毫秒）
  vv: 0,
  mode: '', // ''＝還沒決定、look＝轉視角、fire＝用手指燒
  ax: 0, // 還沒轉完的角度（弧度），右與下為正
  ay: 0,
  gap: 0,
  t0: 0,
  x0: 0,
  y0: 0,
  tm: 0,
  wait: 300, // 按住多久算「用手指燒」（毫秒）
  /** 點空白處會不會開火：沒有開火鍵的平板一定會 */
  poke: () => !!store.s.poke || !FAN.matches,
  direct: () => !FAN.matches && rig.mode === 'orbit',
  down(e: any) {
    input.touch = true;
    if (stick.grab(e)) return;
    this.m.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(this.tm);
    if (this.m.size > 1) {
      if (this.mode === 'fire' && !input.aim) input.down = false;
      this.mode = 'look';
      this.gap = this.span();
      return;
    }
    this.mode = '';
    this.t0 = e.timeStamp;
    this.x0 = e.clientX;
    this.y0 = e.clientY;
    this.tm = setTimeout(() => this.press(), this.direct() ? 85 : this.wait);
  },
  span() {
    const [a, b] = [...this.m.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  },
  // 按住不動：從這一點開始燒。搖桿也按著時不算，右拇指只是擱在螢幕上
  press() {
    const o = [...this.m.values()][0],
      d = this.direct();
    if (this.mode || this.m.size !== 1 || input.aim || ui.on || !this.poke()) return;
    if (!d && (stick.id !== null || !(foes.find(o.x, o.y) || hitAt(o.x, o.y)))) return;
    this.mode = 'fire';
    setPos({ clientX: o.x, clientY: o.y });
    press();
    if (!d) buzz(12);
  },
  move(e: any) {
    const o = this.m.get(e.pointerId);
    if (!o) return;
    const x = e.clientX - o.x,
      y = e.clientY - o.y;
    if (!this.mode) {
      if (this.direct()) {
        o.x = e.clientX;
        o.y = e.clientY;
      }
      if (this.direct() || Math.hypot(x, y) < 9) return;
      clearTimeout(this.tm);
      this.mode = 'look';
    }
    o.x = e.clientX;
    o.y = e.clientY;
    if (this.mode === 'fire') {
      const c = e.getCoalescedEvents?.();
      if (!input.aim) setPos(c?.length ? c[c.length - 1] : e);
      return;
    }
    const n = this.m.size;
    this.turn(x / n, y / n);
    if (n !== 2) return;
    const g = this.span();
    if (rig.mode === 'orbit' && orbit.enabled && g > 20 && this.gap > 20)
      camera.position.setLength(clamp((camera.position.length() * this.gap) / g, orbit.minDistance, orbit.maxDistance));
    this.gap = g;
  },
  up(e: any) {
    if (!this.m.delete(e.pointerId)) return;
    clearTimeout(this.tm);
    if (!this.mode && e.type === 'pointerup' && e.timeStamp - this.t0 < 350) this.tap(e);
    else if (this.mode === 'fire' && !input.aim) input.down = false;
    if (!this.m.size) this.mode = '';
    this.gap = this.span(); // 三指放開一指後，從剩下兩指現在的距離開始算，才不會跳一下
  },
  // 點一下：打手指點到的地方。雷射至少燒一小段才看得到
  tap(e: any) {
    if (input.aim) return;
    if (!this.poke()) {
      const o = latch.o ? null : foes.find(e.clientX, e.clientY);
      if (o) latch.toggle(o);
      return;
    }
    setPos(e);
    press();
    fire();
    clearTimeout(this.burn);
    this.burn = setTimeout(() => this.cool(), game.weapon ? 0 : 280);
  },
  burn: 0,
  // 點完那一小段燒完了。燒到一半換武器也走這裡，否則新武器會以為還按著，自己開一槍
  cool() {
    clearTimeout(this.burn);
    this.burn = 0;
    if (!input.aim && this.mode !== 'fire') input.down = false;
  },
  // 手指移動換成角度。預設景物跟著手指走，設定裡可以反過來；環繞時離地越近轉越慢，地表才會黏著手指
  turn(x: number, y: number) {
    if (!['orbit', 'flight'].includes(rig.mode)) return;
    // 慢慢拖是微調，甩得快就多轉一點；直向手機的畫面窄，手指走不遠，基礎也高一些
    gyro.core.mark(); // 拇指擺的方向就是新的基準
    const t = performance.now(),
      v = Math.hypot(x, y) / clamp(t - this.tt, 8, 40);
    this.tt = t;
    this.vv = lerp(this.vv, v, 0.4);
    const k =
      (1 + 0.9 * sstep(0.7, 2.6, this.vv)) *
      (innerHeight > innerWidth ? 1.15 : 1) *
      (TUNE.look as any) *
      (store.s.inv ? 1 : -1) *
      (rig.mode === 'orbit' ? 0.0049 * clamp((camera.position.length() - 1) / 2.3, 0.3, 1.1) : 0.0042);
    this.ax = clamp(this.ax + x * k, -1.5, 1.5);
    this.ay = clamp(this.ay + y * k, -1.5, 1.5);
  },
  // 按住按鈕再拖曳，也是轉視角：開火時修正瞄準、衝刺時轉彎，右拇指都不必放開
  // dead：手指要滑多遠才開始轉（按得用力時指腹會滾動）；k：轉得多慢
  swing(b: any, dead = 8, k = 1) {
    let id: any = null,
      x = 0,
      y = 0,
      on = false;
    b.addEventListener('pointerdown', (e: any) => {
      if (id !== null) return;
      id = e.pointerId;
      x = e.clientX;
      y = e.clientY;
      on = false;
      try {
        b.setPointerCapture(id);
      } catch {}
    });
    b.addEventListener('pointermove', (e: any) => {
      const dx = e.clientX - x,
        dy = e.clientY - y;
      if (e.pointerId !== id || (!on && Math.hypot(dx, dy) < dead)) return;
      if (on) this.turn(dx * k, dy * k);
      on = true;
      x = e.clientX;
      y = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      b.addEventListener(t, (e: any) => {
        if (e.pointerId === id) id = null;
      });
  },
  // 這一幀該轉多少：分兩三幀轉完，濾掉手指的抖動又不覺得慢
  take(rd: number) {
    const k = rd > 0 ? 1 - Math.exp(-rd * 34) : 1,
      x = this.ax * k,
      y = this.ay * k;
    this.ax -= x;
    this.ay -= y;
    return [x, y];
  },
};
interface StickShape {
  y0?: any;
  x0?: any;
  free?: any;
  id: any;
  x: number;
  y: number;
  t0: number;
  pk: number;
  pv: number[];
  init(): void;
  sight: number;
  orbit(o: any, rd: any): void;
  grab?: any;
}
export const stick: StickShape = {
  id: null,
  x: 0,
  y: 0,
  t0: 0,
  pk: 0,
  pv: [0, 0], // 這一甩最遠到哪
  init() {
    const e = $('#stick'),
      n = e.querySelector('i'),
      R = () => e.getBoundingClientRect(),
      set = (v: any) => {
        const b = R(),
          r = b.width / 2,
          m = r * 0.52;
        let x = (v.clientX - b.left - r) / m,
          y = (v.clientY - b.top - r) / m;
        const l = Math.hypot(x, y);
        if (l > 1) {
          x /= l;
          y /= l;
        }
        const d = Math.min(1, l),
          k = d < 0.12 ? 0 : (d - 0.12) / 0.88 / (d || 1);
        this.x = x * k;
        this.y = y * k;
        if (Math.abs(this.x) > Math.abs(this.pk)) this.pk = this.x;
        if (Math.hypot(this.x, this.y) > Math.hypot(...this.pv)) this.pv = [this.x, this.y];
        n.style.transform = `translate(${((x * m) / ui.z).toFixed(1)}px,${((y * m) / ui.z).toFixed(1)}px)`;
      },
      off = (v?: any) => {
        if (v && v.pointerId !== this.id) return;
        if (v && v.type === 'pointerup') {
          const [x, y] = this.pv,
            t = v.timeStamp - this.t0;
          if (rig.mode === 'warp') {
            if (t < 230 && Math.abs(this.pk) > 0.8) flight.dodge(Math.sign(this.pk));
          } else if (t < 180 && Math.hypot(x, y) > 0.8) flight.burst(x, -y);
          else if (t < 230 && this.free && Math.hypot(v.clientX - this.x0, v.clientY - this.y0) < 10) hand.tap(v);
        }
        this.id = null;
        this.x = this.y = 0;
        n.style.transform = e.style.transform = '';
        e.classList.remove('on');
      },
      take = (v: any) => {
        sfx.unlock();
        input.touch = true;
        this.id = v.pointerId;
        this.t0 = v.timeStamp;
        this.pk = 0;
        this.pv = [0, 0];
        this.x0 = v.clientX;
        this.y0 = v.clientY;
        try {
          e.setPointerCapture(v.pointerId);
        } catch {}
        e.classList.add('on');
        set(v);
      };
    // 按在左手區的空白處：把搖桿移到手指底下再開始。橫向是左半邊，直向是左下角；只是點一下（沒有推）仍然是開火
    this.grab = (v: any) => {
      if (this.id !== null || !FAN.matches) return false;
      const b = R();
      if (!b.width || getComputedStyle(e).visibility === 'hidden') return false;
      const x = v.clientX - b.left - b.width / 2,
        y = v.clientY - b.top - b.height / 2;
      if (LOW.matches ? v.clientX > innerWidth * 0.45 : Math.hypot(x, y) > b.width / 2 + 68 * ui.z) return false;
      this.free = true;
      e.style.transform = `translate(${(x / ui.z).toFixed(1)}px,${(y / ui.z).toFixed(1)}px)`;
      take(v);
      return true;
    };
    e.addEventListener('pointerdown', (v: any) => {
      if (this.id !== null) return;
      v.preventDefault();
      this.free = false;
      take(v);
    });
    e.addEventListener('pointermove', (v: any) => {
      if (v.pointerId === this.id) set(v);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(t, off);
    addEventListener('blur', () => off());
    const f = $('#bFire');
    let fid: any = null;
    const up = (v?: any) => {
      if (v && v.pointerId !== fid) return;
      fid = null;
      trigger.drop();
      input.aim = false;
      input.down = false;
    };
    f.addEventListener('pointerdown', (v: any) => {
      if (fid !== null) return;
      v.preventDefault();
      sfx.unlock();
      fid = v.pointerId;
      input.touch = true;
      input.aim = true;
      this.sight = 1.6;
      {
        const [x, y] = mid();
        setPos({ clientX: x, clientY: y });
      }
      press();
      if (game.weapon) {
        if (fire() !== false) input.cd = pause();
      }
    });
    f.addEventListener('pointermove', (v: any) => {
      if (v.pointerId === fid) trigger.over(v);
    });
    hand.swing(f, 12, 0.72);
    hand.swing($('#pGo'));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) f.addEventListener(t, up);
    addEventListener('blur', () => up());
  },
  sight: 0,
  // 環繞：機體沿著球面往搖桿的方向移動，加上右手轉的視角
  orbit(o, rd) {
    if (input.aim || this.id !== null || hand.mode === 'look') this.sight = 1.6;
    else this.sight = Math.max(0, this.sight - rd);
    const m = flight.mv,
      slow = mark.drag(),
      [hx, hy] = hand.take(rd).map(v => v * slow),
      [gx, gy] = gyro.orbit(rd, o.length()),
      ax = hx + gx,
      ay = hy + gy,
      v = 1.45 * clamp((o.length() - 1) / 1.6, 0.45, 1) * (1 + flight.run) * lance.slow;
    flight.own = [m.x * v, -m.y * v]; // 自己移動造成的視角變化不算「轉彎」，機體才不會往反方向傾斜
    if (!m.x && !m.y && !ax && !ay) return;
    roam(o, m.x * v * rd + ax, m.y * v * rd - ay);
    rig.os += m.x * (0.8 + flight.run * 0.6);
  },
};

/* ───────────── 多指點按 ─────────────
   瀏覽器只在「全程只有一根手指」時才送出 click：左手按著搖桿時，右手點什麼按鈕都沒反應。
   所以自己記住每根手指按在哪個按鈕上，過程中只要出現過第二根手指，放開時就由這裡補送 click。
   只有一根手指時照樣交給瀏覽器，但它偶爾會漏掉（剛放開搖桿就點按鈕），等一下還沒送來也由這裡補。 */
export const taps = {
  m: new Map(),
  last: null as any,
  t: 0,
  late: 0 as any, // 正在等瀏覽器送 click 的計時
  init() {
    const on = (t: string, f: any) => addEventListener(t, f, true);
    const send = (b: any, e: any) => {
      if (!b.isConnected || b.disabled) return;
      this.last = b;
      this.t = e.timeStamp;
      b.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: e.clientX, clientY: e.clientY }),
      );
    };
    on('pointerdown', (e: any) => {
      if (e.pointerType !== 'touch') return;
      input.touch = true;
      if (e.isPrimary) this.m.clear();
      const b = e.target.closest?.('button');
      this.m.set(e.pointerId, { b, x: e.clientX, y: e.clientY, n: false });
      if (this.m.size > 1) for (const o of this.m.values()) o.n = true;
    });
    on('pointercancel', (e: any) => this.m.delete(e.pointerId));
    addEventListener('pointerup', e => {
      const o = this.m.get(e.pointerId);
      this.m.delete(e.pointerId);
      if (!o?.b || Math.hypot(e.clientX - o.x, e.clientY - o.y) > 14) return;
      if (o.n) return send(o.b, e);
      clearTimeout(this.late);
      this.late = setTimeout(() => send(o.b, e), 80);
    });
    on('click', (e: any) => {
      if (e.isTrusted) clearTimeout(this.late);
      if (e.isTrusted && this.last && e.timeStamp - this.t < 400 && this.last.contains(e.target)) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    });
    addEventListener('blur', () => this.m.clear());
  },
};

/* ───────────── 武器轉輪 ─────────────
   手機：手指沿著右下的弧滑動，武器跟著轉，每過一格就換一把並輕震一下；放手會順著慣性再滑一段、停在格子上。
   桌機：游標移到武器列上轉滾輪。p 是目前轉到第幾格（小數），轉到底會接回第一把。 */
export const wheel = {
  last: undefined as any,
  p: 0,
  goal: 0,
  k: 0,
  n: 8,
  spin: false,
  drag: null as any,
  mute: false,
  SP: 18,
  MID: 54,
  wrap(d: number) {
    const n = this.n;
    return (((d % n) + n * 1.5) % n) - n / 2;
  },
  ang(e: any) {
    const s = ui.safe();
    return (Math.atan2(innerHeight - s.b - 36 - e.clientY, innerWidth - s.r - 36 - e.clientX) * 180) / PI;
  },
  init() {
    const A = $('#arms'),
      R = $('#rail');
    let moved = false;
    const down = (e: any) => {
        if (!FAN.matches || this.drag) return;
        this.drag = {
          id: e.pointerId,
          a: this.ang(e),
          x: e.clientX,
          y: e.clientY,
          t: e.timeStamp,
          v: 0,
          el: e.currentTarget,
        };
        moved = false;
      },
      move = (e: any) => {
        const d = this.drag;
        if (!d || e.pointerId !== d.id) return;
        if (!moved) {
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
          moved = true;
          this.spin = true;
          d.a = this.ang(e);
          d.t = e.timeStamp;
          try {
            d.el.setPointerCapture(d.id);
          } catch {}
          return;
        }
        const a = this.ang(e),
          q = (((a - d.a + 540) % 360) - 180) / this.SP,
          dt = Math.max(4, e.timeStamp - d.t) / 1000;
        this.p += q;
        d.v = lerp(d.v, q / dt, 0.45);
        d.a = a;
        d.t = e.timeStamp;
      },
      up = (e: any) => {
        const d = this.drag;
        if (!d || e.pointerId !== d.id) return;
        this.drag = null;
        if (moved) this.goal = Math.round(this.p + (e.timeStamp - d.t < 90 ? clamp(d.v * 0.16, -4, 4) : 0));
      },
      // 沒收到「放開」就斷了（切走視窗、手勢被系統搶走）：停在最近的一格，否則轉輪會一直以為還按著
      lose = () => {
        if (!this.drag) return;
        this.drag = null;
        if (moved) this.goal = Math.round(this.p);
      };
    for (const el of [A, R]) {
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, up);
      // 開始滑動時，觸控點會從按鈕轉給整條弧，按鈕那邊也會送出一次，不算
      el.addEventListener('lostpointercapture', (e: any) => {
        if (e.target === el && e.pointerId === this.drag?.id) lose();
      });
    }
    addEventListener('blur', lose);
    A.addEventListener(
      'click',
      (e: any) => {
        if (moved) {
          e.stopPropagation();
          e.preventDefault();
          moved = false;
        }
      },
      true,
    );
    let acc = 0;
    const turn = (e: any) => {
      e.preventDefault();
      acc += Math.sign(e.deltaY) * Math.min(100, Math.abs(e.deltaY) * (e.deltaMode ? 34 : 1));
      if (Math.abs(acc) < 60) return;
      const l = hud.slots,
        i = l.indexOf(game.weapon),
        d = Math.sign(acc);
      acc = 0;
      hud.arm(l[(i + d + l.length) % l.length]);
      chime.cue('ui_wheel', 0.7, 1.3, 0.03);
    };
    A.addEventListener('wheel', turn, { passive: false });
    R.addEventListener('wheel', turn, { passive: false });
  },
  // 外部換武器（點選、數字鍵、武器庫）：直接轉到那一格
  to(i: any, now: any) {
    if (this.mute) return;
    const k = hud.slots?.indexOf(i) ?? -1;
    if (k < 0) return;
    this.n = hud.slots.length;
    this.spin = false;
    this.k = k;
    this.goal = this.p + this.wrap(k - this.p);
    if (now) this.p = this.goal;
    this.lay(true);
  },
  tick(rd: number) {
    if (!FAN.matches) return;
    if (!this.drag || !this.spin) {
      const d = this.goal - this.p;
      if (Math.abs(d) < 0.002) {
        if (d) {
          this.p = this.goal;
          this.lay();
        }
        this.spin = false;
      } else this.p += d * (1 - Math.exp(-rd * (this.spin ? 9 : 15)));
    }
    if (this.spin) {
      const k = ((Math.round(this.p) % this.n) + this.n) % this.n;
      if (k !== this.k) {
        this.k = k;
        this.mute = true;
        hud.arm(hud.slots[k]);
        this.mute = false;
        chime.cue('ui_wheel', 0.7, 1.35, 0.035);
        buzz(7);
      }
    }
    this.lay();
  },
  lay(force?: any) {
    if (!FAN.matches || (!force && this.last === this.p)) return;
    this.last = this.p;
    document.querySelectorAll<any>('.arm').forEach((e, i) => {
      const d = this.wrap(i - this.p),
        a = ((this.MID - d * this.SP) * PI) / 180,
        o = clamp((2.62 - Math.abs(d)) / 0.5, 0, 1),
        s = e.style;
      s.setProperty('--ax', (36 + Math.cos(a) * 174).toFixed(1) + 'px');
      s.setProperty('--ay', (36 + Math.sin(a) * 174).toFixed(1) + 'px');
      s.opacity = o;
      s.visibility = o > 0.05 ? '' : 'hidden';
    });
  },
};

/* ───────────── 安裝成 App（PWA） ─────────────
   只有 tools/build.mjs --pwa 產生的網站版帶有 manifest，單檔版不會註冊任何東西。 */
// 載入當下就開始聽：瀏覽器自己的更新檢查有時比遊戲啟動快，等 init() 才聽會錯過
const had = !!navigator.serviceWorker?.controller;
navigator.serviceWorker?.addEventListener('controllerchange', () => {
  if (had) pwa.state = 'new';
});
// 換手也可能發生在頁面剛要打開、程式還沒執行時，那次通知誰都聽不到。所以再比一次：離線快取現在給的頁面，還是不是手上這一版
const stale = async () => {
  const mine = document.querySelector<HTMLMetaElement>('meta[name=build]')?.content;
  return !!mine && !(await (await fetch('./')).text()).includes(mine);
};
export const pwa = {
  back: undefined as any,
  was: undefined as any,
  ask: null as any,
  state: '',
  on: !!document.querySelector('link[rel=manifest]'),
  alone:
    matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches || (navigator as any).standalone === true,
  init() {
    const F = $('#bFull'),
      d = document;
    F.hidden = !d.fullscreenEnabled || this.alone;
    const lab = () => (F.textContent = d.fullscreenElement ? '離開全螢幕' : '全螢幕');
    lab();
    d.addEventListener('fullscreenchange', () => {
      lab();
      if (d.fullscreenElement) this.was = true;
      else if (!d.hidden) this.was = false;
    });
    F.onclick = () => {
      const on = !d.fullscreenElement;
      try {
        localStorage.setItem('worldkiln.full', on ? '1' : '0');
      } catch {}
      on ? this.full() : d.exitFullscreen().catch(() => {});
    };
    // 切去別的 App 再回來，瀏覽器會退出全螢幕；下一次點畫面時恢復。玩家自己退出的就不勉強
    d.addEventListener('visibilitychange', () => {
      if (d.hidden) this.back = this.was;
      else if (d.fullscreenElement) this.back = false;
    });
    canvas.addEventListener('pointerup', () => {
      if (this.back) {
        this.back = false;
        this.enter();
      }
    });
    const B = $('#bInst');
    addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      this.ask = e;
      B.hidden = false;
    });
    addEventListener('appinstalled', () => {
      B.hidden = true;
      this.ask = null;
    });
    B.onclick = async () => {
      const a = this.ask;
      if (!a) return;
      this.ask = null;
      B.hidden = true;
      a.prompt();
    };
    if (!this.on || !('serviceWorker' in navigator) || !isSecureContext) return;
    if (this.alone) navigator.storage?.persist?.().catch(() => {});
    navigator.serviceWorker
      .register('sw.js?a=' + (oggFirst ? 'ogg' : 'm4a'))
      .then(r => {
        // 瀏覽器自己的更新檢查要等到有空檔；畫面一直在畫時可能一直輪不到，所以自己問
        const ask = () => document.hidden || r?.update().catch(() => {}); // 有些環境擋掉註冊，拿到的是空的
        // 存好就說，不等換手：舊版手上還有檔案沒送完時，瀏覽器會讓新版一直等到這一頁關掉
        const watch = () => {
          const w = r?.installing;
          w?.addEventListener('statechange', () => {
            if (had && w.state === 'installed') this.state = 'new';
          });
        };
        watch();
        r?.addEventListener('updatefound', watch);
        if (had) ask();
        document.addEventListener('visibilitychange', ask);
        return navigator.serviceWorker.ready;
      })
      .then(async r => {
        // waiting：新版已經存好，只等這一頁關掉
        if (had && (r.waiting || (await stale().catch(() => false)))) this.state = 'new';
        this.state ||= 'ready';
      })
      .catch(() => {});
  },
  full() {
    return document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  },
  // 觸控裝置按下「開始」就進全螢幕；在設定按過「離開全螢幕」的人不再自動進
  enter() {
    let no = false;
    try {
      no = localStorage.getItem('worldkiln.full') === '0';
    } catch {}
    if (
      !no &&
      document.fullscreenEnabled &&
      !document.fullscreenElement &&
      !this.alone &&
      matchMedia('(pointer:coarse)').matches
    )
      this.full();
  },
  note() {
    if (!this.on) return '';
    if (this.state === 'new') return '新版本已下載，關掉再開就會套用。';
    const ios =
      /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return (
      (this.state === 'ready' ? '遊戲已存在這台裝置，沒有網路也能玩。' : '') +
      (!this.alone && ios ? '想裝到主畫面，請按 Safari 的分享鍵，再選「加入主畫面」。' : '')
    );
  },
};
