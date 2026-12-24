/* ───────────── 存檔與統計 ─────────────
   統計、成就、目前位置放 localStorage；每顆星球的傷痕（壓縮後）放 IndexedDB。
   星球本體由種子重建，所以只存「被改變的部分」。瀏覽器不允許儲存時照常遊玩，只是不會保留。 */
const STAT0 = {
  time: 0,
  react: 0, // 看過哪幾型星球的反應（位元）
  shots: 0,
  kills: 0,
  dead: 0,
  warps: 0,
  ly: 0,
  far: 0,
  pierce: 0,
  iced: 0,
  reb: 0,
  solo: 0,
  best: 0,
  mech: 0,
  blade: 0,
  w: {},
  broke: {},
  seen: {},
  stars: {},
  feats: {},
  th: {},
  guide: 0,
  fpv: 0,
  foes: 1,
  inv: 0, // 手機拖曳方向：0 景物跟著手指、1 鏡頭跟著手指
  down: 0,
  chain: 0,
  belt: 0,
  moons: 0,
  fort: {}, // 攻破的駐軍星球：星球編號 → 1
  forts: 0,
  clean: 0,
  slots: null,
};
// PackBits：0–127＝接下來 n+1 個原始位元組，128–255＝下一個位元組重複 n−125 次
function packScar(im) {
  const d = im.data,
    N = im.width * im.height,
    o = new Uint8Array(N * 3 + ((N * 3) >> 6) + 64);
  let k = 0;
  for (let c = 0; c < 3; c++) {
    let i = 0;
    while (i < N) {
      const v = d[i * 4 + c];
      let n = 1;
      while (n < 130 && i + n < N && d[(i + n) * 4 + c] === v) n++;
      if (n > 2) {
        o[k++] = n + 125;
        o[k++] = v;
        i += n;
        continue;
      }
      const s = k++;
      let m = 0;
      while (m < 128 && i < N) {
        const a = d[i * 4 + c];
        if (i + 2 < N && d[i * 4 + 4 + c] === a && d[i * 4 + 8 + c] === a) break;
        o[k++] = a;
        m++;
        i++;
      }
      o[s] = m - 1;
    }
  }
  return o.slice(0, k);
}
// 前面補上 const packScar=，因為成品壓縮後函式會改名。壓縮放到背景執行緒做，畫面不會頓。瀏覽器不支援、或出錯時，pack 會回傳 false，由呼叫的人當場壓縮
const packer = {
  w: null,
  n: 0,
  q: new Map(),
  pack(im, done) {
    if (this.w === null)
      try {
        const u = URL.createObjectURL(
          new Blob(
            [
              'const packScar=' +
                packScar +
                ';onmessage=e=>{const z=packScar(e.data);postMessage({id:e.data.id,z},[z.buffer])}',
            ],
            { type: 'text/javascript' },
          ),
        );
        this.w = new Worker(u);
        this.w.onmessage = e => {
          const f = this.q.get(e.data.id);
          this.q.delete(e.data.id);
          f?.(e.data.z);
        };
        this.w.onerror = () => {
          this.w = false;
          const Q = [...this.q.values()];
          this.q.clear();
          for (const f of Q) f(null);
        };
      } catch {
        this.w = false;
      }
    if (!this.w) return false;
    const id = ++this.n;
    this.q.set(id, done);
    this.w.postMessage({ id, data: im.data, width: im.width, height: im.height });
    return true;
  },
};
function unpackScar(z, w = DW / 2, h = DH / 2) {
  const im = new ImageData(w, h),
    d = im.data,
    N = w * h;
  d.fill(255);
  let k = 0;
  for (let c = 0; c < 3; c++) {
    let i = 0;
    while (i < N) {
      const t = z[k++];
      if (t > 127) {
        const v = z[k++];
        for (let n = t - 125; n--;) d[i++ * 4 + c] = v;
      } else for (let n = t + 1; n--;) d[i++ * 4 + c] = z[k++];
    }
  }
  return im;
}
const store = new (class {
  declare s: any;
  declare pl: Map<any, any>;
  declare meta: any;
  declare db: any;
  declare ok: boolean;
  declare off: boolean;
  declare idle: number;
  declare mark: string;
  declare chk: number;
  declare last: string;
  constructor() {
    this.s = structuredClone(STAT0);
    this.pl = new Map();
    this.meta = null;
    this.db = null;
    this.ok = false;
    this.off = false;
    this.idle = 0;
    this.mark = '';
    this.chk = 0;
  }
  async open() {
    try {
      const m = JSON.parse(localStorage.getItem('worldkiln.save') || 'null');
      localStorage.setItem('worldkiln.probe', '1');
      localStorage.removeItem('worldkiln.probe');
      this.ok = true;
      if (m?.v === 1) {
        this.meta = m;
        for (const k in STAT0)
          if ((m.s[k] !== undefined && typeof m.s[k] === typeof STAT0[k]) || k === 'slots')
            this.s[k] = m.s[k] ?? STAT0[k];
      }
    } catch {}
    const wait = (r, ms = 2500) =>
      Promise.race([
        new Promise((y, n) => {
          r.onsuccess = () => y(r.result);
          r.onerror = r.onblocked = () => n(r.error);
        }),
        new Promise((_, n) => setTimeout(n, ms)),
      ]);
    try {
      const q = indexedDB.open('worldkiln', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('planets');
      this.db = await wait(q);
      const o = this.db.transaction('planets').objectStore('planets'),
        [k, v] = await Promise.all([wait(o.getAllKeys()), wait(o.getAll())]);
      (k as any).forEach((x, i) => this.pl.set(x, v[i]));
    } catch {
      this.db = null;
    }
  }
  // 生成行星系時套用存檔
  apply(p, key) {
    p.key = key;
    const r = this.pl.get(key);
    if (!r) return;
    const v = a => new V3(...a);
    Object.assign(p.st, {
      integrity: r.integrity,
      alive: r.alive,
      dead: r.dead,
      run: r.run,
      snap: r.snap ? { z: r.snap } : null,
      bores: r.bores.map(b => ({ n: v(b.n), r: b.r, d: b.d, h: 0 })),
      frost: r.frost.map(f => ({ n: v(f.n), r: f.r, max: f.max })),
      moon: r.moon || 0,
    });
  }
  put(p) {
    if (this.off || !p.key) return;
    const s = p.st;
    if (s.integrity >= 100 && !s.dead) {
      if (this.pl.delete(p.key)) this.tx(o => o.delete(p.key));
      return;
    }
    interface RShape {
      k: any;
      integrity: any;
      alive: any;
      dead: any;
      run: any;
      snap: any;
      bores: any;
      frost: any;
      t: number;
      moon?: any;
    }
    const a = n => [n.x, n.y, n.z],
      r: RShape = {
        k: p.type,
        integrity: s.integrity,
        alive: s.alive,
        dead: s.dead,
        run: s.run,
        snap: s.dead || !s.snap ? null : s.snap.z || packScar(s.snap),
        bores: (s.bores || []).map(b => ({ n: a(b.n), r: b.r, d: b.d })),
        frost: (s.frost || []).map(f => ({ n: a(f.n), r: f.r, max: f.max })),
        t: Date.now(),
      };
    if (s.moon) r.moon = s.moon; // 打掉了哪幾顆衛星
    if (r.snap) s.snap = { z: r.snap }; // 記憶體裡也只留壓縮過的，否則每顆受創星球占 2 MB
    this.pl.set(p.key, r);
    this.tx(o => o.put(r, p.key));
    const S = [...this.pl].filter(e => e[1].snap);
    if (S.length > 80) {
      const [k, x] = S.sort((a, b) => a[1].t - b[1].t)[0];
      x.snap = null;
      this.tx(o => o.put(x, k));
    }
  } // 傷痕圖最多留 80 顆，更舊的只留完整度與人口
  // 平常存檔用這個：先在背景壓縮，回來時若這顆星球又有新的傷痕圖，就丟掉舊的（新的那次會自己存）
  later(p) {
    const im = p.st.snap;
    if (
      !im ||
      im.z ||
      p.st.dead ||
      this.off ||
      !p.key ||
      !packer.pack(im, z => {
        if (p.st.snap !== im) return;
        if (z) p.st.snap = { z };
        this.put(p);
      })
    )
      this.put(p);
  }
  // 立刻 commit：否則要等主執行緒有空才定案，畫面卡住或馬上關閉分頁時這筆會作廢
  tx(f) {
    try {
      if (!this.db) return;
      const t = this.db.transaction('planets', 'readwrite');
      f(t.objectStore('planets'));
      t.commit?.();
    } catch {}
  }
  // soft：不急著完成（停手自動存）；切到背景、關閉分頁時一定要當場存完
  save(soft?) {
    if (this.off || gpu.boot) return;
    scars.drain();
    const p = univ.focus;
    if (p && ['play', 'dead', 'critical'].includes(game.mode)) {
      const d = game.mode !== 'play';
      Object.assign(p.st, { integrity: d ? 0 : game.integrity, alive: d ? 0 : game.alive, dead: d });
      if (d) p.st.snap = null;
      else if (scars.stamps) p.st.snap = scars.snapshot();
      soft ? this.later(p) : this.put(p);
    }
    const s = univ.star,
      at = p || (univ.near?.p.star === s ? univ.near.p : univ.planets[0]);
    this.meta = {
      v: 1,
      s: this.s,
      t: univ.t,
      at: {
        star: s === HOME ? null : { id: s.id, l: s.l, x: s.x, y: s.y, z: s.z, w: s.w, seed: s.seed },
        i: Math.max(0, univ.planets.indexOf(at)),
      },
    };
    try {
      localStorage.setItem('worldkiln.save', JSON.stringify(this.meta));
    } catch {}
  }
  wipe() {
    this.off = true;
    try {
      localStorage.removeItem('worldkiln.save');
    } catch {}
    return new Promise<void>(r => {
      if (!this.db) return r();
      const t = this.db.transaction('planets', 'readwrite');
      t.objectStore('planets').clear();
      t.oncomplete = t.onerror = t.onabort = () => r();
    });
  }
  // 停手 2.5 秒後才存，避免轟炸途中卡頓
  tick(rd) {
    if (game.time) this.s.time += rd;
    const m = [scars.stamps, game.mode, univ.focus?.key, this.s.shots, this.s.warps].join();
    if (input.down || entities.length || rig.mode === 'warp' || m !== this.last) {
      this.last = m;
      this.idle = 0;
    } else if ((this.idle += rd) > 2.5 && m !== this.mark) {
      this.mark = m;
      this.save(true);
    }
    if ((this.chk -= rd) < 0) {
      this.chk = 0.4;
      for (const f of FEATS)
        if (!this.s.feats[f.id] && f.val(this.s) >= f.goal) {
          this.s.feats[f.id] = Date.now();
          this.mark = '';
          ui.feat(f);
        }
    }
  }
  /* 事件：由各系統呼叫 */
  run() {
    const s = game.planet.st;
    return s.run || (s.run = { t: 0, w: {} });
  }
  step(dt) {
    if (game.mode === 'play' && game.integrity < 100) this.run().t += dt;
  }
  shot(id) {
    const s = this.s;
    s.shots++;
    s.w[id] = (s.w[id] || 0) + 1;
    if (univ.focus) {
      const w = this.run().w;
      w[id] = (w[id] || 0) + 1;
    }
  }
  broke(p) {
    const s = this.s,
      r = this.run();
    r.at = Date.now();
    s.dead++;
    s.broke[p.type] = (s.broke[p.type] || 0) + 1;
    if (!s.best || r.t < s.best) s.best = r.t;
    if (Object.keys(r.w).length === 1) s.solo++;
  }
  arrive(p) {
    const s = this.s,
      c = info(p.star).cls;
    s.seen[p.type] = (s.seen[p.type] || 0) + 1;
    s.stars[c] = (s.stars[c] || 0) + 1;
  }
})();
/* 成就配方：加一列就會出現在圖鑑並自動判定。seal 是標記上的一個字，val 收到統計 s，達到 goal 即完成 */
const sum = o => Object.values(o).reduce((a, b) => (a as any) + b, 0),
  kinds = o => Object.keys(o).length;
const FEATS = [
  { id: 'spark', seal: '火', name: '點火', desc: '第一次開火', goal: 1, val: s => s.shots },
  { id: 'core', seal: '穿', name: '穿心', desc: '打穿一顆星球的地核', goal: 1, val: s => s.pierce },
  { id: 'core10', seal: '孔', name: '千瘡百孔', desc: '打穿地核 10 次', goal: 10, val: s => s.pierce },
  { id: 'break1', seal: '毀', name: '首次擊毀', desc: '毀滅第一顆星球', goal: 1, val: s => s.dead },
  { id: 'break10', seal: '十', name: '王牌', desc: '毀滅 10 顆星球', goal: 10, val: s => s.dead },
  { id: 'break50', seal: '帶', name: '小行星帶', desc: '毀滅 50 顆星球', goal: 50, val: s => s.dead },
  { id: 'five', seal: '五', name: '五種都試過', desc: '五種不同的星球各毀滅一顆', goal: 5, val: s => kinds(s.broke) },
  { id: 'city', seal: '城', name: '不夜城', desc: '毀滅一顆都市星', goal: 1, val: s => s.broke[7] || 0 },
  {
    id: 'arms',
    seal: '兵',
    name: '十八般武藝',
    desc: '每一種武器都用過',
    goal: 0,
    val: s => WEAPONS.filter(w => s.w[w.id]).length,
  },
  { id: 'ice', seal: '冰', name: '冷熱交擊', desc: '命中結冰的地表 10 次', goal: 10, val: s => s.iced },
  {
    id: 'fast',
    seal: '快',
    name: '閃擊',
    desc: '從第一擊起，60 秒內毀滅一顆星球',
    goal: 1,
    val: s => (s.best && s.best <= 60 ? 1 : 0),
  },
  { id: 'solo', seal: '一', name: '一器之功', desc: '只用一種武器毀滅一顆星球', goal: 1, val: s => s.solo },
  { id: 'again', seal: '回', name: '重來一次', desc: '重建一顆星球', goal: 1, val: s => s.reb },
  { id: 'lights', seal: '滅', name: '百億熄燈', desc: '累計消滅 100 億人口', goal: 1e10, val: s => s.kills },
  {
    id: 'star',
    seal: '離',
    name: '離家',
    desc: '抵達另一個恆星系',
    goal: 2,
    val: s => (kinds(s.stars) > 1 || s.far > 1 ? 2 : 1),
  },
  { id: 'far', seal: '渡', name: '橫渡銀河', desc: '單次躍遷超過 4 萬光年', goal: 4e4, val: s => s.far },
  { id: 'hole', seal: '淵', name: '深淵邊緣', desc: '抵達黑洞旁的行星', goal: 1, val: s => s.stars['黑洞'] || 0 },
  { id: 'pulsar', seal: '燈', name: '宇宙燈塔', desc: '抵達脈衝星旁的行星', goal: 1, val: s => s.stars['脈衝星'] || 0 },
  { id: 'blade', seal: '斬', name: '光刃出鞘', desc: '開機甲砍中星球 30 刀', goal: 30, val: s => s.blade },
  { id: 'ace', seal: '鷹', name: '空中獵手', desc: '擊落 30 架敵機', goal: 30, val: s => s.down },
  {
    id: 'chain',
    seal: '連',
    name: '連環擊落',
    desc: '接連擊落 5 架敵機，每架相隔不到 10 秒',
    goal: 5,
    val: s => s.chain,
  },
  { id: 'fort', seal: '破', name: '攻破防線', desc: '攻破一顆聯邦駐軍星球', goal: 1, val: s => s.forts },
  { id: 'fort5', seal: '陷', name: '五星淪陷', desc: '攻破 5 顆聯邦駐軍星球', goal: 5, val: s => s.forts },
  { id: 'clean', seal: '穩', name: '全身而退', desc: '攻破駐軍星球，途中護盾一次都沒耗盡', goal: 1, val: s => s.clean },
  { id: 'moon', seal: '月', name: '月落', desc: '把一顆衛星打下來，砸在星球上', goal: 1, val: s => s.moons },
  { id: 'belt', seal: '岩', name: '亂石穿行', desc: '飛進小行星帶', goal: 1, val: s => s.belt },
  {
    id: 'odd',
    seal: '奇',
    name: '奇星收藏家',
    desc: '六種奇特的恆星各造訪一次',
    goal: 6,
    val: s => ODD.filter(k => s.stars[k]).length,
  },
];
