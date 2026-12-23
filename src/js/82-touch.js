/* ───────────── 觸控操控：左拇指搖桿、右拇指開火 ─────────────
   環繞時搖桿繞著星球轉、開火鍵朝畫面中央射擊；自由飛行時搖桿轉向、開火鍵不變，旁邊多出衝刺鍵。
   在搖桿上往左右輕甩一下（碰到就放）是側閃。
   搖桿會跟著拇指的落點走：按在搖桿旁邊的空白處也算。按住開火鍵拖曳可以修正瞄準，一根拇指就能瞄準兼射擊。
   手指直接點星球開火、雙指縮放照舊，兩種玩法可以混用。 */
const stick = {
  id: null,
  x: 0,
  y: 0,
  t0: 0,
  pk: 0,
  pv: [0, 0], // 這一甩最遠到哪
  dx: 0,
  dy: 0,
  init() {
    const e = $('#stick'),
      n = e.querySelector('i'),
      R = () => e.getBoundingClientRect(),
      set = v => {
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
      off = v => {
        if (v && v.pointerId !== this.id) return;
        if (v && v.type === 'pointerup' && v.timeStamp - this.t0 < 230) {
          // 機甲往哪甩就往哪噴；星艦只有左右側閃
          const [x, y] = this.pv;
          if (ship.mech && rig.mode !== 'warp') {
            if (Math.hypot(x, y) > 0.8) flight.quick(x, -y);
          } else if (Math.abs(this.pk) > 0.8) flight.dodge(Math.sign(this.pk));
        }
        this.id = null;
        this.x = this.y = 0;
        n.style.transform = e.style.transform = '';
        e.classList.remove('on');
      },
      take = v => {
        sfx.unlock();
        input.touch = true;
        this.id = v.pointerId;
        this.t0 = v.timeStamp;
        this.pk = 0;
        this.pv = [0, 0];
        try {
          e.setPointerCapture(v.pointerId);
        } catch {}
        e.classList.add('on');
        set(v);
      };
    // 按在搖桿外圍的空白處：把搖桿移到手指底下再開始（星球上的點擊仍然是開火）
    this.grab = v => {
      if (this.id !== null || !FAN.matches || (rig.mode === 'orbit' && pick(v.clientX, v.clientY))) return false;
      const b = R();
      if (!b.width || getComputedStyle(e).visibility === 'hidden') return false;
      const x = v.clientX - b.left - b.width / 2,
        y = v.clientY - b.top - b.height / 2;
      if (Math.hypot(x, y) > b.width / 2 + 68 * ui.z) return false;
      e.style.transform = `translate(${(x / ui.z).toFixed(1)}px,${(y / ui.z).toFixed(1)}px)`;
      take(v);
      return true;
    };
    e.addEventListener('pointerdown', v => {
      if (this.id !== null) return;
      v.preventDefault();
      take(v);
    });
    e.addEventListener('pointermove', v => {
      if (v.pointerId === this.id) set(v);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(t, off);
    addEventListener('blur', () => off());
    const f = $('#bFire');
    let fid = null,
      fx0 = 0,
      fy0 = 0,
      fm = false;
    const up = v => {
      if (v && v.pointerId !== fid) return;
      fid = null;
      input.aim = false;
      input.down = false;
    };
    f.addEventListener('pointerdown', v => {
      if (fid !== null) return;
      v.preventDefault();
      sfx.unlock();
      fid = v.pointerId;
      fx0 = v.clientX;
      fy0 = v.clientY;
      fm = false;
      try {
        f.setPointerCapture(v.pointerId);
      } catch {}
      input.touch = true;
      input.aim = true;
      this.sight = 1.6;
      {
        const [x, y] = mid();
        setPos({ clientX: x, clientY: y });
      }
      press();
      if (game.weapon) {
        if (fire() !== false) input.cd = WEAPONS[game.weapon].hold / TUNE.rate;
      }
    });
    f.addEventListener('pointermove', v => {
      if (v.pointerId !== fid) return;
      const x = v.clientX - fx0,
        y = v.clientY - fy0;
      if (!fm && Math.hypot(x, y) < 8) return;
      fx0 = v.clientX;
      fy0 = v.clientY;
      if (!fm) {
        fm = true;
        return;
      }
      if (rig.mode === 'flight') {
        input.sx = clamp(input.sx - x * 0.016, -3, 3);
        input.sy = clamp(input.sy - y * 0.016, -3, 3);
      } else {
        this.dx += x;
        this.dy += y;
      }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) f.addEventListener(t, up);
    addEventListener('blur', () => up());
  },
  sight: 0,
  // 環繞：左右繞圈、上下繞過兩極附近為止
  orbit(o, rd) {
    if (input.aim || this.id !== null) this.sight = 1.6;
    else this.sight = Math.max(0, this.sight - rd);
    const dx = this.dx * 0.0045,
      dy = this.dy * 0.0045;
    this.dx = this.dy = 0;
    if (!this.x && !this.y && !dx && !dy) return;
    o.applyAxisAngle(camera.up, this.x * rd * 1.5 + dx);
    const r = _ray.d.crossVectors(camera.up, o).normalize(),
      p = o.angleTo(camera.up),
      q = clamp(p + this.y * rd * 1.2 + dy, 0.18, PI - 0.18);
    o.applyAxisAngle(r, q - p);
  },
};

/* ───────────── 多指點按 ─────────────
   瀏覽器只在「全程只有一根手指」時才送出 click：左手按著搖桿時，右手點什麼按鈕都沒反應。
   所以自己記住每根手指按在哪個按鈕上，過程中只要出現過第二根手指，放開時就由這裡補送 click。 */
const taps = {
  m: new Map(),
  last: null,
  t: 0,
  init() {
    const on = (t, f) => addEventListener(t, f, true);
    on('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      if (e.isPrimary) this.m.clear();
      const b = e.target.closest?.('button');
      this.m.set(e.pointerId, { b, x: e.clientX, y: e.clientY, n: false });
      if (this.m.size > 1) for (const o of this.m.values()) o.n = true;
    });
    on('pointercancel', e => this.m.delete(e.pointerId));
    addEventListener('pointerup', e => {
      const o = this.m.get(e.pointerId);
      this.m.delete(e.pointerId);
      if (!o?.n || !o.b || o.b.disabled || Math.hypot(e.clientX - o.x, e.clientY - o.y) > 14) return;
      this.last = o.b;
      this.t = e.timeStamp;
      o.b.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: e.clientX, clientY: e.clientY }),
      );
    });
    on('click', e => {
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
const wheel = {
  p: 0,
  goal: 0,
  k: 0,
  n: 8,
  spin: false,
  drag: null,
  mute: false,
  SP: 18,
  MID: 54,
  wrap(d) {
    const n = this.n;
    return (((d % n) + n * 1.5) % n) - n / 2;
  },
  ang(e) {
    const s = ui.safe();
    return (Math.atan2(innerHeight - s.b - 36 - e.clientY, innerWidth - s.r - 36 - e.clientX) * 180) / PI;
  },
  init() {
    const A = $('#arms'),
      R = $('#rail');
    let moved = false;
    const down = e => {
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
      move = e => {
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
      up = e => {
        const d = this.drag;
        if (!d || e.pointerId !== d.id) return;
        this.drag = null;
        if (moved) this.goal = Math.round(this.p + (e.timeStamp - d.t < 90 ? clamp(d.v * 0.16, -4, 4) : 0));
      };
    for (const el of [A, R]) {
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, up);
    }
    A.addEventListener(
      'click',
      e => {
        if (moved) {
          e.stopPropagation();
          e.preventDefault();
          moved = false;
        }
      },
      true,
    );
    let acc = 0;
    const turn = e => {
      e.preventDefault();
      acc += Math.sign(e.deltaY) * Math.min(100, Math.abs(e.deltaY) * (e.deltaMode ? 34 : 1));
      if (Math.abs(acc) < 60) return;
      const l = hud.slots,
        i = l.indexOf(game.weapon),
        d = Math.sign(acc);
      acc = 0;
      hud.arm(l[(i + d + l.length) % l.length]);
      chime.play(1.3, 0.03);
    };
    A.addEventListener('wheel', turn, { passive: false });
    R.addEventListener('wheel', turn, { passive: false });
  },
  // 外部換武器（點選、數字鍵、武器庫）：直接轉到那一格
  to(i, now) {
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
  tick(rd) {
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
        chime.play(1.35, 0.035);
        buzz(7);
      }
    }
    this.lay();
  },
  lay(force) {
    if (!FAN.matches || (!force && this.last === this.p)) return;
    this.last = this.p;
    document.querySelectorAll('.arm').forEach((e, i) => {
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
const pwa = {
  ask: null,
  state: '',
  on: !!document.querySelector('link[rel=manifest]'),
  alone: matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches || navigator.standalone === true,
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
    const had = !!navigator.serviceWorker.controller;
    if (this.alone) navigator.storage?.persist?.().catch(() => {});
    navigator.serviceWorker
      .register('sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        this.state ||= 'ready';
      })
      .catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had) this.state = 'new';
    });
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
