/* ───────────── 導航介面：目的地、標記、星圖 ───────────── */
const HINT = {
  orbit:
    '完整度打到 <b>0%</b> 就能毀掉星球　<b>左鍵</b> 開火　<b>右鍵</b> 環繞　<b>J</b> 躍遷　<b>F</b> 離軌　<b>G</b> 星圖',
  flight:
    '<b>滑鼠</b> 轉向　<b>左鍵</b> 開火　<b>按住 Shift</b> 飛往準心旁的星球　<b>S</b> 煞車　<b>A／D 連按</b> 側閃　<b>C</b> 視角　<b>F</b> 入軌',
  warp: '<b>滑鼠</b> 在航道裡游移　<b>Q／E</b> 翻滾　<b>A／D 連按兩下</b> 側閃',
};
Object.assign(hud, {
  nt: 0,
  mk: new Map(),
  v: new V3(),
  dist(u) {
    const km = u * 6371,
      f = (x, d) => x.toLocaleString('zh-TW', { maximumFractionDigits: d });
    if (km < 1e4) return f(km, 0) + ' 公里';
    if (u < 0.04 * AU) return f(km / 1e4, km < 1e6 ? 1 : 0) + ' 萬公里';
    if (u < 0.05 * LY) return f(u / AU, u < 10 * AU ? 2 : u < 1000 * AU ? 1 : 0) + ' AU';
    const l = u / LY;
    return f(l, l < 100 ? 2 : 0) + ' 光年';
  },
  speed(u) {
    const c = u / LIGHT,
      f = (x, d) => x.toLocaleString('zh-TW', { maximumFractionDigits: d });
    return c < 0.01
      ? f(u * 6371, 0) + ' 公里/秒'
      : u < 0.01 * LY
        ? f(c, c < 100 ? 2 : 0) + ' 倍光速'
        : f(u / LY, 2) + ' 光年/秒';
  },
  name: t => t.name || info(t).name,
  initNav() {
    $('#bJump').onclick = () => this.jump();
    $('#bFly').onclick = () => univ.toggle();
    $('#bMap').onclick = () => map.open(true);
    const hold = (el, on, off) => {
      el.addEventListener('pointerdown', e => {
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
    $('#pNo').addEventListener('pointerdown', e => {
      e.preventDefault();
      sfx.unlock();
      flight.brake();
    });
    $('#pNo').onclick = e => {
      if (!e.detail) flight.brake();
    };
    $('#pFar').onclick = () => flight.pilot();
  },
  // 目的地就是眼前這顆（或還沒選）時，自動改成本星系的下一顆，連按 J 就能巡遊
  // 一行提示，兩秒後消失；同一句不會連續出現
  tip(s) {
    if (this.tq) return;
    const e = document.createElement('div');
    e.className = 'toast tip';
    e.textContent = s;
    $('#toasts').append(e);
    this.tq = setTimeout(() => {
      this.tq = 0;
    }, 4000);
    setTimeout(() => e.classList.add('off'), 2200);
    setTimeout(() => e.remove(), 2700);
  },
  jump() {
    const l = univ.planets,
      t = univ.target;
    if (!t || t === univ.focus || t === univ.star) univ.aim(l[(l.indexOf(univ.focus) + 1) % l.length]);
    if (univ.jump()) map.open(false);
  },
  system() {
    const set = $('#worlds .set');
    set.innerHTML = '';
    for (const p of univ.planets) {
      const b = document.createElement('button');
      b.className = 'world';
      b.setAttribute('aria-label', `躍遷到${p.name}，${p.kind}`);
      b.innerHTML = `<canvas width="92" height="92"></canvas><span><b>${p.name}</b><small></small></span>`;
      b.onclick = () => univ.jump(p);
      p.btn = b;
      set.append(b);
    }
    this.planet();
  },
  nav(force) {
    if (!force && clock < this.nt) return;
    this.nt = clock + 0.2;
    this.txt = true;
    const R = rig,
      T = univ.target,
      f = univ.focus,
      m = R.mode,
      warp = m === 'warp',
      here = T && (T === f || (T === univ.star && f));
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
            ? `${this.speed(R.speed)}${R.hold ? `　推力 ${Math.round(R.hold * 100)}%` : ''}${T && !here ? `　距 ${this.dist(univ.distTo(T))}` : ''}`
            : here
              ? '環繞中'
              : T
                ? `距離 ${this.dist(univ.distTo(T))}`
                : '',
    );
    this.set('#bJt', warp ? '躍遷中' : here ? '下一站' : '躍遷');
    this.set('#bFt', m === 'flight' ? '入軌' : '離軌');
    this.set('#pNo', flight.rest ? '巡航' : '煞車');
    this.set('#pFar', flight.auto ? '取消' : '飛往');
    $('#pFar').setAttribute('aria-pressed', flight.auto);
    $('#bJump').disabled = $('#bFly').disabled = warp || m === 'dock';
    if (!f) {
      const g = univ.gal;
      this.set('#vinfo', `距銀心 ${Math.round(Math.hypot(g.x, g.y, g.z)).toLocaleString('zh-TW')} 光年`);
    }
    const h = HINT[m];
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
  at(t) {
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
      T = univ.target,
      show = [],
      m = rig.mode;
    if (!map.on && (m === 'flight' || m === 'orbit')) {
      if (T && T !== f && T !== univ.star) show.push(T);
      if (m === 'flight' && rig.wf < 0.8) {
        for (const p of univ.planets) if (p !== f && p !== T) show.push(p);
        if (belt.spot && belt.spot !== T && belt.k < 0.05) show.push(belt.spot);
        for (const n of univ.nearStars.slice(0, 5)) if (n.s !== T) show.push(n.s);
      }
    }
    for (const [t, e] of this.mk)
      if (!show.includes(t)) {
        e.remove();
        this.mk.delete(t);
      }
    const W = innerWidth,
      H = innerHeight,
      used = [],
      d = new V3();
    for (const t of show) {
      let e = this.mk.get(t);
      if (!e) {
        e = document.createElement('button');
        e.innerHTML = `<i></i><span><b>${this.name(t)}</b><small></small></span>`;
        e.setAttribute('aria-label', '設為目的地：' + this.name(t));
        e.onclick = () => univ.aim(t);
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
      }
      o.project(camera);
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
      const near = used.some(u => Math.abs(u[0] - x) < 128 && Math.abs(u[1] - y) < 20);
      if (!near) used.push([x, y]);
      e.className =
        'mk' +
        (t.pos ? '' : ' star') +
        (tg ? ' tg' : '') +
        ((near && !tg) || (LOW.matches && x > W - 300 && y > H - 250) ? ' mini' : '');
      const flip = x > W - 250;
      e.classList.toggle('l', flip);
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${flip ? ' translateX(calc(-100% + 28px))' : ''}`;
      if (this.txt || e.fresh) {
        e.fresh = false;
        e.querySelector('small').textContent = this.dist(univ.distTo(t));
      }
    }
    this.txt = false;
  },
});
/* 奇觀的圖示：星圖與清單共用，畫在 24×24 裡 */
const ODDI = {
  hole: 'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 1 0 0-9M2.500 15.500C5 19.500 19 14 21.500 8.500',
  pulsar:
    'M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 1 0 0-5M14.500 9.500 20 2.500M16.500 11 22 6M9.500 14.500 4 21.500M7.500 13 2 18',
  binary: 'M8.500 6a5 5 0 1 0 0 10 5 5 0 1 0 0-10M18 13a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  giant: 'M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 1 0 0-19M7 9.500q3-3 5 0t5-1M7.500 15q3 2 5 0t4 .5',
  dwarf: 'M12 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2M12 4.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 1 0 0-15',
  magnetar: 'M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4M12 10C8 1 1 7 3 12s7 5 9 2M12 10c4-9 11-3 9 2s-7 5-9 2',
};
const oddP = {},
  oddPath = k => (oddP[k] ||= new Path2D(ODDI[k]));
/* 銀河星圖：底圖直接計算密度公式；放大到看得見個別恆星時，用同一套雜湊網格列出來 */
const map = new (class {
  declare el: any;
  declare c: any;
  declare x: any;
  declare bg: HTMLCanvasElement;
  declare on: boolean;
  declare cx: number;
  declare cz: number;
  declare span: number;
  declare hits: any[];
  declare sel: any;
  declare odd: boolean;
  declare k: number;
  constructor() {
    this.el = $('#map');
    this.c = this.el.querySelector('canvas');
    this.x = this.c.getContext('2d');
    this.bg = document.createElement('canvas');
    this.on = false;
    this.cx = this.cz = 0;
    this.span = 1.1e5;
    this.hits = [];
    this.sel = null;
    const c = this.c,
      pt = new Map();
    let mv = 0,
      pd = 0;
    c.addEventListener('pointerdown', e => {
      const g = this.g;
      if (g.r && Math.hypot(e.clientX - g.x, e.clientY - g.y) > g.r) return;
      c.setPointerCapture(e.pointerId);
      pt.set(e.pointerId, [e.clientX, e.clientY]);
      mv = 0;
      pd = 0;
    });
    c.addEventListener('pointermove', e => {
      const p = pt.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0],
        dy = e.clientY - p[1];
      p[0] = e.clientX;
      p[1] = e.clientY;
      mv += Math.abs(dx) + Math.abs(dy);
      if (pt.size === 2) {
        const [a, b] = [...pt.values()],
          D = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pd) this.zoom(pd / D, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pd = D;
        return;
      }
      if (mv > 5) {
        this.cx -= dx * this.k;
        this.cz -= dy * this.k;
        this.draw();
      }
    });
    const up = e => {
      if (!pt.delete(e.pointerId)) return;
      if (e.type === 'pointerup' && mv <= 5 && !pt.size) {
        const r = c.getBoundingClientRect();
        this.pick(e.clientX - r.left, e.clientY - r.top);
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0022), e.clientX, e.clientY);
      },
      { passive: false },
    );
    this.el.querySelectorAll('[data-z]').forEach(b => (b.onclick = () => this.zoom(+b.dataset.z)));
    $('#mx').onclick = () => this.open(false);
    this.odd = false;
    $('#mflt').onclick = e => {
      this.odd = !this.odd;
      e.currentTarget.setAttribute('aria-pressed', this.odd);
      if (this.odd) this.span = Math.min(420, 2.7 * Math.max(40, ...stars.wonders(univ.gal).map(w => (w as any).d)));
      this.center(univ.gal);
    };
    $('#mhome').onclick = () => {
      this.span = 90;
      this.center(univ.gal);
    };
    $('#mfull').onclick = () => {
      this.span = 1.1e5;
      this.cx = this.cz = 0;
      this.draw();
    };
  }
  open(v) {
    if ((v && rig.mode === 'warp') || v === this.on) return;
    this.on = v;
    this.el.hidden = !v;
    v ? chime.cue('ui_map_scan', 0.45, 0) : chime.cue('ui_panel_close', 0.9, 0);
    input.down = false;
    if (v) this.layout();
    input.keys = {};
    if (v) {
      this.select(univ.target?.pos ? univ.target.star : univ.target || univ.star);
      $('#mlist').innerHTML = '';
      for (const n of univ.nearStars) {
        const li = document.createElement('li'),
          b = document.createElement('button');
        b.innerHTML = `${info(n.s).name}<small>${hud.dist(n.d * LY)}</small>`;
        b.onclick = () => {
          this.span = Math.min(this.span, 90);
          this.select(n.s);
          chime.cue('ui_map_select', 0.5, 0);
          this.center(n.s);
        };
        li.append(b);
        $('#mlist').append(li);
      }
      const W = stars.wonders(univ.gal),
        wl = $('#mwon');
      wl.innerHTML = '';
      for (const n of W) {
        const li = document.createElement('li'),
          b = document.createElement('button');
        b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ODDI[info((n as any).s).kind]}"/></svg><b>${info((n as any).s).cls} ${info((n as any).s).name}</b><small>${hud.dist((n as any).d * LY)}</small>`;
        b.onclick = () => {
          this.span = Math.max(12, Math.min(this.span, (n as any).d * 3));
          this.select((n as any).s);
          chime.cue('ui_map_select', 0.5, 0);
          this.center((n as any).s);
        };
        li.append(b);
        wl.append(li);
      }
    }
  }
  center(s) {
    this.cx = s.x;
    this.cz = s.z;
    this.draw();
  }
  // 版面與選單同一面艙壁：左欄是指令，中間凹槽是清單，右邊一扇大舷窗看銀河；直向手機改成下半部是艙壁
  g = { x: 0, y: 0, r: 0 };
  key = '';
  layout() {
    const z = ui.z,
      W = innerWidth / z,
      H = innerHeight / z,
      tall = W <= 760 && H > W,
      low = H <= 480 && !tall,
      s = this.el.style,
      dp = Math.min(devicePixelRatio || 1, 2, 3000 / innerWidth) * z,
      c = $('#mwall'),
      sf = ui.safe();
    let O;
    if (tall) {
      const h = Math.round(H * 0.44 + 58 + sf.b);
      O = { w: W, h, dp, wr: 0, wx: 0, wy: 0, cols: [], horizon: true, head: 44, light: [0.62, 0.72, 1] };
      this.g = { x: innerWidth / 2, y: ((H - h + 40) * z) / 2, r: 0 };
      s.setProperty('--mh', h + 'px');
    } else {
      const c0 = low ? 150 + Math.round(sf.l) : 200,
        r = low ? H * 0.46 : Math.min(H * 0.385, (W - c0 - 300) * 0.36),
        x = low ? W - r * 0.72 : W - r * 1.25 - 14;
      O = {
        w: W,
        h: H,
        dp,
        wr: r,
        wx: x,
        wy: H / 2,
        cols: low ? [c0] : [c0, Math.round(x - r * 1.25 - 22)],
        light: [0.62, 0.72, 1],
        horizon: false,
      };
      this.g = { x: x * z, y: (H / 2) * z, r: r * z };
      s.setProperty('--ml', c0 + 'px');
      s.setProperty('--mr', W - x + r * 1.25 + (low ? 6 : 26) + 'px');
      s.setProperty('--sx', x + 'px');
      s.setProperty('--sy', H / 2 + r * 0.74 + 'px');
    }
    const k = [W, H, sf.l, sf.b].join();
    if (k !== this.key) {
      this.key = k;
      kit.wall(c, O);
    }
  }
  mid() {
    return [this.g.x, this.g.y];
  }
  zoom(f, px = this.mid()[0], py = this.mid()[1]) {
    const [ox, oz] = this.mid(),
      s = clamp(this.span * f, 40, 1.6e5),
      r = s / this.span,
      x = (px - ox) * this.k,
      y = (py - oz) * this.k;
    this.cx += x * (1 - r);
    this.cz += y * (1 - r);
    this.span = s;
    this.draw();
  }
  select(s) {
    this.sel = s;
    const S = info(s),
      ps = systemOf(s),
      here = s.id === univ.star.id,
      d = Math.hypot(s.x - univ.gal.x, s.y - univ.gal.y, s.z - univ.gal.z) * LY,
      c = $('#mcard');
    c.innerHTML = `<b>${S.name}</b><p>${S.cls}　${Math.round(S.T).toLocaleString('zh-TW')} K<br>${here ? '本艦所在星系' : '距離 ' + hud.dist(d)}　${ps.length} 顆行星${belt.of(s) ? '　有小行星帶' : ''}</p>`;
    if (!here) {
      const g = document.createElement('button');
      g.id = 'mgo';
      g.textContent = '躍遷';
      g.onclick = () => this.go(s);
      c.append(g);
    }
    if (here && belt.spot) {
      const b = document.createElement('button');
      b.className = 'pl';
      b.innerHTML = '小行星帶<small>飛過去看看</small>';
      b.onclick = () => {
        this.open(false);
        univ.jump(belt.spot);
      };
      c.append(b);
    }
    for (const p of ps) {
      const b = document.createElement('button');
      b.className = 'pl';
      b.innerHTML = `${p.name}<small>${p.st.dead ? '已毀滅' : p.kind}${fort.note(p) && '　' + fort.note(p)}</small>`;
      b.classList.toggle('fort', fort.held(p));
      b.onclick = () => this.go(p);
      c.append(b);
    }
    if (!here) univ.aim(s);
    this.draw();
  }
  go(t) {
    univ.aim(t);
    this.open(false);
    univ.jump(t);
  }
  pick(x, y) {
    let b = null,
      bd = 26;
    for (const h of this.hits) {
      const d = Math.hypot(h[1] - x, h[2] - y) - h[3];
      if (d < bd) {
        bd = d;
        b = h[0];
      }
    }
    if (b) {
      this.select(b);
      chime.cue('ui_map_select', 0.5, 0);
    }
  }
  draw() {
    if (!this.on) return;
    this.layout();
    const W = innerWidth,
      H = innerHeight,
      dp = Math.min(devicePixelRatio || 1, 2),
      c = this.c,
      x = this.x,
      k = (this.k = this.span / (this.g.r ? this.g.r * 2.05 : Math.min(W, H))),
      [ox, oz] = this.mid(),
      X = v => (v - this.cx) / k + ox,
      Z = v => (v - this.cz) / k + oz;
    c.width = W * dp;
    c.height = H * dp;
    const bw = 300,
      bh = Math.max(1, Math.round((bw * H) / W)),
      bg = this.bg,
      q = bw / W;
    bg.width = bw;
    bg.height = bh;
    const y = bg.getContext('2d'),
      im = y.createImageData(bw, bh),
      dim = 0.35 + 0.65 * sstep(300, 9000, this.span);
    for (let j = 0; j < bh; j++)
      for (let i = 0; i < bw; i++) {
        const gx = this.cx + (i / q - ox) * k,
          gz = this.cz + (j / q - oz) * k,
          g = galaxy(gx, 0, gz),
          r = Math.hypot(gx, gz) / 1e3,
          v = Math.pow(1 - Math.exp(-g * 0.42), 0.72) * dim,
          w = Math.exp(-r / 5),
          o = (j * bw + i) * 4;
        im.data[o] = v * lerp(118, 255, w) + 4;
        im.data[o + 1] = v * lerp(150, 206, w) + 7;
        im.data[o + 2] = v * lerp(205, 150, w) + 10;
        im.data[o + 3] = 255;
      }
    y.putImageData(im, 0, 0);
    x.setTransform(dp, 0, 0, dp, 0, 0);
    x.imageSmoothingQuality = 'high';
    x.drawImage(bg, 0, 0, W, H);
    this.hits = [];
    const L = [];
    for (const v of LV) {
      const cell = v.S / k,
        l = LV.indexOf(v);
      if (cell < (v.flat ? 24 : 40)) continue;
      const a = [
          Math.floor((this.cx - ox * k) / v.S),
          Math.floor((this.cx + (W - ox) * k) / v.S),
          Math.floor((this.cz - oz * k) / v.S),
          Math.floor((this.cz + (H - oz) * k) / v.S),
        ],
        iy = v.flat ? 0 : Math.floor(univ.gal.y / v.S);
      for (let i = a[0]; i <= a[1]; i++)
        for (let j = a[2]; j <= a[3]; j++)
          for (let h = v.flat ? 0 : -1; h <= (v.flat ? 0 : 1); h++) cellStars(l, i, iy + h, j, L);
    }
    L.push(HOME);
    const O = [];
    for (const s of L) {
      const px = X(s.x),
        pz = Z(s.z);
      if (px < -9 || pz < -9 || px > W + 9 || pz > H + 9) continue;
      const S = info(s),
        K = s.l < 6 && S.kind,
        dim = this.odd && !K,
        r = clamp((LV[s.l].S / k) * 0.02, 1, 1.4 + s.l * 0.45) * (dim ? 0.6 : 1),
        t = tint(S.T);
      if (K && LV[s.l].S / k > (this.odd ? 3 : 60)) {
        x.save();
        x.translate(px - 11, pz - 11);
        x.scale(0.92, 0.92);
        x.lineWidth = 1.9;
        x.lineCap = 'round';
        x.strokeStyle = `rgb(${tint(S.T).map(v => Math.min(255, 120 + v * 135) | 0)})`;
        x.shadowColor = '#000';
        x.shadowBlur = 5;
        x.stroke(oddPath(S.kind));
        x.restore();
        this.hits.push([s, px, pz, 11]);
        if ((this.odd && this.span < 520) || this.span < 130) O.push([px, pz, S]);
        continue;
      }
      if (dim) x.globalAlpha = 0.38;
      x.fillStyle = `rgb(${t.map(v => Math.min(255, 90 + v * 175) | 0)})`;
      x.beginPath();
      x.arc(px, pz, r, 0, TAU);
      x.fill();
      x.globalAlpha = 1;
      if (!dim) this.hits.push([s, px, pz, r]);
    }
    x.font = '15px "WK Head","Microsoft JhengHei",sans-serif';
    x.textBaseline = 'middle';
    const lab = (px, pz, t, col, r) => {
      x.strokeStyle = x.fillStyle = col;
      x.lineWidth = 2;
      x.beginPath();
      x.arc(px, pz, r, 0, TAU);
      x.stroke();
      x.shadowColor = '#000';
      x.shadowBlur = 6;
      x.fillText(t, px + r + 7, pz);
      x.shadowBlur = 0;
    };
    if (this.span < (this.odd ? 520 : 260)) {
      x.fillStyle = '#a9bdb6';
      const u = [[X(univ.gal.x), Z(univ.gal.z)]];
      if (this.sel) u.push([X(this.sel.x), Z(this.sel.z)]);
      for (const [a, b, S] of O) {
        if (
          u.some(v => Math.abs(v[0] - a) < 120 && Math.abs(v[1] - b) < 19) ||
          O.some(o => o[0] > a + 4 && o[0] < a + 78 && Math.abs(o[1] - b) < 19)
        )
          continue;
        u.push([a, b]);
        x.fillStyle = '#e9e2d2';
        x.fillText(S.cls, a + 15, b);
      }
      x.fillStyle = '#a9bdb6';
      for (const n of this.odd ? [] : univ.nearStars) {
        if (info(n.s).kind) continue;
        const a = X(n.s.x),
          b = Z(n.s.z);
        if (n.s === this.sel || n.s.home || u.some(v => Math.abs(v[0] - a) < 96 && Math.abs(v[1] - b) < 19)) continue;
        u.push([a, b]);
        x.fillText(info(n.s).name, a + 9, b);
      }
    }
    if (univ.star !== HOME && Math.hypot(HOME.x - univ.gal.x, HOME.z - univ.gal.z) / k > 46)
      lab(X(HOME.x), Z(HOME.z), '爐心（母星系）', '#d9dfdd', 6);
    if (this.sel && this.sel.id !== univ.star.id) lab(X(this.sel.x), Z(this.sel.z), info(this.sel).name, '#ff8a5c', 10);
    const sx = X(univ.gal.x),
      sz = Z(univ.gal.z);
    lab(sx, sz, '本艦', '#fff', 8);
    x.beginPath();
    x.moveTo(sx, sz - 4);
    x.lineTo(sx + 3.5, sz + 4);
    x.lineTo(sx - 3.5, sz + 4);
    x.fill();
    const u =
      [1, 2, 5]
        .flatMap(a => [1, 2, 3, 4].map(p => a * 10 ** p))
        .sort((a, b) => a - b)
        .filter(v => v / k < (this.g.r || W) * 0.6)
        .pop() || 10;
    $('#mscale').innerHTML =
      `<svg width="${u / k + 2}" height="8" viewBox="0 0 ${u / k + 2} 8"><path d="M1 1v6h${u / k}V1"/></svg><br>${u.toLocaleString('zh-TW')} 光年`;
  }
})();
