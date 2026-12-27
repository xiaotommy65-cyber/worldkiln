/* ───────────── 導航介面：目的地、標記 ─────────────
   併進 hud 使用，所以裡面的 this 就是 hud */
import * as Sim from '../sim/index';
import { $, V3, typeOf } from './core';
import { game } from './state';
import { camera, eye as view } from './render';
import { viewU } from './space';
import { AU, G2W, LIGHT, LY, rig, univ } from './universe';
import { belt } from './belt';
import { comet } from './comet';
import { flight } from './flight';
import { ship } from './ship';
import { sfx } from './sound';
import { input } from './input';
import { hud } from './hud';
import { LOW, TALL, ui } from './ui';
import { guide } from './guide';
import { map } from './map';
import { course } from './course';
import { instant } from './keys';
import { latch } from './latch';
import { store } from './store';
import { foes } from './foes';
import { clock } from './loop';
import { openGround } from './late';

let listed: any[] = []; // 列在畫面上的行星

/* 天上的標籤不能壓在儀表與按鍵上：量出介面各塊佔的位置（和視窗一樣的像素），版面或模式變了才重量，等它們滑到定位再量一次 */
const BLOCKS = '#tele,#worlds,#again,#time,#nav,#arms .arm,#bArms,#pad button,#nb .pk,#bFire,#stick'; // 弧上的武器轉走了會有別把補上，位置不變
let boxes: number[][] = [],
  boxKey = '',
  again = Infinity;
const measure = () => {
  const f = univ.focus,
    k = [innerWidth, innerHeight, ui.z, rig.mode, !!f, game.mode, ship.mech, $('#worlds').className].join();
  const now = performance.now();
  if (k === boxKey && now < again) return;
  again = k === boxKey ? Infinity : now + 500;
  boxKey = k;
  boxes = [...document.querySelectorAll<HTMLElement>(BLOCKS)]
    .filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    .map(e => e.getBoundingClientRect())
    .filter(r => r.width)
    .map(r => [r.left, r.top, r.right, r.bottom]);
};
const block = (x0: number, x1: number, y: number) =>
  boxes.find(b => x1 > b[0] - 4 && x0 < b[2] + 4 && y + 12 > b[1] && y - 12 < b[3]);

const HINT = {
  orbit:
    '完整度打到 <b>0%</b> 就能毀掉星球　<b>左鍵</b> 開火　<b>右鍵</b> 環繞　<b>按住 Shift</b> 直飛亮框的星球　<b>J</b> 躍遷　<b>F</b> 離軌　<b>G</b> 星圖',
  flight:
    '<b>滑鼠</b> 轉向　<b>左鍵</b> 開火　<b>按住 Shift</b> 飛往準心旁的星球　<b>WASD</b> 移動　<b>空白鍵／Z</b> 升降　<b>L</b> 鎖定　<b>T</b> 甩尾　<b>C</b> 視角　<b>F</b> 入軌',
  warp: '<b>滑鼠</b> 在航道裡游移　<b>Q／E</b> 翻滾　<b>A／D 連按兩下</b> 側閃',
};
const NAV: Record<string, any> & ThisType<typeof hud> = {
  nt: 0,
  mk: new Map(),
  v: new V3(),
  dist(u: number) {
    const km = u * 6371,
      f = (x: number, d: number) => x.toLocaleString('zh-TW', { maximumFractionDigits: d });
    if (km < 1e4) return f(km, 0) + ' 公里';
    if (u < 0.04 * AU) return f(km / 1e4, km < 1e6 ? 1 : 0) + ' 萬公里';
    if (u < 0.05 * LY) return f(u / AU, u < 10 * AU ? 2 : u < 1000 * AU ? 1 : 0) + ' AU';
    const l = u / LY;
    return f(l, l < 100 ? 2 : 0) + ' 光年';
  },
  speed(u: number) {
    const c = u / LIGHT,
      f = (x: number, d: number) => x.toLocaleString('zh-TW', { maximumFractionDigits: d });
    return c < 0.01
      ? f(u * 6371, 0) + ' 公里/秒'
      : u < 0.01 * LY
        ? f(c, c < 100 ? 2 : 0) + ' 倍光速'
        : f(u / LY, 2) + ' 光年/秒';
  },
  name: (t: any) => course.name(t),
  initNav() {
    $('#bJump').onclick = () => this.jump();
    $('#bFly').onclick = () => univ.toggle();
    $('#bLand').onclick = () => openGround();
    $('#bMap').onclick = () => map.open(true);
    const hold = (el: any, on: any, off: any) => {
      el.addEventListener('pointerdown', (e: any) => {
        e.preventDefault();
        sfx.unlock();
        on();
      });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, off);
    };
    hold(
      $('#pGo'),
      () => {
        input.touch = true;
        input.boost = true;
        flight.burst();
      },
      () => {
        input.boost = false;
      },
    );
    instant('#pNo', () => flight.brake());
    instant('#pFar', () => flight.pilot());
    instant('#pLock', () => latch.toggle());
  },
  // 一行提示，兩秒後消失（長的照字數多留一會兒）；同一句不會連續出現
  tip(s: any, now?: boolean) {
    // now：回應玩家剛按下的操作，蓋過還在顯示的那一句
    if ((this.tq || guide.i >= 0) && !now) return; // 開場引導時一次只說一句
    if (now) document.querySelectorAll('.toast.tip').forEach(e => e.remove());
    clearTimeout(this.tq);
    const e = document.createElement('div'),
      ms = Math.max(2200, String(s).length * 130);
    e.className = 'toast tip';
    e.textContent = s;
    $('#toasts').append(e);
    this.tq = setTimeout(() => {
      this.tq = 0;
    }, ms + 1800);
    setTimeout(() => e.classList.add('off'), ms);
    setTimeout(() => e.remove(), ms + 500);
  },
  jump() {
    const t = course.goal();
    if (t && univ.jump(t)) map.open(false);
    else if (!t?.belt) this.busy();
  },
  // 現在按了沒用的時候，說一句為什麼
  busy() {
    const m = game.mode;
    this.tip(
      ['warp', 'dock'].includes(rig.mode)
        ? '正在躍遷，抵達後再選'
        : m === 'critical'
          ? '核心快炸了，等它炸完再走'
          : m === 'heal' || m === 'reform'
            ? '星球重建中，馬上就好'
            : '現在還不能躍遷',
      true,
    );
  },
  // 玩家自己點了一顆星球：已經在那裡就不必說
  visit(p: any) {
    if (LOW.matches) this.fold(p === univ.focus && !$('#worlds').classList.contains('open'));
    if (!univ.jump(p) && p !== univ.focus) this.busy();
  },
  // 橫向手機的行星列：攤開五秒，沒選就自己收回去
  fold(on: boolean) {
    clearTimeout(this.wf);
    $('#worlds').classList.toggle('open', on);
    if (on) this.wf = setTimeout(() => this.fold(false), 5000);
  },
  system() {
    const set = $('#worlds .set');
    set.innerHTML = '';
    this.fold(false);
    // 離開的恆星系把按鈕放掉：受過傷的星球會一直留在記憶體，不放的話每顆都拖著一張縮圖
    for (const p of listed) p.btn = null;
    listed = Sim.tourOf(univ.planets as any[]);
    for (const p of listed) {
      const b = document.createElement('button');
      b.className = 'world' + (p.host ? ' ward' : '');
      b.setAttribute('aria-label', `躍遷到${p.name}，${p.kind}`);
      b.innerHTML = `<canvas width="92" height="92"></canvas><span><b>${p.name}</b><small></small></span>`;
      b.onclick = () => this.visit(p);
      b.dataset.n = String(listed.length);
      p.btn = b;
      set.append(b);
    }
    this.planet();
  },
  nav(force: any) {
    if (!force && clock < this.nt) return;
    this.nt = clock + 0.2;
    this.txt = true;
    const R = rig,
      T = course.goal(),
      f = univ.focus,
      m = R.mode,
      warp = m === 'warp',
      own = T && T === univ.target, // 玩家自己選的；不然就是建議的下一站
      left = own || !T?.pos ? 0 : course.left(univ.star);
    document.body.classList.toggle('fly', m === 'flight');
    document.body.classList.toggle('warp', warp || m === 'dock');
    this.set('#ntn', warp ? `躍遷：${this.name(R.w.p)}` : T ? this.name(T) : '未選擇目的地');
    this.set(
      '#nti',
      warp
        ? `${this.speed(R.speed)}　剩 ${this.dist(univ.distTo(R.w.p))}`
        : flight.goal
          ? `${this.speed(R.speed)}　約 ${Math.max(1, Math.ceil(flight.eta()))} 秒抵達`
          : m === 'flight'
            ? `${this.speed(R.speed)}${R.hold ? `　推力 ${Math.round(R.hold * 100)}%` : ''}${T ? `　距 ${this.dist(univ.distTo(T))}` : ''}`
            : !T
              ? ''
              : own
                ? `距離 ${this.dist(univ.distTo(T))}`
                : left
                  ? `下一站　還剩 ${left} 顆`
                  : `下一個星系　${this.dist(univ.distTo(T))}`,
    );
    this.set('#bJt', warp ? '躍遷中' : own ? '躍遷' : '下一站');
    this.set('#bFt', m === 'flight' ? '入軌' : '離軌');
    this.set('#pNo span', flight.rest ? '巡航' : '煞車');
    this.set('#pFar span', flight.auto ? '取消' : '飛往');
    $('#pFar').setAttribute('aria-pressed', flight.auto);
    $('#bJump').disabled = $('#bFly').disabled = warp || m === 'dock';
    $('#bLand').hidden = m !== 'orbit' || !f || game.mode !== 'play' || typeOf(f).surface === 4;
    if (!f) {
      const g = univ.gal;
      this.set('#vinfo', `距銀心 ${Math.round(Math.hypot(g.x, g.y, g.z)).toLocaleString('zh-TW')} 光年`);
    }
    const h = (HINT as any)[m];
    if (m === 'dock' && this.hm !== m) {
      this.hm = m;
      $('#hint').style.opacity = 0;
    }
    if (h && this.hm !== m && !input.touch && !ui.title && guide.i < 0) {
      this.hm = m;
      const e = $('#hint');
      e.innerHTML = h;
      e.style.opacity = 1;
      clearTimeout(this.ht);
      this.ht = setTimeout(() => {
        e.style.opacity = 0;
      }, 9000);
    }
  },
  at(t: any) {
    const o = this.v;
    if (t.pos && t.star === univ.star) return o.copy(t.mesh.position);
    const s = t.pos ? t.star : t;
    o.set(s.x - univ.gal.x, s.y - univ.gal.y, s.z - univ.gal.z)
      .applyMatrix3(G2W)
      .normalize();
    const V = viewU.uV.value,
      B = viewU.uB.value;
    if (B > 0.005) {
      const c = o.dot(V),
        k = 1 + B * c,
        f = Math.sqrt(1 - B * B) / k;
      o.addScaledVector(V, -c)
        .multiplyScalar(f)
        .addScaledVector(V, (c + B) / k)
        .normalize();
    }
    return o.multiplyScalar(150).add(camera.position);
  },
  marks() {
    const f = univ.focus,
      T = course.goal(),
      show: any[] = [],
      m = rig.mode,
      eye = flight.eye; // 按住衝刺就會直飛的那一顆
    if (!map.on && (m === 'flight' || m === 'orbit')) {
      if (T && T !== f && T !== univ.star) show.push(T);
      if (m === 'flight' && rig.wf < 0.8) {
        for (const p of univ.planets) if (p !== f && p !== T) show.push(p);
        if (belt.spot && belt.spot !== T && belt.k < 0.05) show.push(belt.spot);
        if (comet.spot && comet.spot !== T) show.push(comet.spot);
        for (const n of univ.nearStars.slice(0, 5)) if (n.s !== T) show.push(n.s);
      }
      // 環繞時：天上看得到的鄰星各標一個小名字，按不到，不會擋住拖曳
      if (m === 'orbit' && store.s.orbits && game.mode === 'play' && !foes.busy)
        for (const p of univ.planets) if (p !== f && !show.includes(p)) show.push(p);
      // 天上看得到的星雲與彗星：環繞時也標名字，飛行時點一下就設為目的地
      if (rig.wf < 0.8 && game.mode !== 'critical' && !foes.busy && (m === 'flight' || store.s.orbits)) {
        for (const { n, d } of univ.clouds.slice(0, 3))
          if (n.R / d > 0.09 && d > n.R && n.heart.id !== T?.id && n.heart !== eye) show.push(n);
        if (m === 'orbit' && comet.spot && comet.spot !== T) show.push(comet.spot);
      }
      if (eye && eye !== f && !show.includes(eye)) show.push(eye);
      document.body.classList.toggle('spot', !!eye); // 頭盔裡看著目標，「飛往」才出現
    }
    for (const [t, e] of this.mk)
      if (!show.includes(t)) {
        e.remove();
        this.mk.delete(t);
      }
    if (show.length) measure();
    const W = innerWidth,
      H = innerHeight,
      used: any = [],
      d = new V3();
    for (const t of show) {
      let e = this.mk.get(t);
      if (!e) {
        e = document.createElement('button');
        e.innerHTML = `<i></i><span><b>${this.name(t)}</b><small></small></span>`;
        e.setAttribute('aria-label', '設為目的地：' + this.name(t));
        e.onclick = () => univ.aim(t.heart || t);
        e.ondblclick = () => hud.jump();
        $('#marks').append(e);
        this.mk.set(t, e);
        e.fresh = true;
      }
      const tg = t === T,
        o = this.at(t);
      let hid = false;
      if (f && game.mode !== 'dead') {
        d.copy(o).sub(camera.position).normalize();
        const b = camera.position.dot(d);
        hid = b < 0 && camera.position.lengthSq() - b * b < 1;
        // 被巨行星擋住的也不標
        hid ||= univ.veiled(t, d);
      }
      o.project(view.cam);
      const back = o.z > 1;
      let x = o.x,
        y = o.y;
      if (back) {
        x = -x;
        y = -y;
      }
      const mx = x > 0 ? 1 - 190 / W : 1 - 60 / W,
        my = y < 0 ? 0.7 : 0.88,
        out = back || Math.abs(x) > mx || Math.abs(y) > my;
      if (out) {
        if (!tg || m === 'orbit') hid = true;
        else {
          const k = Math.max(Math.abs(x) / mx, Math.abs(y) / my, 1e-3);
          x /= k;
          y /= k;
        }
      }
      e.style.display = hid ? 'none' : '';
      if (hid) continue;
      x = (x * 0.5 + 0.5) * W;
      y = (0.5 - y * 0.5) * H;
      const flip = x > W - 250,
        sky = m === 'orbit' && !tg,
        len = 36 + this.name(t).length * (sky ? 13 : 16) + (sky || TALL.matches ? 0 : 96), // 名稱加距離；不量元件，免得每幀重排
        lap = (l = len) => block(flip ? x - l + 14 : x - 14, flip ? x + 14 : x + l - 14, y);
      let tight = false;
      if (t !== eye && lap()) {
        // 目的地往畫面中間挪到空的地方；其餘的只留圖示，圖示也放不下就不標
        const to = tg && m === 'flight';
        if (to) for (let b, k = 0; k < 6 && (b = lap()); k++) y = y < H / 2 ? b[3] + 13 : b[1] - 13;
        tight = !to;
        if (to ? lap() : m === 'orbit' || lap(28)) {
          e.style.display = 'none';
          continue;
        }
      }
      const near = used.some((u: any) => Math.abs(u[0] - x) < 128 && Math.abs(u[1] - y) < 20);
      if (!near) used.push([x, y]);
      e.className =
        'mk' +
        (t.pos ? '' : ' star') +
        (tg ? ' tg' : '') +
        (t === eye ? ' eye' : '') +
        (m === 'orbit' && !tg && t !== eye ? ' sky' : '') +
        (tight || (near && !tg && t !== eye) || (LOW.matches && x > W - 300 && y > H - 250) ? ' mini' : '');
      e.classList.toggle('l', flip);
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${flip ? ' translateX(calc(-100% + 28px))' : ''}`;
      if (this.txt || e.fresh) {
        e.fresh = false;
        e.querySelector('small').textContent =
          t === eye ? `${Math.max(1, Math.ceil(flight.eta(t)))} 秒` : this.dist(univ.distTo(t));
      }
    }
    this.txt = false;
  },
};
Object.assign(hud, NAV);
